-- 0017_obavijesti.sql
-- Automatic e-mail reminders before important dates (zakonski rokovi + školski
-- datumi), with per-principal opt-in and a dedup log.
--
-- Opt-in: both flags default FALSE — no one gets mail until they turn it on in
-- Postavke (and they need an e-mail on file, migration 0016). Two switches so a
-- principal can choose legal deadlines, their own school dates, or both.
alter table public.users
  add column if not exists notify_rokovi       boolean not null default false,
  add column if not exists notify_school_dates boolean not null default false;

-- One row per reminder actually sent. The UNIQUE key is the dedup guarantee:
-- a given (principal, event, concrete date, lead bucket) is reminded at most once,
-- so a daily cron that re-runs — or catches up after a missed day — never doubles.
--   izvor: 'rok' (global deadline) | 'skolski' (school_dates row)
--   kljuc: rok slug, or the school_dates id
--   datum: the concrete event date this reminder was about
--   lead_days: which window fired — 15 | 7 | 1
create table if not exists public.obavijesti_log (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  izvor       text not null,
  kljuc       text not null,
  datum       date not null,
  lead_days   integer not null,
  email       text,            -- recipient at send time (audit)
  provider_id text,            -- Resend message id
  created_at  timestamptz not null default now(),
  unique (user_id, izvor, kljuc, datum, lead_days)
);

create index if not exists obavijesti_log_user_idx
  on public.obavijesti_log (user_id, created_at desc);

-- Same lockdown as the rest: RLS on, no policies → only the service_role key
-- (server) can read/write. No browser access.
alter table public.obavijesti_log enable row level security;

-- After applying, reload PostgREST's schema cache:
-- NOTIFY pgrst, 'reload schema';
