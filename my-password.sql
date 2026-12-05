-- Any signed-in user (teacher, registrar, admin) changes their own password.
-- The current password is checked first.
create or replace function public.change_my_password(p_current text, p_new text) returns text
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare uid uuid := auth.uid(); hash text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select encrypted_password into hash from auth.users where id = uid;
  if hash is null or hash = '' or hash <> extensions.crypt(coalesce(p_current, ''), hash) then
    raise exception 'Your current password is not correct.';
  end if;
  if coalesce(length(p_new), 0) < 6 then raise exception 'The new password must be at least 6 characters.'; end if;
  if p_new = p_current then raise exception 'The new password is the same as the current one.'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_new, extensions.gen_salt('bf')), updated_at = now() where id = uid;
  return 'updated';
end $$;
revoke all on function public.change_my_password(text, text) from public, anon;
grant execute on function public.change_my_password(text, text) to authenticated;
notify pgrst, 'reload schema';
