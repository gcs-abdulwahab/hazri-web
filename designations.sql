-- Hazri Register: one standard set of teacher designations.
-- Professor, Associate Professor, Assistant Professor, Lecturer, CTI.
-- Old free-text values (Asstt.Prof, Asso. Prof./HOD, Professor/HOD …) are mapped to the nearest one.
-- The original text is kept in designation_old. Applied 2026-12-03. Safe to re-run.

alter table public.teachers add column if not exists designation_old text;
with m as (
  select id, designation,
    case
      when k like 'cti%' then 'CTI'
      when k like 'lect%' then 'Lecturer'
      when k ~ '^ass(t|istant)' then 'Assistant Professor'
      when k like 'asso%' then 'Associate Professor'
      when k like 'prof%' then 'Professor'
    end as std
  from (select id, designation, lower(regexp_replace(coalesce(designation,''), '[^A-Za-z]', '', 'g')) as k from public.teachers) x
)
update public.teachers t
   set designation_old = coalesce(t.designation_old, t.designation),
       designation = m.std
  from m
 where m.id = t.id and m.std is not null and t.designation is distinct from m.std;

-- To undo: update public.teachers set designation = designation_old where designation_old is not null;
