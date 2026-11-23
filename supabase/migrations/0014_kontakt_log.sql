-- 0014_kontakt_log.sql
-- Record of "contact the author" e-mails sent FROM the app by a principal who
-- wanted a deeper answer than the AI assistant gave. The message itself is
-- delivered to the author's inbox; this table is the app-side audit trail and
-- the source for the per-user daily send cap (anti-abuse / quota guard).
--
-- Service-role-only (RLS on, no policies) — same lockdown as ask_log/feedback.
-- May hold the principal's own reply-to address and free-text, so it is never
-- exposed to the browser API role and never sent to the AI.
create table if not exists public.kontakt_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.users(id) on delete set null,
  school_id  uuid references public.schools(id) on delete set null,
  username   text,                 -- snapshot for quick reading
  school     text,                 -- snapshot for quick reading
  reply_to   text,                 -- principal's address (optional), so author can reply
  predmet    text not null,        -- e-mail subject
  poruka     text not null,        -- e-mail body as sent
  provider_id text,                -- Resend message id, when returned
  created_at timestamptz not null default now()
);

create index if not exists kontakt_log_created_idx on public.kontakt_log (created_at desc);
create index if not exists kontakt_log_user_idx on public.kontakt_log (user_id, created_at desc);

alter table public.kontakt_log enable row level security;

-- Reload PostgREST schema cache so the new table is visible:
--   NOTIFY pgrst, 'reload schema';
