-- Let a teacher add students (roll + name) to a section they teach. Add only: never edits or removes anyone.
-- p_class is any register of the section; the students go into every active register of that section.
-- p_rows is [{"roll":"12","name":"Ali"}, ...]. Rolls already in the section are skipped. Returns how many were added.
create or replace function public.teacher_add_students(p_class uuid, p_rows jsonb, p_shift text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_sec text;
  v_shift text := case when p_shift in ('Morning','Evening') then p_shift else null end;
  r jsonb;
  v_roll text;
  v_name text;
  v_other text;
  c record;
  v_n integer := 0;
begin
  if not (public.is_manager() or public.is_assigned(p_class)) then
    raise exception 'You can add students only to a section you teach.';
  end if;
  select name into v_sec from public.classes where id = p_class and archived_at is null;
  if v_sec is null then raise exception 'This register is not active.'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then raise exception 'Send up to 500 students at a time.'; end if;
  -- lock the section's registers so two people adding at once do not clash
  perform 1 from public.classes where lower(trim(name)) = lower(trim(v_sec)) and archived_at is null order by id for update;
  -- shift: the one asked for, else the section's existing students, else the "(Evening)" name suffix, else Morning
  if v_shift is null then
    select s.shift into v_shift from public.students s join public.classes k on k.id = s.class_id
    where lower(trim(k.name)) = lower(trim(v_sec)) and k.archived_at is null limit 1;
  end if;
  v_shift := coalesce(v_shift, case when v_sec ilike '%(Evening)' then 'Evening' else 'Morning' end);
  for r in select * from jsonb_array_elements(p_rows) loop
    v_roll := left(trim(coalesce(r ->> 'roll', '')), 30);
    v_name := left(trim(coalesce(r ->> 'name', '')), 120);
    continue when v_roll = '';
    continue when exists (
      select 1 from public.students s join public.classes k on k.id = s.class_id
      where lower(trim(k.name)) = lower(trim(v_sec)) and k.archived_at is null and lower(trim(s.roll)) = lower(v_roll));
    -- a student belongs to one section per year: refuse a roll that is already in another section of the same year
    select k.name into v_other from public.students s join public.classes k on k.id = s.class_id
    where k.archived_at is null and lower(trim(s.roll)) = lower(v_roll)
      and split_part(k.name, ' · ', 1) = split_part(v_sec, ' · ', 1) and lower(trim(k.name)) <> lower(trim(v_sec))
    limit 1;
    if v_other is not null then
      raise exception 'Roll % is already in % (%). A student can be in one section only: check the roll number, or ask the registrar to move them.',
        v_roll, substr(v_other, length(split_part(v_other, ' · ', 1)) + 4), split_part(v_other, ' · ', 1);
    end if;
    for c in select id, next_idx from public.classes where lower(trim(name)) = lower(trim(v_sec)) and archived_at is null order by id loop
      insert into public.students (id, class_id, idx, roll, name, prior_present, prior_held, shift)
      values (gen_random_uuid(), c.id, c.next_idx, v_roll, v_name, 0, 0, v_shift);
      update public.classes set next_idx = next_idx + 1 where id = c.id;
    end loop;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke execute on function public.teacher_add_students(uuid, jsonb, text) from public, anon;
grant execute on function public.teacher_add_students(uuid, jsonb, text) to authenticated;
