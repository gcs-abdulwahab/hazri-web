-- Open student results page (results.html) and security hardening, 2026-12-06. Safe to run more than once.

-- 1. Registrar's switch for the student results page. Off until they turn it on in Settings.
insert into public.app_settings (key, value, updated_by, updated_at)
values ('student_portal', 'false'::jsonb, 'setup', now())
on conflict (key) do nothing;

-- 2. One student's exam marks, for the open results page. Needs no sign-in.
--    Returns nothing unless the registrar has switched the page on. Gives only this student's
--    name, section and marks: never father's details, phone numbers, ids or other students.
create or replace function public.public_student_report(p_year text, p_shift text, p_roll text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare
  v_roll text := lower(btrim(coalesce(p_roll, '')));
  v_year text := btrim(coalesce(p_year, ''));
  v_shift text := btrim(coalesce(p_shift, ''));
  v_on boolean;
  v_name text;
  v_sec text;
  v_out jsonb;
begin
  select (value = 'true'::jsonb) into v_on from public.app_settings where key = 'student_portal';
  if not coalesce(v_on, false) then return jsonb_build_object('enabled', false); end if;
  if v_year not in ('First Year', 'Second Year') or v_shift not in ('Morning', 'Evening')
     or v_roll = '' or length(v_roll) > 20 then
    return jsonb_build_object('enabled', true, 'found', false);
  end if;

  select coalesce(nullif(btrim(s.name), ''), ''), regexp_replace(c.name, '^[^·]*·\s*', '')
    into v_name, v_sec
    from public.students s join public.classes c on c.id = s.class_id
   where c.archived_at is null and split_part(c.name, ' · ', 1) = v_year
     and coalesce(nullif(s.shift, ''), 'Morning') = v_shift
     and lower(btrim(s.roll)) = v_roll
   order by (coalesce(btrim(s.name), '') = '') , c.name
   limit 1;
  if v_sec is null then return jsonb_build_object('enabled', true, 'found', false); end if;

  select coalesce(jsonb_agg(jsonb_build_object('exam', ex.name, 'pass_pct', ex.pass_pct, 'subjects', ex.subjects) order by ex.created_at), '[]'::jsonb)
    into v_out
    from (
      select e.id, e.name, e.pass_pct, e.created_at,
             jsonb_agg(jsonb_build_object('subject', coalesce(nullif(c.subject, ''), 'General'),
                                          'mark', m.marks -> s.id::text, 'total', m.total)
                       order by c.subject) as subjects
        from public.students s
        join public.classes c on c.id = s.class_id
        join public.exam_marks m on m.class_id = c.id
        join public.exams e on e.id = m.exam_id
       where c.archived_at is null and split_part(c.name, ' · ', 1) = v_year
         and coalesce(nullif(s.shift, ''), 'Morning') = v_shift
         and lower(btrim(s.roll)) = v_roll
         and m.updated_by is distinct from 'dummy-test'
         and m.marks ? s.id::text
       group by e.id, e.name, e.pass_pct, e.created_at
    ) ex;

  return jsonb_build_object('enabled', true, 'found', true, 'name', v_name, 'roll', btrim(p_roll),
                            'section', v_sec, 'year', v_year, 'shift', v_shift, 'exams', v_out);
end;
$function$;
revoke execute on function public.public_student_report(text, text, text) from public;
grant execute on function public.public_student_report(text, text, text) to anon, authenticated;

-- 3. Does the signed-in user still have the default password 123456? The app then makes them choose a new one.
create or replace function public.my_password_is_default()
returns boolean language sql stable security definer set search_path to 'public', 'extensions' as $function$
  select coalesce((select u.encrypted_password = extensions.crypt('123456', u.encrypted_password)
                     from auth.users u where u.id = auth.uid()), false);
$function$;
revoke execute on function public.my_password_is_default() from public, anon;
grant execute on function public.my_password_is_default() to authenticated;

-- 4. A new password may not be the default or another very common one.
create or replace function public.change_my_password(p_current text, p_new text)
returns text language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare uid uuid := auth.uid(); hash text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select encrypted_password into hash from auth.users where id = uid;
  if hash is null or hash = '' or hash <> extensions.crypt(coalesce(p_current, ''), hash) then
    raise exception 'Your current password is not correct.';
  end if;
  if coalesce(length(p_new), 0) < 8 then raise exception 'The new password must be at least 8 characters.'; end if;
  if p_new = p_current then raise exception 'The new password is the same as the current one.'; end if;
  if lower(p_new) in ('12345678', '123456789', '1234567890', 'password', 'password1', 'gcslahore', '11111111', '00000000', 'qwerty123', 'abcd1234')
     or p_new ~ '^(.)\1+$' then
    raise exception 'That password is too easy to guess. Choose another one.';
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_new, extensions.gen_salt('bf')), updated_at = now() where id = uid;
  return 'updated';
