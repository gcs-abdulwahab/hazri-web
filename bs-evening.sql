-- Hazri Register: Evening sections for BBA and BSCS (1st, 3rd, 5th, 7th Semester).
-- Each Morning section of BBA / BSCS gets an Evening twin, e.g. "1st Semester · BSCS · Section G1 (Evening)",
-- with the same course registers. "(Evening)" makes the app show it only in the Evening shift; it gets its own
-- teachers like any other section. The DUMMY evening students move from the Morning section to its Evening twin.
-- Other BS programmes have no evening shift: their DUMMY evening students are removed (step 3).
-- Needs bs-semesters.sql, bs-first-semester.sql and bs-other-semesters.sql first. Safe to re-run.

begin;

-- 1. Evening twins of every BBA / BSCS course register --------------------------------------------------
insert into public.classes (id, owner, name, subject, threshold, leave_as_present, next_idx, owner_email, created_at)
select gen_random_uuid(), m.owner, m.name || ' (Evening)', m.subject, m.threshold, m.leave_as_present, 0, m.owner_email,
       now() + (row_number() over (order by m.created_at) * interval '1 millisecond')
from public.classes m
where m.archived_at is null
  and split_part(m.name, ' · ', 1) in ('1st Semester', '3rd Semester', '5th Semester', '7th Semester')
  and split_part(m.name, ' · ', 2) in ('BBA', 'BSCS')
  and m.name not like '%(Evening)'
  and not exists (select 1 from public.classes e where e.name = m.name || ' (Evening)' and e.subject = m.subject and e.archived_at is null);

-- 2. Move the DUMMY evening students of BBA / BSCS to the Evening twin of the same course -------------------
update public.students st set class_id = e.id
from public.classes m, public.classes e
where st.class_id = m.id and st.shift = 'Evening'
  and st.roll ~ '^S[1357]-[A-Z]+-[12][0-9]{2}$'
  and split_part(m.name, ' · ', 2) in ('BBA', 'BSCS') and m.name not like '%(Evening)' and m.archived_at is null
  and e.name = m.name || ' (Evening)' and e.subject = m.subject and e.archived_at is null;

-- New students are added after the existing ones.
update public.classes c
   set next_idx = greatest(c.next_idx, (select coalesce(max(st.idx), -1) + 1 from public.students st where st.class_id = c.id))
 where c.archived_at is null and split_part(c.name, ' · ', 1) like '%Semester';

commit;

-- 3. Other BS programmes have no evening shift: remove their DUMMY evening students.
delete from public.students st using public.classes c
 where st.class_id = c.id and st.shift = 'Evening'
   and split_part(c.name, ' · ', 1) like '%Semester'
   and split_part(c.name, ' · ', 2) not in ('BBA', 'BSCS')
   and st.roll ~ '^S[1357]-[A-Z]+-[12][0-9]{2}$';

-- Check: BS sections with Morning / Evening students.
select c.name as section, count(distinct c.id) as registers,
       max((select count(*) from public.students s where s.class_id = c.id and s.shift = 'Morning')) as morning,
       max((select count(*) from public.students s where s.class_id = c.id and s.shift = 'Evening')) as evening
from public.classes c
where c.archived_at is null and split_part(c.name, ' · ', 2) in ('BBA', 'BSCS')
group by c.name order by min(c.created_at);
