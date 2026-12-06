-- Papers a teacher has but whose roll number is not in their marks list.
-- The teacher reports the paper (roll, name, marks) to the registrar. The registrar finds the student
-- (in this register or another section's register of the same subject) and, if the student is marked
-- Absent or has no marks there, enters the reported marks with one click. Or dismisses the report.

create table if not exists public.paper_reports (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  exam_id uuid not null references public.exams(id) on delete cascade,
  roll text not null,
  name text,
  marks numeric not null,
  total integer not null,
  note text,
  reported_by text not null,
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','done','dismissed')),
  resolved_by text,
  resolved_at timestamptz,
  resolved_class uuid,
  resolved_note text
);
create index if not exists paper_reports_exam_idx on public.paper_reports (exam_id, status);
alter table public.paper_reports enable row level security;

-- Read: the teacher who reported it, and the registrar. Writes only through the functions below.
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='paper_reports' and policyname='pr_read') then
    create policy pr_read on public.paper_reports for select to authenticated
      using (reported_by = lower(auth.jwt() ->> 'email') or public.is_manager());
  end if;
end $$;
revoke all on public.paper_reports from anon;
revoke insert, update, delete, truncate on public.paper_reports from authenticated;
grant select on public.paper_reports to authenticated;

-- Teacher: report a paper for one of their registers while the exam is open.
create or replace function public.report_paper(p_class uuid, p_exam uuid, p_roll text, p_name text,
  p_marks numeric, p_total integer, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me text := lower(auth.jwt() ->> 'email'); rid uuid; r text := btrim(coalesce(p_roll, ''));
begin
  if not public.is_assigned(p_class) then raise exception 'This subject is not assigned to you.'; end if;
  if not public.exam_open(p_exam) then raise exception 'This exam is closed. Ask the registrar.'; end if;
  if r = '' or length(r) > 30 then raise exception 'Enter the roll number written on the paper.'; end if;
  if p_total is null or p_total < 1 or p_total > 1000 then raise exception 'Total marks must be from 1 to 1000.'; end if;
  if p_marks is null or p_marks < 0 or p_marks > p_total then raise exception 'Marks must be from 0 to %.', p_total; end if;
  if p_marks <> round(p_marks, 2) then raise exception 'Marks can have at most two decimals.'; end if;
  if exists (select 1 from public.paper_reports where class_id = p_class and exam_id = p_exam
             and lower(roll) = lower(r) and status = 'pending') then
    raise exception 'You have already reported roll % for this exam. The registrar has not dealt with it yet.', r;
  end if;
  if (select count(*) from public.paper_reports where reported_by = me and created_at > now() - interval '1 day') >= 100 then
    raise exception 'Too many reports today. Ask the registrar.';
  end if;
  insert into public.paper_reports (class_id, exam_id, roll, name, marks, total, note, reported_by)
    values (p_class, p_exam, r, nullif(left(btrim(coalesce(p_name, '')), 100), ''), p_marks, p_total,
            nullif(left(btrim(coalesce(p_note, '')), 500), ''), me)
    returning id into rid;
  return rid;
end $$;

-- Registrar: put the reported marks in for a student who is marked Absent (or has no marks) in that register.
create or replace function public.apply_paper_report(p_id uuid, p_student uuid)
returns text language plpgsql security definer set search_path = public as $$
declare me text := lower(auth.jwt() ->> 'email'); r public.paper_reports; st public.students; em public.exam_marks;
  cur jsonb; ttl text; tch text; mk jsonb;
begin
  if not public.is_manager() then raise exception 'Only the registrar can do this.'; end if;
  select * into r from public.paper_reports where id = p_id for update;
  if not found then raise exception 'This report no longer exists.'; end if;
  if r.status <> 'pending' then raise exception 'This report has already been dealt with.'; end if;
  select * into st from public.students where id = p_student;
  if not found then raise exception 'Student not found.'; end if;
  if lower(btrim(st.roll)) <> lower(r.roll) then raise exception 'That student has a different roll number.'; end if;
  select * into em from public.exam_marks where class_id = st.class_id and exam_id = r.exam_id for update;
  if not found then raise exception 'No marks are entered for that register yet. The teacher should enter them first.'; end if;
  if em.total <> r.total then
    raise exception 'The paper is out of % but that register is out of %. Enter the marks yourself in the register.', r.total, em.total;
  end if;
  cur := em.marks -> (st.id::text);
  if cur is not null and cur <> to_jsonb('A'::text) and cur <> to_jsonb(''::text) then
    raise exception 'Roll % already has % marks in that register.', st.roll, cur #>> '{}';
  end if;
  mk := to_jsonb(r.marks);
  update public.exam_marks set marks = marks || jsonb_build_object(st.id::text, mk), updated_by = me, updated_at = now()
    where class_id = em.class_id and exam_id = em.exam_id;
  update public.paper_reports set status = 'done', resolved_by = me, resolved_at = now(), resolved_class = st.class_id
    where id = r.id;

  select e.name || ' · ' || coalesce(nullif(c.subject, ''), 'Register') || ' · ' || c.name into ttl
    from public.exams e, public.classes c where e.id = r.exam_id and c.id = st.class_id;
  insert into public.notifications (recipient, kind, title, details, created_by)
    values (r.reported_by, 'paper_report', coalesce(ttl, 'Marks'),
      jsonb_build_object('status', 'done', 'exam_id', r.exam_id, 'class_id', st.class_id, 'roll', st.roll,
        'name', coalesce(st.name, r.name, ''), 'marks', r.marks, 'total', r.total, 'from', coalesce(cur, to_jsonb(''::text))), me);
  -- The teacher of the register that changed, if someone else, sees the change like any registrar edit.
  select lower(teacher_email) into tch from public.class_teachers
    where class_id = st.class_id and (to_day is null or to_day >= (now() at time zone 'Asia/Karachi')::date)
    order by from_day desc nulls last limit 1;
  if tch is not null and tch <> r.reported_by and tch <> me then
    insert into public.notifications (recipient, kind, title, details, created_by)
      values (tch, 'marks_changed', coalesce(ttl, 'Marks'),
        jsonb_build_object('exam_id', r.exam_id, 'class_id', st.class_id, 'total_from', em.total, 'total_to', em.total,
          'changes', jsonb_build_array(jsonb_build_object('roll', st.roll, 'name', coalesce(st.name, ''),
            'from', coalesce(cur, to_jsonb(''::text)), 'to', mk))), me);
  end if;
  return 'saved';
end $$;

-- Registrar: close a report without entering marks.
create or replace function public.dismiss_paper_report(p_id uuid, p_note text)
returns text language plpgsql security definer set search_path = public as $$
declare me text := lower(auth.jwt() ->> 'email'); r public.paper_reports; ttl text;
begin
  if not public.is_manager() then raise exception 'Only the registrar can do this.'; end if;
  select * into r from public.paper_reports where id = p_id for update;
  if not found then raise exception 'This report no longer exists.'; end if;
  if r.status <> 'pending' then raise exception 'This report has already been dealt with.'; end if;
  update public.paper_reports set status = 'dismissed', resolved_by = me, resolved_at = now(),
    resolved_note = nullif(left(btrim(coalesce(p_note, '')), 500), '') where id = r.id;
  select e.name || ' · ' || coalesce(nullif(c.subject, ''), 'Register') || ' · ' || c.name into ttl
    from public.exams e, public.classes c where e.id = r.exam_id and c.id = r.class_id;
  insert into public.notifications (recipient, kind, title, details, created_by)
    values (r.reported_by, 'paper_report', coalesce(ttl, 'Marks'),
      jsonb_build_object('status', 'dismissed', 'exam_id', r.exam_id, 'class_id', r.class_id, 'roll', r.roll,
        'name', coalesce(r.name, ''), 'marks', r.marks, 'total', r.total, 'note', nullif(btrim(coalesce(p_note, '')), '')), me);
  return 'dismissed';
end $$;

revoke execute on function public.report_paper(uuid, uuid, text, text, numeric, integer, text) from public, anon;
revoke execute on function public.apply_paper_report(uuid, uuid) from public, anon;
revoke execute on function public.dismiss_paper_report(uuid, text) from public, anon;
grant execute on function public.report_paper(uuid, uuid, text, text, numeric, integer, text) to authenticated;
grant execute on function public.apply_paper_report(uuid, uuid) to authenticated;
grant execute on function public.dismiss_paper_report(uuid, text) to authenticated;
