-- Add a subject to every section of a class: one new register per section that does not have it yet,
-- with the section's students copied in (same idx, roll, name, father, board roll, shift; no attendance).
-- p_head is "<Year> · <Program>". Manager only. Returns how many registers were made.
create or replace function public.add_subject_to_class(p_head text, p_subject text)
returns integer language plpgsql set search_path = public as $$
declare
  v_head text := trim(p_head);
  v_sub text := trim(p_subject);
  r record;
  v_new uuid;
  v_n integer := 0;
begin
  if not public.is_manager() then raise exception 'Only managers can change subjects.'; end if;
  if v_head is null or v_head = '' or v_sub is null or v_sub = '' then raise exception 'Class and subject are required.'; end if;
  for r in
    select c.name, (array_agg(c.id order by c.created_at))[1] src
    from public.classes c
    where c.archived_at is null and lower(left(c.name, length(v_head) + 11)) = lower(v_head) || ' · section '
    group by c.name
    having not bool_or(lower(trim(c.subject)) = lower(v_sub))
  loop
    v_new := gen_random_uuid();
    insert into public.classes (id, name, subject, threshold, leave_as_present, next_idx, created_at, owner, owner_email, archived_at)
    select v_new, s.name, v_sub, s.threshold, s.leave_as_present, s.next_idx, now(), auth.uid(), lower(auth.jwt() ->> 'email'), null
    from public.classes s where s.id = r.src;
    insert into public.students (id, class_id, idx, roll, name, prior_present, prior_held, shift, father_name, father_phone, board_roll)
    select gen_random_uuid(), v_new, st.idx, st.roll, st.name, 0, 0, st.shift, st.father_name, st.father_phone, st.board_roll
    from public.students st where st.class_id = r.src;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke execute on function public.add_subject_to_class(text, text) from public, anon;
grant execute on function public.add_subject_to_class(text, text) to authenticated;
