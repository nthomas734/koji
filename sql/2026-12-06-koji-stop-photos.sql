-- 2026-12-06 · Photos on stops, for finished trips (family and planner versions).
-- A new table, so additive: nothing existing changes. Narrowed from the
-- unmerged draft on PR 103 (scripts/koji-photos-schema-draft.sql).
--
-- Files live in the public bucket koji-photos under trips/<slug>/900/ and
-- trips/<slug>/2000/ (<frame>.jpg, long edge 900 / 2000px, progressive sRGB,
-- no EXIF). Anyone holding a direct file link can open it. Nothing here is
-- shown until a trip has finished_view on and is over.
--
-- RLS on and no policies, like koji_bookings: the anon key reads nothing.
-- The trip page reads rows on the server (supabaseAdmin, getStopPhotos) and
-- ships only the public fields of the photos placed on stops it shows.
--
--   stop_id       the stop it was clearly taken at; null = not placed (not shown)
--   frame_id      the camera's frame (DSC07587), unique in a trip
--   title         the export's title, used as the alt text
--   storage_path  trips/<slug>/2000/<frame>.jpg; the 900px copy swaps 2000 for 900
--   width/height  of the 2000px copy, so frames reserve their space
--   taken_at      the instant (UTC); taken_local the wall clock where it was taken
--   focus         CSS object-position ("50% 40%") for a crop; null = centre
--   sort_order    on its stop; the family version shows the first three
--   on_planner    scenery only (no people in frame): may show on the planner version
create table if not exists public.koji_photos (
  id            bigint generated always as identity primary key,
  trip_id       bigint not null references public.koji_trips(id) on delete cascade,
  stop_id       bigint references public.koji_stops(id) on delete set null,
  frame_id      text   not null,
  title         text   check (title is null or char_length(title) <= 200),
  storage_path  text   not null,
  width         integer not null check (width > 0),
  height        integer not null check (height > 0),
  taken_at      timestamptz,
  taken_local   timestamp,
  focus         text,
  sort_order    integer not null default 0,
  on_planner    boolean not null default false,
  created_at    timestamptz not null default now(),
  unique (trip_id, frame_id)
);
create index if not exists koji_photos_stop_idx on public.koji_photos (stop_id, sort_order);
alter table public.koji_photos enable row level security;
-- Deliberately no policies. See the header.

-- Read back:
-- select count(*), count(stop_id), count(*) filter (where on_planner) from koji_photos where trip_id = 6;
