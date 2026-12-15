-- Allow teachers to submit Morning and Evening exam marks independently.
-- Run once in Supabase > SQL Editor after exams.sql and marks-lock.sql.
-- Marks remain in exam_marks keyed by student ID; this function merges only the selected shift.

create or replace function public.save_exam_shift_marks(
  p_class uuid,
  p_exam uuid,
  p_total integer,
  p_shift text,
  p_marks jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.exam_marks;
  v_locked boolean;
  v_expected integer;
  v_exists boolean;
begin
  if auth.uid() is null then
    raise exception 'Sign in before saving marks.';
  end if;
  if not public.is_assigned(p_class) then
    raise exception 'This subject is not assigned to you.';
  end if;
  if not public.exam_open(p_exam) then
    raise exception 'This exam is closed. Ask the registrar.';
  end if;
  if p_shift is null or p_shift not in ('Morning', 'Evening') then
    raise exception 'Choose Morning or Evening before saving.';
  end if;
  if p_total is null or p_total < 1 or p_total > 1000 then
    raise exception 'Total marks must be from 1 to 1000.';
  end if;
  if p_marks is null or jsonb_typeof(p_marks) <> 'object' then
    raise exception 'Marks are not valid.';
  end if;

  select count(*)::integer into v_expected
  from public.students s
  where s.class_id = p_class and s.shift = p_shift;
  if v_expected = 0 then
    raise exception 'There are no students in this shift.';
  end if;
  if (select count(*) from jsonb_object_keys(p_marks)) <> v_expected then
    raise exception 'Enter marks or Absent for every student in this shift.';
  end if;
  if exists (
    select 1
    from jsonb_each(p_marks) as item(student_id, mark)
    where not exists (
      select 1 from public.students s
      where s.class_id = p_class and s.shift = p_shift and s.id::text = item.student_id
    )
    or case
      when item.mark = '"A"'::jsonb then false
      when jsonb_typeof(item.mark) = 'number' then
        (item.mark #>> '{}')::numeric < 0 or (item.mark #>> '{}')::numeric > p_total
      else true
    end
  ) then
    raise exception 'Marks must be numbers from 0 to the total, or A for absent.';
  end if;
  if exists (
    select 1 from public.students s
    where s.class_id = p_class and s.shift = p_shift
      and not (p_marks ? s.id::text)
  ) then
    raise exception 'Enter marks or Absent for every student in this shift.';
  end if;

  -- Serialize first submissions so Morning and Evening can safely create or merge the same register row.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext(p_class::text || ':' || p_exam::text)
  );
  select * into v_old
  from public.exam_marks em
  where em.class_id = p_class and em.exam_id = p_exam
  for update;
  v_exists := found;

  select coalesce((
    select st.value <> 'false'::jsonb
    from public.app_settings st
    where st.key = 'marks_lock'
  ), true) into v_locked;

  if v_exists and v_locked and exists (
    select 1 from public.students s
    where s.class_id = p_class and s.shift = p_shift
      and v_old.marks ? s.id::text
  ) then
    raise exception 'These shift marks are already submitted. Ask the registrar to approve a change.';
  end if;

  if v_exists then
    update public.exam_marks
    set total = p_total,
        marks = coalesce(v_old.marks, '{}'::jsonb) || p_marks,
        updated_by = lower(auth.jwt() ->> 'email'),
        updated_at = pg_catalog.now()
    where class_id = p_class and exam_id = p_exam;
  else
    insert into public.exam_marks (class_id, exam_id, total, marks, updated_by, updated_at)
    values (p_class, p_exam, p_total, p_marks, lower(auth.jwt() ->> 'email'), pg_catalog.now());
  end if;
end;
$$;

revoke all on function public.save_exam_shift_marks(uuid, uuid, integer, text, jsonb) from public, anon;
grant execute on function public.save_exam_shift_marks(uuid, uuid, integer, text, jsonb) to authenticated;

notify pgrst, 'reload schema';
