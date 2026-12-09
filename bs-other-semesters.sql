-- Hazri Register: courses for 3rd, 5th and 7th Semester, and DUMMY students in every BS section.
-- Courses: University of the Punjab Board of Studies, https://pu.edu.pk/home/bos2_pro/ .
--   These students joined before Fall 2026, so the older schemes are used; BSCS 5th Semester follows PU's
--   "5th to 8th Semester from Fall 2026 onwards" scheme. Theory + lab = one register.
--   Tarjuma-e-Quran is left out (0 credit in most schemes). PU does not name the 7th Semester majors of
--   BBA and BSCS, so those are "Major Elective I-IV": rename them in the app to the courses actually taught.
-- Needs bs-semesters.sql first. Run in Supabase > SQL Editor. Safe to re-run.
-- Placeholders are archived (not deleted), so the Supabase connector runs it without a confirmation.

begin;

-- 1. Courses ------------------------------------------------------------------------------------------
with prog(sem, o, p, secs, courses) as (values
  ('3rd Semester', 1, 'BS Sociology', array['G1'], array['Applications of ICT','Expository Writing','Social Psychology','Classical Sociological Theory','Pakistani Society & Culture','Sociology of Education','Pakistan Studies','Fehm-e-Quran-I / World Religions']),
  ('3rd Semester', 2, 'BS Psychology', array['G1'], array['Applications of ICT','Expository Writing','Cross Cultural Psychology','Environmental Psychology','Schools & Perspectives in Psychology','Pakistan Studies','Fehm-e-Quran-I / World Religions']),
  ('3rd Semester', 3, 'BBA', array['G1','G2'], array['Applications of ICT','Expository Writing','Pakistan Studies','Principles of Marketing','Fundamentals of Financial Management','Principles of Auditing','Fehm-e-Quran-I / World Religions']),
  ('3rd Semester', 4, 'BSCS', array['G1','G2'], array['Object Oriented Programming','Database Systems','Computer Organization & Assembly Language','Calculus & Analytical Geometry','Introduction to Management','Pakistan Studies','Fehm-e-Quran-I / World Religions']),
  ('5th Semester', 1, 'BS Sociology', array['G1'], array['Sociology of Globalization','Quantitative Research','Social Statistics-I','Gender Studies','Social Work']),
  ('5th Semester', 2, 'BS Psychology', array['G1'], array['Research Methods-I','Psychological Assessment','Statistics in Psychology','Fields of Practice in Social Work','Introduction to Public Relations']),
  ('5th Semester', 3, 'BBA', array['G1','G2'], array['Corporate Governance and Business Ethics','Business Research & Report Writing','Performance Management','Microeconomics','Financial Institutions and Markets','Specialization-I']),
  ('5th Semester', 4, 'BSCS', array['G1','G2'], array['Design & Analysis of Algorithms','Theory of Automata','Digital Logic Design','Linear Algebra','Digital Marketing & E-Commerce','Project Management']),
  ('7th Semester', 1, 'BS Sociology', array['G1'], array['Management of Resettlement & Rehabilitation','Migration and Society','Sociology of Health & Illness','Sociology of Law and Human Rights','Fieldwork / Internship','Capstone Project']),
  ('7th Semester', 2, 'BS Psychology', array['G1'], array['Field Work / Internship-I','Areas of Specialization-I','Experimental Psychology','Biological Basis of Behavior','Developmental Psychology','Capstone Project']),
  ('7th Semester', 3, 'BBA', array['G1','G2'], array['Major Elective I','Major Elective II','Major Elective III','Major Elective IV','Fieldwork / Internship']),
  ('7th Semester', 4, 'BSCS', array['G1','G2'], array['Major Elective I','Major Elective II','Major Elective III','Major Elective IV','Fieldwork / Internship'])
), regs as (
  select sem || ' · ' || p || ' · Section ' || g as name, c.course,
         row_number() over (order by left(sem, 1), o, g, c.n) as ord
  from prog, unnest(secs) as g, unnest(courses) with ordinality as c(course, n)
)
insert into public.classes (id, owner, name, subject, threshold, leave_as_present, next_idx, owner_email, created_at)
select gen_random_uuid(), (select id from auth.users where email = 'abdul.wahab@gcslahore.edu.pk'), r.name, r.course, 75, false, 0,
       'abdul.wahab@gcslahore.edu.pk', now() + (r.ord * interval '1 millisecond')
from regs r
where not exists (select 1 from public.classes c where c.name = r.name and c.subject = r.course and c.archived_at is null);

