-- A teacher reports an answer sheet whose roll number is in ANOTHER section (same year, same subject),
-- (roll, optional name, note; marks optional). Allowed only while that section's register has the student Absent or without marks
-- for this exam. A roll that is in no other section should simply be added to the teacher's own list.
create or replace function public.report_paper(p_class uuid, p_exam uuid, p_roll text, p_name text, p_marks numeric, p_total integer, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me text := lower(auth.jwt() ->> 'email'); rid uuid; r text := btrim(coalesce(p_roll, ''));
  v_sec text; v_sub text; v_year text; m record; v_found boolean := false; cur jsonb;
begin
  if not public.is_assigned(p_class) then raise exception 'This subject is not assigned to you.'; end if;
  if not public.exam_open(p_exam) then raise exception 'This exam is closed. Ask the registrar.'; end if;
  if r = '' or length(r) > 30 then raise exception 'Enter the roll number.'; end if;
  if p_marks is not null then
    if p_total is null or p_total < 1 or p_total > 1000 then raise exception 'Total marks must be from 1 to 1000.'; end if;
    if p_marks < 0 or p_marks > p_total then raise exception 'Marks must be from 0 to %.', p_total; end if;
    if p_marks <> round(p_marks, 2) then raise exception 'Marks can have at most two decimals.'; end if;
  end if;
    select name, coalesce(subject, '') into v_sec, v_sub from public.classes where id = p_class;
    v_year := split_part(v_sec, ' · ', 1);
    for m in
      select s.id sid, k.id kid, k.name kname from public.students s join public.classes k on k.id = s.class_id
      where k.archived_at is null and k.id <> p_class and lower(trim(s.roll)) = lower(r)
        and split_part(k.name, ' · ', 1) = v_year and lower(trim(coalesce(k.subject, ''))) = lower(trim(v_sub))
    loop
      v_found := true;
      select em.marks -> (m.sid::text) into cur from public.exam_marks em where em.class_id = m.kid and em.exam_id = p_exam;
      if cur is not null and cur <> to_jsonb('A'::text) and cur <> to_jsonb(''::text) then
        raise exception 'Roll % already has % marks in % for this exam, so it cannot be reported.', r, cur #>> '{}', substr(m.kname, length(v_year) + 4);
      end if;
    end loop;
    if not v_found then
      raise exception 'Roll % is not in any other % section. If the student belongs to your section, add them to your list instead.', r, v_sub;
    end if;
  if exists (select 1 from public.paper_reports where class_id = p_class and exam_id = p_exam
             and lower(roll) = lower(r) and status = 'pending') then
    raise exception 'You have already reported roll % for this exam. The registrar has not dealt with it yet.', r;
  end if;
  if (select count(*) from public.paper_reports where reported_by = me and created_at > now() - interval '1 day') >= 100 then
    raise exception 'Too many reports today. Ask the registrar.';
  end if;
  insert into public.paper_reports (class_id, exam_id, roll, name, marks, total, note, reported_by)
    values (p_class, p_exam, r, nullif(left(btrim(coalesce(p_name, '')), 100), ''), p_marks, case when p_marks is null then null else p_total end,
            nullif(left(btrim(coalesce(p_note, '')), 500), ''), me)
    returning id into rid;
  return rid;
end $$;
