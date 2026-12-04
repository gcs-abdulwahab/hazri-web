-- Hazri Register: student reports for every teacher.
-- Teachers normally read only their own registers. This function returns, for ONE student
-- (found by year + roll number), the data of that student's class (all sections, all subjects):
-- registers, students, exam marks and monthly attendance totals — read-only, for the
-- Exam report and Attendance report. Any signed-in college user may call it.
-- Run once in Supabase > SQL Editor.

create function public.student_report_data(p_year text, p_roll text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_name text;
  v_head text;
  v_ids uuid[];
begin
  if not public.is_college_user() then return null; end if;
  select c.name into v_name
    from public.students s join public.classes c on c.id = s.class_id
   where c.archived_at is null
     and split_part(c.name, ' · ', 1) = p_year
     and lower(btrim(s.roll)) = lower(btrim(p_roll))
   order by c.name limit 1;
  if v_name is null then return jsonb_build_object('found', false); end if;
  v_head := regexp_replace(v_name, ' · Section [^·]*$', '');
  select array_agg(id) into v_ids from public.classes
   where archived_at is null and (name = v_head or name like v_head || ' · Section %');
  return jsonb_build_object(
    'found', true,
    'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'subject', subject, 'threshold', threshold, 'created_at', created_at)), '[]') from public.classes where id = any(v_ids)),
    'students', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'class_id', class_id, 'idx', idx, 'roll', roll, 'name', name, 'shift', shift)), '[]') from public.students where class_id = any(v_ids)),
    'exam_marks', (select coalesce(jsonb_agg(jsonb_build_object('class_id', class_id, 'exam_id', exam_id, 'total', total, 'marks', marks, 'updated_by', updated_by, 'updated_at', updated_at)), '[]') from public.exam_marks where class_id = any(v_ids)),
    'monthly_totals', (select coalesce(jsonb_agg(jsonb_build_object('class_id', class_id, 'month', month, 'delivered', delivered, 'attended', attended)), '[]') from public.monthly_totals where class_id = any(v_ids))
  );
end;
$$;
grant execute on function public.student_report_data(text, text) to authenticated;
