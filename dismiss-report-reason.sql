-- Dismissing a teacher's report needs a reason; the teacher sees it in the notification.
create or replace function public.dismiss_paper_report(p_id uuid, p_note text)
returns text language plpgsql security definer set search_path = public as $$
declare me text := lower(auth.jwt() ->> 'email'); r public.paper_reports; ttl text; v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  if not public.is_manager() then raise exception 'Only the registrar can do this.'; end if;
  if v_note is null then raise exception 'Write the reason for dismissing, so the teacher knows why.'; end if;
  select * into r from public.paper_reports where id = p_id for update;
  if not found then raise exception 'This report no longer exists.'; end if;
  if r.status <> 'pending' then raise exception 'This report has already been dealt with.'; end if;
  update public.paper_reports set status = 'dismissed', resolved_by = me, resolved_at = now(), resolved_note = v_note where id = r.id;
  select e.name || ' · ' || coalesce(nullif(c.subject, ''), 'Register') || ' · ' || c.name into ttl
    from public.exams e, public.classes c where e.id = r.exam_id and c.id = r.class_id;
  insert into public.notifications (recipient, kind, title, details, created_by)
    values (r.reported_by, 'paper_report', coalesce(ttl, 'Marks'),
      jsonb_build_object('status', 'dismissed', 'exam_id', r.exam_id, 'class_id', r.class_id, 'roll', r.roll,
        'name', coalesce(r.name, ''), 'marks', r.marks, 'total', r.total, 'note', v_note), me);
  return 'dismissed';
end $$;
