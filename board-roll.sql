-- Board roll number for each student (optional). The app's roll number stays the college roll (CR#).
-- Safe to run more than once.
alter table public.students add column if not exists board_roll text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'students_board_roll_format') then
    alter table public.students add constraint students_board_roll_format
      check (board_roll is null or board_roll ~ '^[0-9]{3,12}$');
  end if;
end $$;

-- Student details dialog also returns the board roll.
create or replace function public.student_info(p_class uuid, p_roll text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare
  v_sec text;
  v_out jsonb;
begin
  if not public.is_college_user() then return null; end if;
  select name into v_sec from public.classes where id = p_class;
  if v_sec is null then return null; end if;
  select jsonb_build_object('roll', s.roll, 'name', coalesce(s.name, ''), 'father_name', coalesce(s.father_name, ''),
           'father_phone', coalesce(s.father_phone, ''), 'board_roll', coalesce(s.board_roll, ''),
           'updated_by', s.info_updated_by, 'updated_at', s.info_updated_at, 'section', v_sec)
    into v_out
    from public.students s join public.classes c on c.id = s.class_id
   where c.name = v_sec and (c.archived_at is null or c.id = p_class)
     and lower(btrim(s.roll)) = lower(btrim(p_roll))
   order by s.info_updated_at desc nulls last
   limit 1;
  return v_out;
end;
$function$;
