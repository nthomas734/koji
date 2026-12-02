-- 2026-12-02 · A stay for one traveller, on a trip that splits.
-- Applied live by hand on 2026-12-02 (before the code that reads it). Additive,
-- nullable, idempotent: every existing row stays null and renders as before.
--
--   who  text     the one traveller who sleeps here ("Ana"), as on koji_stops.who
--                 (sql/2026-11-12-stop-who.sql). Null = everyone.
--   lat  numeric  where the stay is. Only read for a traveller's own stay: on
--   lng  numeric  their part page, the days they spend there take its weather.
--
-- How a page picks its stays: staysFor / wholeTripStays in src/lib/parts.ts.
alter table public.koji_stays
  add column if not exists who text,
  add column if not exists lat numeric,
  add column if not exists lng numeric;
