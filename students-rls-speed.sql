-- Faster read rules for students (same access as before).
-- Before: is_assigned(class_id), is_manager() and is_admin() ran once for every one of ~15k rows (~1.3 s per request).
-- Now: the no-argument checks run once per query, and a teacher's classes are looked up once (~45 ms).
create or replace function public.my_class_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select class_id from public.class_teachers
  where public.is_college_user() and teacher_email = lower(auth.jwt() ->> 'email')
    and (to_day is null or to_day >= (now() at time zone 'Asia/Karachi')::date)
$$;
revoke execute on function public.my_class_ids() from public, anon;
grant execute on function public.my_class_ids() to authenticated;

alter policy students_teacher_read on public.students using (class_id in (select public.my_class_ids()));
alter policy students_manager_all on public.students using ((select public.is_manager())) with check ((select public.is_manager()));
alter policy students_admin_read on public.students using ((select public.is_admin()));
alter policy students_owner_all on public.students
  using ((select public.is_college_user()) and exists (select 1 from public.classes c where c.id = students.class_id and c.owner = (select auth.uid())))
  with check ((select public.is_college_user()) and exists (select 1 from public.classes c where c.id = students.class_id and c.owner = (select auth.uid())));
