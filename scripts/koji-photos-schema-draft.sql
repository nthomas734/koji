-- DRAFT, NOT APPLIED. koji_photos: Nathan's exported picks, filed against a trip.
-- Written alongside scripts/develop-photos.py, whose manifest.json rows map
-- onto this table one to one. Review before it goes anywhere near Supabase;
-- when it does, it moves to sql/<date>-koji-photos.sql and SCHEMA-SYNC.sql.
--
-- Privacy. A photo row can point at koma shots, which are private
-- (sql/2026-11-11-koma-private.sql), and carries a context note that may be
-- private too. So this table follows koji_verdicts and koji_bookings: RLS ON
-- and NO policies. The anon key reads nothing. A public trip page gets its
-- photos from server code (supabaseAdmin) that selects only rows with
-- is_public and only the public columns (storage_path, sizes, caption,
-- sort_order, day_id, stop_id, taken_local, is_cover). koma_shot_ids,
-- context_note and the lens data never go into a prerendered payload.
--
-- Files. Web copies (long edge 2000px, q82, EXIF stripped) would live in the
-- public bucket koji-photos under trips/<slug>/<frame id>.jpg, next to
-- stays/full/. Thumbs (600px) under trips/<slug>/thumbs/. A file in a public
-- bucket is readable by anyone with the URL whatever is_public says, so a
-- private photo should not be uploaded until it is made public, or the
-- trips/ prefix should move to a private bucket with signed URLs.

create table if not exists koji_photos (
  id             bigint generated always as identity primary key,
  trip_id        bigint not null references koji_trips(id) on delete cascade,
  day_id         bigint references koji_days(id)  on delete set null,
  stop_id        bigint references koji_stops(id) on delete set null,
  -- Planned koma frames this photo answers. An array because one picture can
  -- satisfy two planned frames, and a match is only ever set by hand after
  -- the review page proposes it. No foreign key on array elements; a deleted
  -- shot leaves a dangling id that the reader must ignore.
  koma_shot_ids  bigint[] not null default '{}',

  -- The camera's own frame id (DSC08245), unique within a trip so a re-run of
  -- the filing script updates rather than duplicates.
  frame_id       text   not null,
  source_name    text,                 -- export file name, for finding the original
  storage_path   text   not null,      -- koji-photos/trips/<slug>/<frame_id>.jpg
  thumb_path     text,
  width          integer check (width  is null or width  > 0),   -- web copy, after rotation
  height         integer check (height is null or height > 0),

  -- Wall-clock time where the photo was taken, plus the zone, so 4:52pm in
  -- London stays 4:52pm. taken_at is the same instant in UTC for sorting
  -- across zones. Both come from DateTimeOriginal minus OffsetTimeOriginal.
  taken_local    timestamp,
  taken_tz       text,                 -- IANA, e.g. Europe/London
  taken_at       timestamptz,

  -- Album order, set by hand. The script seeds it in steps of 10 by taken
  -- time so a photo can be slotted between two without renumbering.
  sort_order     integer not null default 0,

  caption        text check (caption is null or char_length(caption) <= 280),
  context_note   text check (context_note is null or char_length(context_note) <= 1000),

  -- Lens data, as shot
  camera         text,
  lens           text,
  focal_mm       numeric(6,1),
  aperture       numeric(4,1),
  shutter        text,                 -- "1/250", "2s"
  iso            integer,

  is_public      boolean not null default false,
  is_cover       boolean not null default false,

  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  unique (trip_id, frame_id)
);

create index if not exists koji_photos_trip_order_idx on koji_photos (trip_id, sort_order);
create index if not exists koji_photos_day_idx  on koji_photos (day_id);
create index if not exists koji_photos_stop_idx on koji_photos (stop_id);

-- At most one cover per trip.
create unique index if not exists koji_photos_one_cover_idx
  on koji_photos (trip_id) where is_cover;

alter table koji_photos enable row level security;
-- Deliberately no policies. See the header.

-- keeps updated_at current on every edit
create or replace function koji_photos_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists koji_photos_touch on koji_photos;
create trigger koji_photos_touch before update on koji_photos
  for each row execute function koji_photos_touch();
