-- Hazri Register: 1st Semester BS / AD programmes with their courses (one register per course per section).
-- Courses: University of the Punjab Board of Studies, https://pu.edu.pk/home/bos2_pro/ , Semester 1.
--   Where PU has a "Fall 2026 onwards" scheme it is used (BS CS, AD Computing, Sociology, Business Economics).
--   Theory + lab of one course = one register. 0-credit items (Math Deficiency-I, Tarjuma-e-Quran) are left out.
--   "Natural Science (General)" = the GEN (NS) slot the college fills with a natural-science course.
-- Needs bs-semesters.sql first. Replaces the 1st Semester "Course list pending" registers with the courses.
-- Run once in Supabase > SQL Editor. Safe to re-run.

begin;

-- Class names (programmes) -------------------------------------------------------------------------
insert into public.programs (name, subjects, core, sort_no, level)
select v.name, '{}'::text[], false, v.sort_no, 'bs'
from (values ('BS Biotechnology', 105), ('BS Environmental Science', 106), ('BS Botany', 107), ('BS Chemistry', 108),
             ('BS Business Economics', 109), ('BS Economics', 110), ('BS Education', 111), ('BS English', 112),
             ('AD Computer Science', 113), ('AD Digital Media & Communication', 114), ('BS Mass Communication', 115),
             ('BS Political Science', 116), ('BS Statistics', 117), ('BS Urdu', 118), ('BS Human Nutrition', 119)) as v(name, sort_no)
where not exists (select 1 from public.programs p where lower(p.name) = lower(v.name));

-- Old placeholders: 1st Semester "Course list pending" registers (no students yet) ----------------
update public.classes c set archived_at = now()
 where c.archived_at is null and split_part(c.name, ' · ', 1) = '1st Semester' and c.subject = 'Course list pending'
   and not exists (select 1 from public.students st where st.class_id = c.id);

-- Programme, sections, courses (in order) ---------------------------------------------------------
with prog(o, p, secs, courses) as (values
  (1, 'BS Biotechnology', array['G1'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Elements of Biotechnology','Cell Biology','Botany']),
  (2, 'BS Environmental Science', array['G1'], array['Introduction to Environmental Science','Quantitative Reasoning-I','Islamic Studies / Ethics','Applications of ICT','Principles of Biology','Physical Geography']),
  (3, 'BS Botany', array['G1'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Diversity of Plants','Cell Biology','General Zoology']),
  (4, 'BS Chemistry', array['G1'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Fundamental Concepts of Chemical Bonding','Physical Chemistry-I','Science Wonders Around Us']),
  (5, 'BS Business Economics', array['G1'], array['Functional English','Applications of ICT','Quantitative Reasoning-I','Principles of Microeconomics','Principles of Management']),
  (6, 'BS Economics', array['G1'], array['Functional English','Applications of ICT','Quantitative Reasoning-I','Principles of Microeconomics','Principles of Macroeconomics']),
  (7, 'BS Education', array['G1'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Education in Pakistan','Global Citizenship','Natural Science (General)']),
  (8, 'BS English', array['G1'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Introduction to Literary Studies','Literary Forms and Movements','Fundamentals of Human Nutrition']),
  (9, 'AD Computer Science', array['G1'], array['Programming Fundamentals','Discrete Structures','Applications of ICT','Functional English','Pakistan Studies','Introduction to Economics']),
  (4.5, 'BBA', array['G1','G2'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Fundamentals of Accounting','Fundamentals of Management','Ecology']),
  (10, 'BSCS', array['G1','G2'], array['Programming Fundamentals','Discrete Structures','Applications of ICT','Functional English','Pakistan Studies','Introduction to Economics']),
  (11, 'AD Digital Media & Communication', array['G1'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Introduction to Digital Media','Fundamentals of Communication & Contemporary Media','Natural Science (General)']),
  (12, 'BS Mass Communication', array['G1'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Introduction to Media and Mass Communication','Media History','Introduction to Environmental Science']),
  (13, 'BS Political Science', array['G1'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Political Science: History and Foundational Philosophies','Political Science: Elements and Contemporary Discourses','Fundamentals of Disaster Management']),
  (14, 'BS Sociology', array['G1'], array['Functional English','Applications of ICT','Quantitative Reasoning-I','Fundamentals of Sociology','Introduction to Anthropology','Fundamentals of Geography']),
  (15, 'BS Psychology', array['G1'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Introduction to Psychology','Applied Areas of Psychology','Practicals in Psychology','What is Science?']),
  (16, 'BS Statistics', array['G1'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Introduction to Statistics','Calculus','Everyday Science']),
  (17, 'BS Urdu', array['G1'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Urdu Language: Formation and Evolution','Poetic Genres: Introduction & Understanding','What is Science?']),
  (18, 'BS Human Nutrition', array['G1'], array['Functional English','Civics and Community Engagement','Islamic Studies / Ethics','Fundamentals of Human Nutrition','Human Anatomy and Histology','Natural Science (General)'])
), regs as (
  select '1st Semester · ' || p || ' · Section ' || g as name, c.course,
         row_number() over (order by o, g, c.n) as ord
  from prog, unnest(secs) as g, unnest(courses) with ordinality as c(course, n)
)
insert into public.classes (id, owner, name, subject, threshold, leave_as_present, next_idx, owner_email, created_at)
select gen_random_uuid(), (select id from auth.users where email = 'abdul.wahab@gcslahore.edu.pk'), r.name, r.course, 75, false, 0,
       'abdul.wahab@gcslahore.edu.pk', now() + (r.ord * interval '1 millisecond')
from regs r
where not exists (select 1 from public.classes c where c.name = r.name and c.subject = r.course and c.archived_at is null);

commit;

-- Check: 1st Semester sections and their courses.
select c.name as section, count(*) as courses, string_agg(c.subject, ' | ' order by c.created_at) as course_list
from public.classes c
where c.archived_at is null and split_part(c.name, ' · ', 1) = '1st Semester'
group by c.name order by min(c.created_at);
