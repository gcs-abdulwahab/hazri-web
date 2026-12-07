-- Live updates: lets the app hear about saved changes (marks, attendance, students, exams, settings)
-- so open pages refresh within seconds. Run once in the Supabase SQL editor. Safe to run again.
-- Row-level security still applies: each user only hears about rows they are allowed to read.
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['exam_marks','monthly_totals','attendance_days','students','classes','class_teachers',
                           'exams','app_settings','notifications','marks_change_requests','attendance_months','programs'] loop
    if exists (select 1 from pg_tables where schemaname = 'public' and tablename = t)
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
