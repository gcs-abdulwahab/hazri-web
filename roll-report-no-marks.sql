-- Teachers report a missing roll number (roll + name) to the registrar, without marks.
-- Older reports with marks keep working (apply_paper_report).
alter table public.paper_reports alter column marks drop not null, alter column total drop not null;

create or replace function public.report_paper(p_class uuid, p_exam uuid, p_roll text, p_name text, p_marks numeric, p_total integer, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me text := lower(auth.jwt() ->> 'email'); rid uuid; r text := btrim(coalesce(p_roll, ''));
begin
  if not public.is_assigned(p_class) then raise exception 'This subject is not assigned to you.'; end if;
  if not public.exam_open(p_exam) then raise exception 'This exam is closed. Ask the registrar.'; end if;
  if r = '' or length(r) > 30 then raise exception 'Enter the roll number.'; end if;
  if p_marks is not null then
    if p_total is null or p_total < 1 or p_total > 1000 then raise exception 'Total marks must be from 1 to 1000.'; end if;
    if p_marks < 0 or p_marks > p_total then raise exception 'Marks must be from 0 to %.', p_total; end if;
    if p_marks <> round(p_marks, 2) then raise exception 'Marks can have at most two decimals.'; end if;
  end if;
  if exists (select 1 from public.paper_reports where class_id = p_class and exam_id = p_exam
             and lower(roll) = lower(r) and status = 'pending') then
    raise exception 'You have already reported roll % for this exam. The registrar has not dealt with it yet.', r;
  end if;
  if (select count(*) from public.paper_reports where reported_by = me and created_at > now() - interval '1 day') >= 100 then
    raise exception 'Too many reports today. Ask the registrar.';
  end if;
  insert into public.paper_reports (class_id, exam_id, roll, name, marks, total, note, reported_by)
    values (p_class, p_exam, r, nullif(left(btrim(coalesce(p_name, '')), 100), ''), p_marks, case when p_marks is null then null else p_total end,
            nullif(left(btrim(coalesce(p_note, '')), 500), ''), me)
    returning id into rid;
  return rid;
end $$;

-- Registrar: the reported student is now in the teacher's list. Close the report and tell the teacher.
create or replace function public.close_roll_report(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare me text := lower(auth.jwt() ->> 'email'); r public.paper_reports; ttl text;
begin
  if not public.is_manager() then raise exception 'Only the registrar can do this.'; end if;
  select * into r from public.paper_reports where id = p_id for update;
  if not found then raise exception 'This report no longer exists.'; end if;
  if r.status <> 'pending' then raise exception 'This report has already been dealt with.'; end if;
  update public.paper_reports set status = 'done', resolved_by = me, resolved_at = now(), resolved_class = r.class_id where id = r.id;
  select e.name || ' · ' || coalesce(nullif(c.subject, ''), 'Register') || ' · ' || c.name into ttl
    from public.exams e, public.classes c where e.id = r.exam_id and c.id = r.class_id;
  insert into public.notifications (recipient, kind, title, details, created_by)
    values (r.reported_by, 'paper_report', coalesce(ttl, 'Student added'),
      jsonb_build_object('status', 'added', 'exam_id', r.exam_id, 'class_id', r.class_id, 'roll', r.roll, 'name', coalesce(r.name, '')), me);
  return 'saved';
end $$;
revoke execute on function public.close_roll_report(uuid) from public, anon;
grant execute on function public.close_roll_report(uuid) to authenticated;
