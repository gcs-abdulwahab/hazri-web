-- Hazri Register: college-wide app settings.
-- attendance_hidden = true hides the Attendance option from teachers.
-- Everyone at the college can read settings; only managers (registrar, super admin) can change them.
-- Run once in Supabase > SQL Editor. Safe to re-run.

create table if not exists public.app_settings (
  key         text primary key,
  value       jsonb not null default 'null'::jsonb,
  updated_by  text,
  updated_at  timestamptz not null default now()
);
alter table public.app_settings enable row level security;
drop policy if exists settings_read on public.app_settings;
create policy settings_read on public.app_settings for select to authenticated using (public.is_college_user());
drop policy if exists settings_manage on public.app_settings;
create policy settings_manage on public.app_settings for all to authenticated using (public.is_manager()) with check (public.is_manager());

insert into public.app_settings (key, value) values ('attendance_hidden', 'false'::jsonb)
  on conflict (key) do nothing;
-- attendance_off = true turns off Attendance, Attendance report and Reports for everyone (Settings page).
insert into public.app_settings (key, value) values ('attendance_off', 'false'::jsonb)
  on conflict (key) do nothing;
