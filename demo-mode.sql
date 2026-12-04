-- Hazri Register: Demo mode (super admin only).
-- Dummy data is the exam marks saved with updated_by = 'dummy-test'.
--   Demo OFF: those rows are moved out of exam_marks into demo_exam_marks (kept, not lost).
--   Demo ON:  they are copied back, except where a register now has real marks for that exam.
-- app_settings.demo_mode records the state so every user sees the DEMO badge while it is on.
-- Run once in Supabase > SQL Editor. Needs app-settings.sql (app_settings table) first.

create table if not exists public.demo_exam_marks (
  class_id uuid not null,
  exam_id uuid not null,
  total integer not null default 100,
  marks jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz,
  primary key (class_id, exam_id)
);
-- Only the function below touches it.
alter table public.demo_exam_marks enable row level security;

create or replace function public.set_demo_mode(p_on boolean) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  v_n integer := 0;
begin
  if not coalesce(public.is_super(), false) then
    raise exception 'Only the super admin can switch demo mode' using errcode = '42501';
  end if;
  if p_on then
    insert into public.exam_marks (class_id, exam_id, total, marks, updated_by, updated_at)
    select d.class_id, d.exam_id, d.total, d.marks, 'dummy-test', now()
      from public.demo_exam_marks d
     where exists (select 1 from public.classes c where c.id = d.class_id)
       and exists (select 1 from public.exams e where e.id = d.exam_id)
       and not exists (select 1 from public.exam_marks m where m.class_id = d.class_id and m.exam_id = d.exam_id);
    get diagnostics v_n = row_count;
  else
    insert into public.demo_exam_marks (class_id, exam_id, total, marks, updated_by, updated_at)
    select class_id, exam_id, total, marks, updated_by, updated_at
      from public.exam_marks where updated_by = 'dummy-test'
    on conflict (class_id, exam_id) do update
      set total = excluded.total, marks = excluded.marks, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
    delete from public.exam_marks where updated_by = 'dummy-test';
    get diagnostics v_n = row_count;
  end if;
  insert into public.app_settings (key, value, updated_by, updated_at)
  values ('demo_mode', to_jsonb(p_on), lower(auth.jwt() ->> 'email'), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  return jsonb_build_object('on', p_on, 'rows', v_n);
end;
$$;

revoke all on function public.set_demo_mode(boolean) from public, anon;
grant execute on function public.set_demo_mode(boolean) to authenticated;

-- Dummy marks are in the database right now, so start with demo mode ON.
insert into public.app_settings (key, value) values ('demo_mode', 'true'::jsonb) on conflict (key) do nothing;
