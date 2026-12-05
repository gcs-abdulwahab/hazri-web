-- Hazri Register: "Lock submitted marks" setting (registrar / super admin, from Settings).
--   app_settings.marks_lock = true  (default): a teacher submits marks once; changing them needs the
--                                    registrar's approval (marks change requests).
--   app_settings.marks_lock = false: a teacher can change their own subject's marks at any time while
--                                    the exam is open.
-- Run once in Supabase > SQL Editor. Safe to re-run.

insert into public.app_settings (key, value) values ('marks_lock', 'true'::jsonb)
  on conflict (key) do nothing;

create or replace function public.marks_locked() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select value <> 'false'::jsonb from public.app_settings where key = 'marks_lock'), true);
$$;
grant execute on function public.marks_locked() to authenticated;

-- Teachers may update their own register's marks only while the lock is off and the exam is open.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'exam_marks' and policyname = 'em_teacher_update_unlocked') then
    create policy em_teacher_update_unlocked on public.exam_marks for update to authenticated
      using (public.is_assigned(class_id) and public.exam_open(exam_id) and not public.marks_locked())
      with check (public.is_assigned(class_id) and public.exam_open(exam_id) and not public.marks_locked());
  end if;
end $$;
