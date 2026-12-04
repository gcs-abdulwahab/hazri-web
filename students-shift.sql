-- Hazri Register: Morning / Evening shift for each student. Every student starts as Morning.
-- Applied 2026-12-03. Safe to re-run.
alter table public.students add column if not exists shift text not null default 'Morning' check (shift in ('Morning','Evening'));