end $function$;

-- 5. Signed-out visitors need none of these. (Signed-in users keep them; each checks the caller itself.)
revoke execute on function public.exam_open(uuid) from public, anon;
revoke execute on function public.is_assigned(uuid) from public, anon;
revoke execute on function public.is_assigned_on(uuid, date) from public, anon;
revoke execute on function public.is_college_user() from public, anon;
revoke execute on function public.is_manager() from public, anon;
revoke execute on function public.marks_locked() from public, anon;
revoke execute on function public.month_enabled(text) from public, anon;
revoke execute on function public.student_report_data(text, text) from public, anon;
revoke execute on function public.add_student(text, text, text) from public, anon;
revoke execute on function public.archive_section(text) from public, anon;
revoke execute on function public.assign_teacher(text, text, date, text[]) from public, anon;
revoke execute on function public.create_section(text, text[]) from public, anon;
revoke execute on function public.remove_student(text, text) from public, anon;
revoke execute on function public.rename_section(text, text) from public, anon;
revoke execute on function public.save_day(uuid, date, jsonb) from public, anon;
revoke execute on function public.save_month(uuid, text, integer, jsonb) from public, anon;
revoke execute on function public.unassign_teacher(text, text, text[]) from public, anon;
grant execute on function public.exam_open(uuid), public.is_assigned(uuid), public.is_assigned_on(uuid, date),
  public.is_college_user(), public.is_manager(), public.marks_locked(), public.month_enabled(text),
  public.student_report_data(text, text), public.add_student(text, text, text), public.archive_section(text),
  public.assign_teacher(text, text, date, text[]), public.create_section(text, text[]), public.remove_student(text, text),
  public.rename_section(text, text), public.save_day(uuid, date, jsonb), public.save_month(uuid, text, integer, jsonb),
  public.unassign_teacher(text, text, text[]) to authenticated;

-- 6. Replaces public_student_report (step 2): a roll can be in more than one section, so marks are kept to one
--    section, and the student picks theirs when the roll is in several. The old function is no longer callable.
revoke execute on function public.public_student_report(text, text, text) from public, anon, authenticated;
-- public.public_student_result(p_year, p_shift, p_roll, p_section default null): see the live definition
--   (select pg_get_functiondef('public.public_student_result(text,text,text,text)'::regprocedure)).

-- 7. (applied 2026-12-06) College name set in Settings (app_settings.college_name), read by the results page via
--    public.public_college_name(). public_student_result now also returns sec_avg and class_avg per subject,
--    computed with public.register_avg_pct(marks, total); demo marks are included and flagged while demo mode is on.
--    Live definitions: select pg_get_functiondef('public.public_student_result(text,text,text,text)'::regprocedure);
-- 8. (applied 2026-12-06) public.exam_position(exam, head, section, roll, demo) gives section and class rank; public_student_result returns it as 'position' per exam.
