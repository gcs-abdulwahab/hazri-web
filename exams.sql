-- Hazri Register: exams and marks.
-- The registrar (a manager) creates an exam, e.g. "December Test", and opens it.
-- Teachers then enter, for each of their subject registers, the total marks and each student's marks.
-- Teachers cannot see or change exams that are not open. Managers can always; admins can read.
-- Run once in Supabase > SQL Editor. Safe to re-run.

create table if not exists public.exams (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(btrim(name)) between 1 and 100),
  total_marks  integer not null default 100 check (total_marks between 1 and 1000),
  open         boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_by   text,
  updated_at   timestamptz not null default now()
);
alter table public.exams enable row level security;
drop policy if exists exams_read on public.exams;
create policy exams_read on public.exams for select to authenticated using (public.is_college_user());
drop policy if exists exams_manage on public.exams;
create policy exams_manage on public.exams for all to authenticated using (public.is_manager()) with check (public.is_manager());

create or replace function public.exam_open(e uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.exams where id = e and open);
$$;
grant execute on function public.exam_open(uuid) to authenticated;

-- One row per subject register per exam. marks = {"<student id>": number, or "A" for absent}.
create table if not exists public.exam_marks (
  class_id    uuid not null references public.classes(id) on delete cascade,
  exam_id     uuid not null references public.exams(id) on delete cascade,
  total       integer not null default 100 check (total between 1 and 1000),
  marks       jsonb not null default '{}'::jsonb,
  updated_by  text,
  updated_at  timestamptz not null default now(),
  primary key (class_id, exam_id)
);
alter table public.exam_marks enable row level security;
drop policy if exists em_manager_all on public.exam_marks;
create policy em_manager_all on public.exam_marks for all to authenticated using (public.is_manager()) with check (public.is_manager());
drop policy if exists em_admin_read on public.exam_marks;
create policy em_admin_read on public.exam_marks for select to authenticated using (public.is_admin());
drop policy if exists em_teacher_read on public.exam_marks;
create policy em_teacher_read on public.exam_marks for select to authenticated
  using (public.is_assigned(class_id) and public.exam_open(exam_id));
drop policy if exists em_teacher_insert on public.exam_marks;
create policy em_teacher_insert on public.exam_marks for insert to authenticated
  with check (public.is_assigned(class_id) and public.exam_open(exam_id));
-- Teachers submit marks once: they may insert, but not update. Managers (registrar, super admin) can still correct them.
drop policy if exists em_teacher_update on public.exam_marks;

-- Pass mark per exam, set by the registrar (default 33%).
alter table public.exams add column if not exists pass_pct numeric(5,2) not null default 33 check (pass_pct between 0 and 100);
