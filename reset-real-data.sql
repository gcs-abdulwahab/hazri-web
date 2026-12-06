-- Registrar: reset real (non-demo) data. Everything removed is copied to backup tables first.
--   p_exam  : one exam's marks (with its change requests and paper reports); null = every exam
--   p_marks : reset exam marks
--   p_att   : reset monthly attendance (all months)
-- Students, classes, teachers and exams themselves are never touched. Demo rows (updated_by = 'dummy-test') are left alone.
create table if not exists public.reset_backup_exam_marks (like public.exam_marks, reset_at timestamptz not null default now(), reset_by text);
create table if not exists public.reset_backup_marks_requests (like public.marks_change_requests, reset_at timestamptz not null default now(), reset_by text);
create table if not exists public.reset_backup_paper_reports (like public.paper_reports, reset_at timestamptz not null default now(), reset_by text);
create table if not exists public.reset_backup_monthly_totals (like public.monthly_totals, reset_at timestamptz not null default now(), reset_by text);
alter table public.reset_backup_exam_marks enable row level security;
alter table public.reset_backup_marks_requests enable row level security;
alter table public.reset_backup_paper_reports enable row level security;
alter table public.reset_backup_monthly_totals enable row level security;

create or replace function public.reset_real_data(p_exam uuid, p_marks boolean, p_att boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me text := lower(auth.jwt() ->> 'email');
  v_m integer := 0; v_r integer := 0; v_p integer := 0; v_a integer := 0;
begin
  if not coalesce(public.is_manager(), false) then raise exception 'Only the registrar can reset data.'; end if;
  if not coalesce(p_marks, false) and not coalesce(p_att, false) then raise exception 'Choose what to reset.'; end if;
  if p_exam is not null and not exists (select 1 from public.exams where id = p_exam) then raise exception 'That exam no longer exists.'; end if;
  if coalesce(p_marks, false) then
    insert into public.reset_backup_exam_marks select m.*, now(), me from public.exam_marks m
      where m.updated_by is distinct from 'dummy-test' and (p_exam is null or m.exam_id = p_exam);
    delete from public.exam_marks m where m.updated_by is distinct from 'dummy-test' and (p_exam is null or m.exam_id = p_exam);
    get diagnostics v_m = row_count;
    insert into public.reset_backup_marks_requests select x.*, now(), me from public.marks_change_requests x where p_exam is null or x.exam_id = p_exam;
    delete from public.marks_change_requests x where p_exam is null or x.exam_id = p_exam;
    get diagnostics v_r = row_count;
    insert into public.reset_backup_paper_reports select x.*, now(), me from public.paper_reports x where p_exam is null or x.exam_id = p_exam;
    delete from public.paper_reports x where p_exam is null or x.exam_id = p_exam;
    get diagnostics v_p = row_count;
  end if;
  if coalesce(p_att, false) then
    insert into public.reset_backup_monthly_totals select t.*, now(), me from public.monthly_totals t where t.updated_by is distinct from 'dummy-test';
    delete from public.monthly_totals t where t.updated_by is distinct from 'dummy-test';
    get diagnostics v_a = row_count;
  end if;
  return jsonb_build_object('mark_sheets', v_m, 'requests', v_r, 'reports', v_p, 'attendance', v_a);
end $$;
revoke execute on function public.reset_real_data(uuid, boolean, boolean) from public, anon;
grant execute on function public.reset_real_data(uuid, boolean, boolean) to authenticated;
