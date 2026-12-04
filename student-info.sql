-- Hazri Register: student details (name, father name, father phone) editable by any college user.
-- A student appears once in every subject register of their section (same roll number). These
-- details are kept the same in all of them: saving updates every register of the section.
-- Any signed-in college user may read and edit them; the last editor and time are recorded.
-- Run once in Supabase > SQL Editor.

alter table public.students
  add column if not exists father_name text,
  add column if not exists father_phone text,
  add column if not exists info_updated_by text,
  add column if not exists info_updated_at timestamptz;

-- Details of the student with this roll number in the section that register p_class belongs to.
create or replace function public.student_info(p_class uuid, p_roll text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_sec text;
  v_out jsonb;
begin
  if not public.is_college_user() then return null; end if;
  select name into v_sec from public.classes where id = p_class;
  if v_sec is null then return null; end if;
  select jsonb_build_object('roll', s.roll, 'name', coalesce(s.name, ''), 'father_name', coalesce(s.father_name, ''),
           'father_phone', coalesce(s.father_phone, ''), 'updated_by', s.info_updated_by, 'updated_at', s.info_updated_at, 'section', v_sec)
    into v_out
    from public.students s join public.classes c on c.id = s.class_id
   where c.name = v_sec and (c.archived_at is null or c.id = p_class)
     and lower(btrim(s.roll)) = lower(btrim(p_roll))
   order by s.info_updated_at desc nulls last
   limit 1;
  return v_out;
end;
$$;

-- Saves the details on every register of the section. Returns how many register rows changed.
create or replace function public.update_student_info(p_class uuid, p_roll text, p_name text, p_father_name text, p_father_phone text)
returns integer
language plpgsql security definer set search_path to 'public' as $$
declare
  v_sec text;
  v_n integer;
  v_name text := btrim(coalesce(p_name, ''));
  v_father text := nullif(btrim(coalesce(p_father_name, '')), '');
  v_phone text := nullif(regexp_replace(btrim(coalesce(p_father_phone, '')), '\s+', ' ', 'g'), '');
begin
  if not public.is_college_user() then raise exception 'Only college users can edit student details' using errcode = '42501'; end if;
  if length(v_name) > 100 or length(coalesce(v_father, '')) > 100 then raise exception 'Name is too long (100 characters at most)' using errcode = '22001'; end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 -]{6,18}$' then raise exception 'Phone number should be digits only, for example 03001234567' using errcode = '22023'; end if;
  select name into v_sec from public.classes where id = p_class;
  if v_sec is null then raise exception 'Register not found' using errcode = 'P0002'; end if;
  update public.students s
     set name = v_name, father_name = v_father, father_phone = v_phone,
         info_updated_by = lower(auth.jwt() ->> 'email'), info_updated_at = now()
    from public.classes c
   where c.id = s.class_id and c.name = v_sec and (c.archived_at is null or c.id = p_class)
     and lower(btrim(s.roll)) = lower(btrim(p_roll));
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public.student_info(uuid, text) from public, anon;
revoke all on function public.update_student_info(uuid, text, text, text, text) from public, anon;
grant execute on function public.student_info(uuid, text) to authenticated;
grant execute on function public.update_student_info(uuid, text, text, text, text) to authenticated;
