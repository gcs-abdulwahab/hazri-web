-- Teacher phone number (optional). Safe to run more than once.
alter table public.teachers add column if not exists phone text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'teachers_phone_format') then
    alter table public.teachers add constraint teachers_phone_format
      check (phone is null or phone = '' or phone ~ '^\+?[0-9][0-9 -]{6,18}$');
  end if;
end $$;
