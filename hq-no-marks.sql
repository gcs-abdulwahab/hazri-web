-- HQ (Holy Quran) is attendance only: no exam marks can be saved or reported for an HQ register.
-- The app also leaves HQ out of Exams (entry, progress, reports, Excel); this is the database guard.

create or replace function public.subject_has_no_marks(p_subject text)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(btrim(p_subject), '') ~* '^(hq|holy quran|quran|tarjama?[ -]?(tul|ul)[ -]?quran|translation of (the )?holy quran)$';
$$;

create or replace function public.block_hq_marks()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.classes c where c.id = new.class_id and public.subject_has_no_marks(c.subject)) then
    raise exception 'HQ has no marks; it is attendance only.';
  end if;
  return new;
end $$;
revoke execute on function public.block_hq_marks() from public, anon, authenticated;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname='exam_marks_no_hq') then
    create trigger exam_marks_no_hq before insert or update on public.exam_marks for each row execute function public.block_hq_marks();
  end if;
  if not exists (select 1 from pg_trigger where tgname='paper_reports_no_hq') then
    create trigger paper_reports_no_hq before insert on public.paper_reports for each row execute function public.block_hq_marks();
  end if;
end $$;
