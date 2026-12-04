-- 0016_users_email.sql
-- Optional contact e-mail per principal (ravnatelj).
--
-- Why: when a principal sends a message from the app ("Sastavi e-mail"), the
-- reply-to should carry their address automatically, so the author (Vlade) knows
-- exactly where to answer — no need for the principal to type it each time.
--
-- Set it in the Supabase table editor (there is no admin UI for users yet, the
-- same as how principals are created today). Nullable on purpose: existing
-- principals may not have one, and everything degrades gracefully without it.
--
-- Prepared for a future "login by e-mail": the case-insensitive unique index
-- stops two principals sharing one address. NULLs are allowed and never clash.

alter table public.users add column if not exists email text;

create unique index if not exists users_email_unique
  on public.users (lower(email))
  where email is not null;

-- After applying, reload PostgREST's schema cache so the API sees the column:
-- NOTIFY pgrst, 'reload schema';
