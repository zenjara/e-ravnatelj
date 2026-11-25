-- 0015_onboarding.sql
-- First-login onboarding: remember when a principal has seen the animated
-- welcome, so it plays exactly once. Everything else on the "Počnite ovdje"
-- checklist is DERIVED from real data (school_dates / teachers / ask_log), so no
-- per-step flags are stored and the list is always accurate — a principal who
-- skips a step and comes back later sees the true state.
--
-- NULL = has not seen the welcome yet (new account). Set to now() after it plays.
alter table public.users
  add column if not exists onboarding_seen_at timestamptz;

-- Reload PostgREST schema cache so the new column is visible:
--   NOTIFY pgrst, 'reload schema';
