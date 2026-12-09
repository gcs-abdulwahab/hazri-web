-- Only the registrar (a manager) can change a student's roll number.
-- Teachers can still add students and edit names, father name and phone where the app allows,
-- but any change to students.roll by a non-manager is refused by the database.
-- SQL Editor / service runs (no signed-in user) are not blocked.

create or replace function public.students_roll_lock()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.roll is distinct from old.roll
     and auth.uid() is not null
     and not coalesce(public.is_manager(), false) then
    raise exception 'Only the registrar can change a roll number.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists students_roll_lock on public.students;
create trigger students_roll_lock
  before update of roll on public.students
  for each row execute function public.students_roll_lock();
