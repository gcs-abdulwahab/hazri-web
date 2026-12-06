-- When a teacher tries to add a roll number that is already in another section of the same year,
-- tell the teacher(s) of the same subject in that other section, so the two can talk it over.
-- Returns {section, year, subject, student, teachers:[{name,email,phone}]} so the app can show the first teacher whom to contact.
-- A repeat within a day (same sender, roll, section, recipient) is not sent again.
create or replace function public.report_roll_clash(p_class uuid, p_roll text, p_exam text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_me text := lower(auth.jwt() ->> 'email');
  v_roll text := left(trim(coalesce(p_roll, '')), 30);
  v_sec text; v_sub text; v_year text;
  v_other text; v_reg uuid; v_student text;
  v_by_name text; v_by_phone text;
  v_out jsonb := '[]'::jsonb;
  t record;
begin
  if not (public.is_manager() or public.is_assigned(p_class)) then
    raise exception 'You can report this only for a section you teach.';
  end if;
  select name, coalesce(subject, '') into v_sec, v_sub from public.classes where id = p_class and archived_at is null;
  if v_sec is null or v_roll = '' then return null; end if;
  v_year := split_part(v_sec, ' · ', 1);
  select k.name into v_other from public.students s join public.classes k on k.id = s.class_id
  where k.archived_at is null and lower(trim(s.roll)) = lower(v_roll)
    and split_part(k.name, ' · ', 1) = v_year and lower(trim(k.name)) <> lower(trim(v_sec))
  limit 1;
  if v_other is null then return null; end if;
  -- the other section's register for the same subject, and the student's name there
  select k.id into v_reg from public.classes k
  where k.archived_at is null and lower(trim(k.name)) = lower(trim(v_other)) and lower(trim(coalesce(k.subject, ''))) = lower(trim(v_sub))
  order by k.created_at limit 1;
  select s.name into v_student from public.students s join public.classes k on k.id = s.class_id
  where k.archived_at is null and lower(trim(k.name)) = lower(trim(v_other)) and lower(trim(s.roll)) = lower(v_roll) and coalesce(s.name, '') <> ''
  limit 1;
  select name, phone into v_by_name, v_by_phone from public.teachers where lower(email) = v_me and removed_at is null limit 1;
  if v_reg is not null then
    for t in
      select distinct ct.teacher_email em, te.name nm, te.phone ph
      from public.class_teachers ct left join public.teachers te on lower(te.email) = ct.teacher_email and te.removed_at is null
      where ct.class_id = v_reg and ct.teacher_email <> v_me
        and ct.from_day <= (now() at time zone 'Asia/Karachi')::date
        and (ct.to_day is null or ct.to_day >= (now() at time zone 'Asia/Karachi')::date)
    loop
      v_out := v_out || jsonb_build_array(jsonb_build_object('name', coalesce(t.nm, ''), 'email', t.em, 'phone', coalesce(t.ph, '')));
      if not exists (
        select 1 from public.notifications n
        where n.kind = 'roll_clash' and n.recipient = t.em and n.created_by = v_me
          and n.details ->> 'roll' = v_roll and n.details ->> 'from_section' = v_sec
          and n.created_at > now() - interval '1 day')
      then
        insert into public.notifications (recipient, kind, title, details, created_by)
        values (t.em, 'roll_clash', 'Roll ' || v_roll || ' was entered in another section',
          jsonb_build_object('roll', v_roll, 'name', coalesce(v_student, ''), 'from_section', v_sec, 'my_section', v_other,
            'subject', v_sub, 'exam', coalesce(p_exam, ''), 'by_name', coalesce(v_by_name, ''), 'by_phone', coalesce(v_by_phone, ''),
            'class_id', v_reg),
          v_me);
      end if;
    end loop;
  end if;
  return jsonb_build_object('section', v_other, 'year', v_year, 'subject', v_sub, 'student', coalesce(v_student, ''), 'teachers', v_out);
end $$;
revoke execute on function public.report_roll_clash(uuid, text, text) from public, anon;
grant execute on function public.report_roll_clash(uuid, text, text) to authenticated;
