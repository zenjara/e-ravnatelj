-- 0018_schools_evidencija_meta.sql
-- Extra school identity fields needed on the official "Evidencija o radnom
-- vremenu" header and footer, which the base schools registry (0005) doesn't
-- carry: Matični broj, OIB (of the school, a public institution — not a person),
-- and the name of the secretary/controller who signs off the evidence.
--
-- Why here (not per-document): these are stable, school-level values entered
-- once in Postavke, then reused on every monthly evidence. Nullable on purpose —
-- the document renders with blanks when they aren't filled in yet.
--
-- Set them via Postavke → Škola (server-side, session-scoped to the principal's
-- own school_id), or in the Supabase table editor. No personal data of staff.

alter table public.schools add column if not exists maticni_broj text;
alter table public.schools add column if not exists oib text;
alter table public.schools add column if not exists tajnik text;

-- After applying, reload PostgREST's schema cache so the API sees the columns:
-- NOTIFY pgrst, 'reload schema';
