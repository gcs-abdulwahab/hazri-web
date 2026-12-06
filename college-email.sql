-- Only @gcslahore.edu.pk emails may be stored for teachers, admins and register assignments.
-- Same rule as collegeEmail() in public/legacy/app.js. Safe to run more than once.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'teachers_college_email') then
    alter table public.teachers add constraint teachers_college_email
      check (email is null or email = '' or lower(email) ~ '^[a-z0-9]([a-z0-9._%+-]*[a-z0-9])?@gcslahore\.edu\.pk$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'admins_college_email') then
    alter table public.admins add constraint admins_college_email
      check (lower(email) ~ '^[a-z0-9]([a-z0-9._%+-]*[a-z0-9])?@gcslahore\.edu\.pk$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'class_teachers_college_email') then
    alter table public.class_teachers add constraint class_teachers_college_email
      check (lower(teacher_email) ~ '^[a-z0-9]([a-z0-9._%+-]*[a-z0-9])?@gcslahore\.edu\.pk$');
  end if;
end $$;
