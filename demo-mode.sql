-- Hazri Register: Demo mode (registrar or super admin, from Settings or Admins).
-- Dummy data is anything saved with updated_by = 'dummy-test':
--   exam marks (exam_marks) and monthly attendance totals (monthly_totals).
--   Demo OFF: those rows are moved into demo_exam_marks / demo_monthly_totals (kept, not lost).
--   Demo ON:  they are copied back, except where a register now has real data for that exam / month.
-- app_settings.demo_mode records the state so every user sees the DEMO badge while it is on.
-- Run once in Supabase > SQL Editor. Needs app-settings.sql (app_settings table) first. Safe to re-run.

create table if not exists public.demo_exam_marks (
  class_id uuid not null,
  exam_id uuid not null,
  total integer not null default 100,
  marks jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz,
  primary key (class_id, exam_id)
);
create table if not exists public.demo_monthly_totals (
  class_id uuid not null,
  month text not null,
  delivered integer not null default 0,
  attended jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz,
  primary key (class_id, month)
);
-- Only the function below touches them.
alter table public.demo_exam_marks enable row level security;
alter table public.demo_monthly_totals enable row level security;

create or replace function public.set_demo_mode(p_on boolean) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  v_n integer := 0;
  v_a integer := 0;
begin
  if not coalesce(public.is_manager(), false) then
    raise exception 'Only the registrar or super admin can switch demo mode' using errcode = '42501';
  end if;
  if p_on then
    insert into public.exam_marks (class_id, exam_id, total, marks, updated_by, updated_at)
    select d.class_id, d.exam_id, d.total, d.marks, 'dummy-test', now()
      from public.demo_exam_marks d
     where exists (select 1 from public.classes c where c.id = d.class_id)
       and exists (select 1 from public.exams e where e.id = d.exam_id)
       and not exists (select 1 from public.exam_marks m where m.class_id = d.class_id and m.exam_id = d.exam_id);
    get diagnostics v_n = row_count;
    insert into public.monthly_totals (class_id, month, delivered, attended, updated_by, updated_at)
    select d.class_id, d.month, d.delivered, d.attended, 'dummy-test', now()
      from public.demo_monthly_totals d
     where exists (select 1 from public.classes c where c.id = d.class_id)
       and not exists (select 1 from public.monthly_totals m where m.class_id = d.class_id and m.month = d.month);
    get diagnostics v_a = row_count;
  else
    insert into public.demo_exam_marks (class_id, exam_id, total, marks, updated_by, updated_at)
    select class_id, exam_id, total, marks, updated_by, updated_at
      from public.exam_marks where updated_by = 'dummy-test'
    on conflict (class_id, exam_id) do update
      set total = excluded.total, marks = excluded.marks, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
    delete from public.exam_marks where updated_by = 'dummy-test';
    get diagnostics v_n = row_count;
    insert into public.demo_monthly_totals (class_id, month, delivered, attended, updated_by, updated_at)
    select class_id, month, delivered, attended, updated_by, updated_at
      from public.monthly_totals where updated_by = 'dummy-test'
    on conflict (class_id, month) do update
      set delivered = excluded.delivered, attended = excluded.attended, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
    delete from public.monthly_totals where updated_by = 'dummy-test';
    get diagnostics v_a = row_count;
  end if;
  insert into public.app_settings (key, value, updated_by, updated_at)
  values ('demo_mode', to_jsonb(p_on), lower(auth.jwt() ->> 'email'), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  return jsonb_build_object('on', p_on, 'rows', v_n, 'attendance_rows', v_a);
end;
$$;

revoke all on function public.set_demo_mode(boolean) from public, anon;
grant execute on function public.set_demo_mode(boolean) to authenticated;

-- Dummy marks are in the database right now, so start with demo mode ON.
insert into public.app_settings (key, value) values ('demo_mode', 'true'::jsonb) on conflict (key) do nothing;