-- 2. Old placeholders: archive "Course list pending" registers that have no students -------------------
update public.classes c set archived_at = now()
 where c.archived_at is null and c.subject = 'Course list pending'
   and split_part(c.name, ' · ', 1) in ('3rd Semester', '5th Semester', '7th Semester')
   and not exists (select 1 from public.students st where st.class_id = c.id);

-- 3. DUMMY students: 16 per BS section (10 Morning, 6 Evening), the same list in every course register.
--    Only sections where no register has students yet. Rolls like S1-CS-101 (1st Sem, BSCS, G1, no. 01).
with secs as (
  select distinct c.name,
         split_part(c.name, ' · ', 1) as y, split_part(c.name, ' · ', 2) as p, split_part(c.name, ' · ', 3) as s
  from public.classes c
  where c.archived_at is null and split_part(c.name, ' · ', 1) like '%Semester'
    and not exists (select 1 from public.classes c2 join public.students st on st.class_id = c2.id
                    where c2.name = c.name and c2.archived_at is null)
), gen as (
  select x.name, i,
         'S' || left(x.y, 1) || '-' ||
           case x.p when 'BS Sociology' then 'SOC' when 'BS Psychology' then 'PSY' when 'BBA' then 'BBA' when 'BSCS' then 'CS'
                    when 'BS Biotechnology' then 'BT' when 'BS Environmental Science' then 'ENV' when 'BS Botany' then 'BOT'
                    when 'BS Chemistry' then 'CHEM' when 'BS Business Economics' then 'BEC' when 'BS Economics' then 'ECO'
                    when 'BS Education' then 'EDU' when 'BS English' then 'ENG' when 'AD Computer Science' then 'ADCS'
                    when 'AD Digital Media & Communication' then 'ADDM' when 'BS Mass Communication' then 'MC'
                    when 'BS Political Science' then 'PS' when 'BS Statistics' then 'STAT' when 'BS Urdu' then 'URDU'
                    when 'BS Human Nutrition' then 'HN' else 'BS' end ||
           '-' || right(x.s, 1) || lpad(i::text, 2, '0') as roll,
         abs(hashtext(x.name || i::text)::bigint) as h
  from secs x cross join generate_series(1, 16) as i
), names as (
  select array['Ali','Ayesha','Hamza','Fatima','Usman','Zainab','Bilal','Maryam','Ahmed','Hira','Hassan','Iqra','Saad','Mahnoor',
               'Fahad','Sana','Umar','Areeba','Talha','Noor','Zain','Laiba','Abdullah','Amna','Haris','Rabia','Huzaifa','Kinza'] as first,
         array['Khan','Ahmed','Malik','Butt','Sheikh','Chaudhry','Qureshi','Raza','Iqbal','Javed','Siddiqui','Mirza','Hussain','Anwar'] as last,
         array['Muhammad Akram','Tariq','Nadeem','Khalid','Shahid','Asif','Imran','Rashid','Zafar','Naveed','Arshad','Saleem'] as father
)
insert into public.students (id, class_id, idx, roll, name, prior_present, prior_held, shift, father_name)
select gen_random_uuid(), c.id, g.i - 1, g.roll,
       n.first[1 + g.h % array_length(n.first, 1)] || ' ' || n.last[1 + (g.h / 7) % array_length(n.last, 1)],
       0, 0,
       case when g.i <= 10 then 'Morning' else 'Evening' end,
       n.father[1 + (g.h / 11) % array_length(n.father, 1)] || ' ' || n.last[1 + (g.h / 7) % array_length(n.last, 1)]
from gen g
join public.classes c on c.name = g.name and c.archived_at is null
cross join names n;

-- New students are added after the dummy ones.
update public.classes c
   set next_idx = greatest(c.next_idx, (select coalesce(max(st.idx), -1) + 1 from public.students st where st.class_id = c.id))
 where c.archived_at is null and split_part(c.name, ' · ', 1) like '%Semester';

commit;

-- Check: every BS section, its registers and students.
select split_part(c.name, ' · ', 1) as semester, split_part(c.name, ' · ', 2) || ' ' || split_part(c.name, ' · ', 3) as section,
       count(distinct c.id) as registers, max((select count(*) from public.students st where st.class_id = c.id)) as students
from public.classes c
where c.archived_at is null and split_part(c.name, ' · ', 1) like '%Semester'
group by 1, 2 order by 1, min(c.created_at);

-- To remove the DUMMY students later (real BS students keep their own roll numbers), run:
-- delete from public.students st using public.classes c
--  where st.class_id = c.id and split_part(c.name, ' · ', 1) like '%Semester'
--    and st.roll ~ '^S[1357]-[A-Z]+-[12][0-9]{2}$';
