-- Registrar and super admin change a teacher's username (college email) and/or password.
-- Changing the email also moves the teacher's assignments, notifications and history to the new email.
-- Only the super admin can change the login of an account listed in Admins, so the registrar
-- cannot take over an admin account.
begin;
create or replace function public.change_teacher_login(p_id uuid, p_email text, p_password text) returns text
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare
  old_em text; nm text; uid uuid;
  em text := lower(trim(coalesce(p_email, '')));
  pw text := coalesce(p_password, '');
begin
  if not public.is_manager() then raise exception 'Only the registrar or super admin can change logins.'; end if;
  select email, name into old_em, nm from public.teachers where id = p_id;
  if not found then raise exception 'Teacher not found.'; end if;
  if old_em is null then raise exception 'This teacher has no login yet. Create one first.'; end if;
  old_em := lower(old_em);
  if em = '' then em := old_em; end if;
  if em !~ '^[^@\s]+@gcslahore\.edu\.pk$' then raise exception 'Use a full @gcslahore.edu.pk email.'; end if;
  if pw <> '' and length(pw) < 6 then raise exception 'The password must be at least 6 characters.'; end if;
  if em = old_em and pw = '' then raise exception 'Nothing to change.'; end if;
  if exists (select 1 from public.admins where email = old_em) and not public.is_super() then
    raise exception 'Only the super admin can change the login of an admin account.';
  end if;

  select id into uid from auth.users where lower(email) = old_em;

  if em <> old_em then
    if exists (select 1 from public.admins where email = em) then raise exception 'This email belongs to an admin account.'; end if;
    if exists (select 1 from public.teachers where lower(email) = em and id <> p_id) then raise exception 'Another teacher already uses this email.'; end if;
    if exists (select 1 from auth.users where lower(email) = em) then raise exception 'A login with this email already exists.'; end if;
    if exists (select 1 from public.class_teachers where teacher_email = em) then raise exception 'This email already has registers assigned to it.'; end if;

    if uid is not null then
      update auth.users set email = em, updated_at = now() where id = uid;
      update auth.identities set identity_data = identity_data || jsonb_build_object('email', em), updated_at = now()
        where user_id = uid and provider = 'email';
    end if;
    update public.teachers set email = em where id = p_id;
    update public.class_teachers set teacher_email = em where teacher_email = old_em;
    update public.class_teachers set created_by = em where lower(created_by) = old_em;
    update public.notifications set recipient = em where lower(recipient) = old_em;
    update public.notifications set created_by = em where lower(created_by) = old_em;
    update public.classes set owner_email = em where lower(owner_email) = old_em;
    update public.attendance_days set marked_by = em where lower(marked_by) = old_em;
    update public.exam_marks set updated_by = em where lower(updated_by) = old_em;
    update public.exams set updated_by = em where lower(updated_by) = old_em;
    update public.monthly_totals set updated_by = em where lower(updated_by) = old_em;
    update public.attendance_months set updated_by = em where lower(updated_by) = old_em;
    update public.app_settings set updated_by = em where lower(updated_by) = old_em;
    update public.teachers set added_by = em where lower(added_by) = old_em;
    update public.admins set email = em where email = old_em;
    update public.admins set added_by = em where lower(added_by) = old_em;
  end if;

  if uid is null then
    -- The teacher had an email but no login: create it now.
    if pw = '' then raise exception 'This teacher has no login yet. Enter a password to create one.'; end if;
    perform public.create_login(em, nm, pw);
    return 'created';
  end if;

  if pw <> '' then
    update auth.users set encrypted_password = extensions.crypt(pw, extensions.gen_salt('bf')), updated_at = now() where id = uid;
  end if;
  return 'updated';
end $$;
revoke all on function public.change_teacher_login(uuid, text, text) from public, anon;
grant execute on function public.change_teacher_login(uuid, text, text) to authenticated;
commit;
notify pgrst, 'reload schema';
