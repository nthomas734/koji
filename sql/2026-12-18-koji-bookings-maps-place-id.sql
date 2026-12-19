-- 2026-12-18 · A booking's Maps link can open an exact pin.
-- Applied live on 2026-12-18; safe to re-run; adds no data.
alter table koji_bookings add column if not exists maps_place_id text;
comment on column koji_bookings.maps_place_id is
  'Google Maps place id: with it the Maps link opens that exact pin instead of a text search. Google Maps only.';
