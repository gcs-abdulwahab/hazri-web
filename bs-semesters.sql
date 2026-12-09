-- Hazri Register: BS programmes (semesters) next to First Year and Second Year.
--
-- 1. Programs (class names) and exams get a level: 'inter' (First / Second Year) or 'bs' (semesters).
--    Every existing program and exam stays Intermediate. The registrar picks the level when adding an exam,
--    so a BS Midterm only reaches the semester registers, and an Intermediate exam only First / Second Year.
-- 2. BS class names: BS Sociology, BS Psychology, BBA, BSCS (more can be added in the app under Class names, For: BS).
-- 3. Sections for 1st, 3rd, 5th and 7th Semester: BBA and BSCS have Section G1 and G2, the others Section G1.
--    Courses are not known yet, so each section starts with one register, "Course list pending".
--    When the courses arrive: Classes > Edit the class > add each course (every section gets a register with
--    its students copied in), then remove "Course list pending".
-- 4. DUMMY students: 16 in every new BS section (10 Morning, 6 Evening), rolls like S1-CS-101.
--    Only sections that have no students yet get them. To remove them, run the block at the end.
--
-- Run once in Supabase > SQL Editor. Safe to re-run.

begin;

-- 1. Levels ---------------------------------------------------------------------------------------
alter table public.programs add column if not exists level text not null default 'inter';
alter table public.exams    add column if not exists level text not null default 'inter';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'programs_level_check') then
    alter table public.programs add constraint programs_level_check check (level in ('inter', 'bs'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'exams_level_check') then
    alter table public.exams add constraint exams_level_check check (level in ('inter', 'bs'));
  end if;
end $$;

-- 2. BS class names --------------------------------------------------------------------------------
insert into public.programs (name, subjects, core, sort_no, level)
select v.name, '{}'::text[], false, v.sort_no, 'bs'
from (values ('BS Sociology', 101), ('BS Psychology', 102), ('BBA', 103), ('BSCS', 104)) as v(name, sort_no)
where not exists (select 1 from public.programs p where lower(p.name) = lower(v.name));
update public.programs set level = 'bs', core = false
 where lower(name) in ('bs sociology', 'bs psychology', 'bba', 'bscs');

-- 3. Sections: one register each until the courses are added ---------------------------------------
insert into public.classes (id, owner, name, subject, threshold, leave_as_present, next_idx, owner_email, created_at)
select gen_random_uuid(), (select id from auth.users where email = 'abdul.wahab@gcslahore.edu.pk'), x.name, 'Course list pending', 75, false, 0, 'abdul.wahab@gcslahore.edu.pk',
       now() + (x.ord * interval '1 millisecond')   -- keeps semester, programme and section order
from (
  select sem.y || ' · ' || prog.p || ' · Section ' || g as name,
         row_number() over (order by sem.n, prog.o, g) as ord
  from (values ('1st Semester', 1), ('3rd Semester', 3), ('5th Semester', 5), ('7th Semester', 7)) as sem(y, n),
       (values ('BS Sociology', 1, array['G1']), ('BS Psychology', 2, array['G1']),
               ('BBA', 3, array['G1', 'G2']), ('BSCS', 4, array['G1', 'G2'])) as prog(p, o, secs),
       unnest(prog.secs) as g
) x
where not exists (select 1 from public.classes c where c.name = x.name and c.archived_at is null);

-- 4. DUMMY students ------------------------------------------------------------------------------
with regs as (
  select c.id, split_part(c.name, ' · ', 1) as y, split_part(c.name, ' · ', 2) as p, split_part(c.name, ' · ', 3) as s
  from public.classes c
  where c.archived_at is null
    and c.subject = 'Course list pending'
    and split_part(c.name, ' · ', 1) in ('1st Semester', '3rd Semester', '5th Semester', '7th Semester')
    and not exists (select 1 from public.students st where st.class_id = c.id)
), gen as (
  select r.id as class_id, i,
         -- S<semester>-<programme>-<group><nn>, e.g. S1-CS-101 = 1st Semester, BSCS, G1, student 1
         'S' || left(r.y, 1) || '-' ||
           case r.p when 'BS Sociology' then 'SOC' when 'BS Psychology' then 'PSY' when 'BBA' then 'BBA' else 'CS' end ||
           '-' || right(r.s, 1) || lpad(i::text, 2, '0') as roll,
         abs(hashtext(r.id::text || i::text)::bigint) as h
  from regs r cross join generate_series(1, 16) as i
), names as (
  select array['Ali','Ayesha','Hamza','Fatima','Usman','Zainab','Bilal','Maryam','Ahmed','Hira','Hassan','Iqra','Saad','Mahnoor',
               'Fahad','Sana','Umar','Areeba','Talha','Noor','Zain','Laiba','Abdullah','Amna','Haris','Rabia','Huzaifa','Kinza'] as first,
         array['Khan','Ahmed','Malik','Butt','Sheikh','Chaudhry','Qureshi','Raza','Iqbal','Javed','Siddiqui','Mirza','Hussain','Anwar'] as last,
         array['Muhammad Akram','Tariq','Nadeem','Khalid','Shahid','Asif','Imran','Rashid','Zafar','Naveed','Arshad','Saleem'] as father
)
insert into public.students (id, class_id, idx, roll, name, prior_present, prior_held, shift, father_name)
select gen_random_uuid(), g.class_id, g.i - 1, g.roll,
       n.first[1 + g.h % array_length(n.first, 1)] || ' ' || n.last[1 + (g.h / 7) % array_length(n.last, 1)],
       0, 0,
       case when g.i <= 10 then 'Morning' else 'Evening' end,
       n.father[1 + (g.h / 11) % array_length(n.father, 1)] || ' ' || n.last[1 + (g.h / 7) % array_length(n.last, 1)]
from gen g cross join names n;

-- New students are added after the dummy ones.
update public.classes c
   set next_idx = greatest(c.next_idx, (select coalesce(max(st.idx), -1) + 1 from public.students st where st.class_id = c.id))
 where c.archived_at is null
   and split_part(c.name, ' · ', 1) in ('1st Semester', '3rd Semester', '5th Semester', '7th Semester');

commit;

-- Check: BS sections with their students by shift.
select c.name as section,
       count(st.*) filter (where st.shift = 'Morning') as morning,
       count(st.*) filter (where st.shift = 'Evening') as evening
from public.classes c left join public.students st on st.class_id = c.id
where c.archived_at is null and split_part(c.name, ' · ', 1) like '%Semester'
group by c.name, c.created_at order by c.created_at;

-- To remove the DUMMY students later (real BS students keep their own roll numbers), run:
-- delete from public.students st using public.classes c
--  where st.class_id = c.id and split_part(c.name, ' · ', 1) like '%Semester'
--    and st.roll ~ '^S[1357]-(SOC|PSY|BBA|CS)-[12][0-9]{2}$';
