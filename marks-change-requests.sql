-- Hazri Register: a teacher asks the registrar to change marks they already submitted.
-- 1. The teacher sends a request with a reason (request_marks_change).
-- 2. The registrar or super admin approves or declines it (decide_marks_change); the teacher is notified.
-- 3. If approved, the teacher may resubmit the marks once (resubmit_marks). The marks then lock again,
--    and the registrar who approved is notified of exactly which marks changed.
-- All writes go through these functions; the table itself is read-only for the app.
begin;

create table if not exists public.marks_change_requests (
  id            uuid primary key default gen_random_uuid(),
  class_id      uuid not null references public.classes(id) on delete cascade,
  exam_id       uuid not null references public.exams(id) on delete cascade,
  requested_by  text not null,
  reason        text not null check (length(btrim(reason)) between 1 and 500),
  status        text not null default 'pending' check (status in ('pending','approved','declined','used')),
  created_at    timestamptz not null default now(),
  decided_by    text,
  decided_at    timestamptz,
  decision_note text,
  used_at       timestamptz
);
-- At most one open (pending or approved) request per subject register and exam.
create unique index if not exists mcr_one_open on public.marks_change_requests (class_id, exam_id) where status in ('pending','approved');
create index if not exists mcr_requested_by on public.marks_change_requests (requested_by, created_at desc);
alter table public.marks_change_requests enable row level security;
create policy mcr_read on public.marks_change_requests for select to authenticated
  using (requested_by = lower(auth.jwt() ->> 'email') or public.is_manager());

-- Teacher: ask to change submitted marks.
create or replace function public.request_marks_change(p_class uuid, p_exam uuid, p_reason text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare me text := lower(auth.jwt() ->> 'email'); rid uuid;
begin
  if not public.is_assigned(p_class) then raise exception 'This subject is not assigned to you.'; end if;
  if not public.exam_open(p_exam) then raise exception 'This exam is closed.'; end if;
  if not exists (select 1 from public.exam_marks where class_id = p_class and exam_id = p_exam) then
    raise exception 'These marks are not submitted yet, so you can still enter them.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'Write why the marks need to change.'; end if;
  if exists (select 1 from public.marks_change_requests where class_id = p_class and exam_id = p_exam and status in ('pending','approved')) then
    raise exception 'A change request for these marks is already open.';
  end if;
  insert into public.marks_change_requests (class_id, exam_id, requested_by, reason)
    values (p_class, p_exam, me, left(btrim(p_reason), 500)) returning id into rid;
  return rid;
end $$;

-- Registrar / super admin: approve or decline. The teacher gets a notification.
create or replace function public.decide_marks_change(p_id uuid, p_approve boolean, p_note text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare me text := lower(auth.jwt() ->> 'email'); r public.marks_change_requests; ttl text; st text;
begin
  if not public.is_manager() then raise exception 'Only the registrar or super admin can decide change requests.'; end if;
  select * into r from public.marks_change_requests where id = p_id for update;
  if not found then raise exception 'Request not found.'; end if;
  if r.status <> 'pending' then raise exception 'This request was already %.', r.status; end if;
  st := case when p_approve then 'approved' else 'declined' end;
  update public.marks_change_requests
    set status = st, decided_by = me, decided_at = now(), decision_note = nullif(left(btrim(coalesce(p_note, '')), 500), '')
    where id = p_id;
  select e.name || ' · ' || coalesce(nullif(c.subject, ''), 'Register') || ' · ' || c.name into ttl
    from public.exams e, public.classes c where e.id = r.exam_id and c.id = r.class_id;
  insert into public.notifications (recipient, kind, title, details, created_by)
    values (r.requested_by, 'marks_request', coalesce(ttl, 'Marks'),
      jsonb_build_object('status', st, 'request_id', r.id, 'class_id', r.class_id, 'exam_id', r.exam_id,
        'reason', r.reason, 'note', nullif(btrim(coalesce(p_note, '')), '')), me);
  return st;
end $$;

-- Teacher: resubmit marks once, after approval. Locks again and tells the registrar what changed.
create or replace function public.resubmit_marks(p_class uuid, p_exam uuid, p_total integer, p_marks jsonb) returns text
language plpgsql security definer set search_path to 'public' as $$
declare me text := lower(auth.jwt() ->> 'email'); r public.marks_change_requests; old public.exam_marks; ch jsonb; ttl text;
begin
  if not public.is_assigned(p_class) then raise exception 'This subject is not assigned to you.'; end if;
  if not public.exam_open(p_exam) then raise exception 'This exam is closed. Ask the registrar.'; end if;
  select * into r from public.marks_change_requests
    where class_id = p_class and exam_id = p_exam and status = 'approved' for update;
  if not found then raise exception 'The registrar has not approved a change to these marks.'; end if;
  if p_total is null or p_total < 1 or p_total > 1000 then raise exception 'Total marks must be from 1 to 1000.'; end if;
  if jsonb_typeof(p_marks) <> 'object' then raise exception 'Marks are not valid.'; end if;
  select * into old from public.exam_marks where class_id = p_class and exam_id = p_exam for update;
  if not found then raise exception 'These marks are not submitted yet.'; end if;

  update public.exam_marks set total = p_total, marks = p_marks, updated_by = me, updated_at = now()
    where class_id = p_class and exam_id = p_exam;
  update public.marks_change_requests set status = 'used', used_at = now() where id = r.id;

  select coalesce(jsonb_agg(jsonb_build_object('roll', s.roll, 'name', coalesce(s.name, ''),
           'from', coalesce(old.marks -> k, to_jsonb(''::text)), 'to', coalesce(p_marks -> k, to_jsonb(''::text)))
           order by s.idx), '[]'::jsonb)
    into ch
    from (select jsonb_object_keys(old.marks) k union select jsonb_object_keys(p_marks)) keys
    join public.students s on s.id::text = keys.k and s.class_id = p_class
    where coalesce(old.marks -> k, to_jsonb(''::text)) is distinct from coalesce(p_marks -> k, to_jsonb(''::text));
  if jsonb_array_length(ch) > 0 or old.total <> p_total then
    select e.name || ' · ' || coalesce(nullif(c.subject, ''), 'Register') || ' · ' || c.name into ttl
      from public.exams e, public.classes c where e.id = p_exam and c.id = p_class;
    insert into public.notifications (recipient, kind, title, details, created_by)
      values (coalesce(r.decided_by, me), 'marks_changed', coalesce(ttl, 'Marks'),
        jsonb_build_object('exam_id', p_exam, 'class_id', p_class, 'changes', ch, 'total_from', old.total, 'total_to', p_total,
          'request_id', r.id), me);
  end if;
  return 'saved';
end $$;

revoke all on function public.request_marks_change(uuid, uuid, text) from public, anon;
revoke all on function public.decide_marks_change(uuid, boolean, text) from public, anon;
revoke all on function public.resubmit_marks(uuid, uuid, integer, jsonb) from public, anon;
grant execute on function public.request_marks_change(uuid, uuid, text) to authenticated;
grant execute on function public.decide_marks_change(uuid, boolean, text) to authenticated;
grant execute on function public.resubmit_marks(uuid, uuid, integer, jsonb) to authenticated;
commit;
notify pgrst, 'reload schema';
