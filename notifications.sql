-- Hazri Register: notifications to teachers (e.g. the registrar changed submitted exam marks).
-- Managers (registrar, super admin) create them; each teacher sees and marks read only their own.
-- Run once in Supabase > SQL Editor.

create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  recipient   text not null,
  kind        text not null default 'marks_changed',
  title       text not null,
  details     jsonb not null default '{}'::jsonb,
  created_by  text,
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);
create index if not exists notifications_recipient on public.notifications (lower(recipient), created_at desc);
alter table public.notifications enable row level security;
create policy notif_read on public.notifications for select to authenticated
  using (lower(recipient) = lower(auth.jwt() ->> 'email') or public.is_manager());
create policy notif_insert on public.notifications for insert to authenticated
  with check (public.is_manager());
create policy notif_mark_read on public.notifications for update to authenticated
  using (lower(recipient) = lower(auth.jwt() ->> 'email'))
  with check (lower(recipient) = lower(auth.jwt() ->> 'email'));
