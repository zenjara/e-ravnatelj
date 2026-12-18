-- 0019_school_dates_neradni.sql
-- Mark a school-entered date as a NON-WORKING day (e.g. Dan grada / općine that
-- the city observes, or a school-wide non-working day), as opposed to a working
-- one (Dan škole celebration, "nenastavni radni dan" where staff still work).
--
-- Why: the "Evidencija o radnom vremenu" must auto-mark such days with "X" just
-- like weekends and public holidays. Only days flagged here propagate to the
-- evidence grid; everything else stays a normal working day.
--
-- Default false so existing dates keep their current (working) meaning.

alter table public.school_dates
  add column if not exists neradni boolean not null default false;

-- After applying, reload PostgREST's schema cache so the API sees the column:
-- NOTIFY pgrst, 'reload schema';
