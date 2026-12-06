-- Remove every student (of one shift, or all shifts when p_shift is null) from every active register of a section.
-- Manager only. Returns how many students (distinct rolls) were removed.
create or replace function public.remove_all_students(p_section text, p_shift text default null)
returns integer language plpgsql set search_path = public as $$
declare
  v_sec text := lower(trim(p_section));
  v_shift text := case when p_shift in ('Morning','Evening') then p_shift else null end;
  v_n integer;
begin
  if not public.is_manager() then
    raise exception 'Only managers can remove students.';
  end if;
  if v_sec is null or v_sec = '' then
    raise exception 'Section cannot be blank.';
  end if;
  with d as (
    delete from public.students
    where class_id in (select id from public.classes where lower(trim(name)) = v_sec and archived_at is null)
      and (v_shift is null or coalesce(shift, 'Morning') = v_shift)
    returning lower(trim(roll)) r
  ) select count(distinct r) into v_n from d;
  return v_n;
end $$;
revoke execute on function public.remove_all_students(text, text) from public, anon;
grant execute on function public.remove_all_students(text, text) to authenticated;
