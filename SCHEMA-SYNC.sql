-- koji — SCHEMA-SYNC.sql
-- =====================================================
-- What this is: the complete koji_ schema as it exists in the live Kura
-- Supabase project (project lrbmtcyhqzuyczovajnj). Reverse-engineered from
-- the live database on 2026-07-18 by introspection only.
--
-- This repo had NO committed migration file — the schema had only ever been
-- applied by hand in the Supabase SQL Editor. This file is therefore the
-- first written record of it, and on its own is enough to recreate koji's
-- database from empty.
--
-- Additive only: it creates what is missing and never drops, renames, or
-- retypes anything. Fully idempotent — running it against the current live
-- database is a no-op, and it is safe to re-run.
--
-- Schema only. Trip/day/stop content is loaded separately via the
-- koji-export SQL flow.
--
-- Note on RLS: koji is a published-itinerary reader. The live policies grant
-- anon SELECT only (and only on published trips) — there are no anon write
-- policies. Writes go through the SQL Editor / service role. That is
-- reproduced faithfully below; do not add write policies to "fix" it.
-- =====================================================

-- ---------- 1. trigger function ----------

create or replace function public.koji_set_updated_at()
returns trigger
language plpgsql
as $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

-- ---------- 2. tables (parents first) ----------

create table if not exists koji_trips (
  id           bigserial primary key,
  slug         text unique not null,
  title        text not null,
  subtitle     text not null,
  eyebrow      text not null,
  meta         text not null,
  header_theme text not null default 'forest'
    check (header_theme in (
      'forest','navy','plum','earth','sand','ocean','rust','slate','oxblood',
      'fog','pewter','pacific','shrine','marigold','lagoon','cobalt','linen','stone','lacquer',
      'persimmon','honey'
    )),
  companion    text,
  date_start   date,
  date_end     date,
  cover_image  text,
  published    boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  location     text,
  lat          numeric,
  lng          numeric
);
-- Shareable slices of a trip: [{key, label, from, to, subtitle?}].
-- /trips/<slug>/<key> shows only those dates (src/lib/parts.ts).
alter table koji_trips add column if not exists parts jsonb not null default '[]'::jsonb;
-- Finished-trip views (sql/2026-12-06-koji-finished-views.sql). finished_view:
-- once over, /trips/<slug> opens on the family version. album_url: the album
-- button (null hides it). plan_title: names /trips/<slug>/plan and opens it to
-- everyone (null = owner only).
alter table koji_trips add column if not exists finished_view boolean;
alter table koji_trips add column if not exists album_url text;
alter table koji_trips add column if not exists plan_title text;

-- Photos on stops, finished trips only (sql/2026-12-06-koji-stop-photos.sql).
-- RLS on, no policies: read on the server only. on_planner = scenery, no people.
create table if not exists koji_photos (
  id bigint generated always as identity primary key,
  trip_id bigint not null references koji_trips(id) on delete cascade,
  stop_id bigint references koji_stops(id) on delete set null,
  frame_id text not null,
  title text check (title is null or char_length(title) <= 200),
  storage_path text not null,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  taken_at timestamptz,
  taken_local timestamp,
  focus text,
  sort_order integer not null default 0,
  on_planner boolean not null default false,
  created_at timestamptz not null default now(),
  unique (trip_id, frame_id)
);
create index if not exists koji_photos_stop_idx on koji_photos (stop_id, sort_order);
alter table koji_photos enable row level security;

create table if not exists koji_days (
  id             bigserial primary key,
  trip_id        bigint not null references koji_trips(id) on delete cascade,
  label          text not null,
  sort_order     integer not null default 0,
  created_at     timestamptz not null default now(),
  lat            numeric,
  lng            numeric,
  location_label text
);

create table if not exists koji_stops (
  id          bigserial primary key,
  day_id      bigint not null references koji_days(id) on delete cascade,
  time_label  text,
  tag         text not null default 'note',
  tag_color   text not null default 'gray'
    check (tag_color in ('green','navy','amber','pink','sky','emerald','gray','brass')),
  title       text not null,
  body_md     text not null default '',
  is_optional boolean not null default false,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists koji_logistics (
  id         bigserial primary key,
  trip_id    bigint not null references koji_trips(id) on delete cascade,
  column_key text not null check (column_key in ('logistics','book')),
  label      text not null,
  value_md   text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  category   text not null default 'other'
);

-- ---------- 3. indexes ----------

create index if not exists koji_trips_slug_idx      on koji_trips(slug);
create index if not exists koji_trips_published_idx on koji_trips(published);
create index if not exists koji_days_trip_idx       on koji_days(trip_id, sort_order);
create index if not exists koji_stops_day_idx       on koji_stops(day_id, sort_order);
create index if not exists koji_logistics_trip_idx  on koji_logistics(trip_id, column_key, sort_order);

-- ---------- 4. triggers ----------

drop trigger if exists koji_trips_updated_at on koji_trips;
create trigger koji_trips_updated_at
  before update on koji_trips
  for each row execute function koji_set_updated_at();

drop trigger if exists koji_stops_updated_at on koji_stops;
create trigger koji_stops_updated_at
  before update on koji_stops
  for each row execute function koji_set_updated_at();

-- ---------- 5. row level security ----------

alter table koji_trips     enable row level security;
alter table koji_days      enable row level security;
alter table koji_stops     enable row level security;
alter table koji_logistics enable row level security;

drop policy if exists koji_public_read_trips     on koji_trips;
drop policy if exists koji_public_read_days      on koji_days;
drop policy if exists koji_public_read_stops     on koji_stops;
drop policy if exists koji_public_read_logistics on koji_logistics;

create policy koji_public_read_trips     on koji_trips     for select using (published = true);
create policy koji_public_read_days      on koji_days      for select using (true);
create policy koji_public_read_stops     on koji_stops     for select using (true);
create policy koji_public_read_logistics on koji_logistics for select using (true);

-- ---------- 6. later koji_stops columns ----------
-- Destination dress, step 3 (sql/2026-11-15-koji-stop-dress.sql). All nullable.

alter table koji_stops add column if not exists from_local    text;
alter table koji_stops add column if not exists to_local      text;
alter table koji_stops add column if not exists service_label text;
alter table koji_stops add column if not exists seat_label    text;
alter table koji_stops add column if not exists say_local     text;
alter table koji_stops add column if not exists say_reading   text;
alter table koji_stops add column if not exists say_gloss     text;

-- Station names in Latin letters (sql/2026-11-15-koji-stop-station-names.sql).
alter table koji_stops add column if not exists from_name     text;
alter table koji_stops add column if not exists to_name       text;

-- The stub for short hops (sql/2026-11-15-koji-stop-thread.sql, comments in
-- sql/2026-11-15-koji-stop-stub.sql). All nullable.

alter table koji_stops add column if not exists hop_mode   text;
alter table koji_stops add column if not exists hop_line   text;
alter table koji_stops add column if not exists line_color text;
alter table koji_stops drop constraint if exists koji_stops_hop_mode_check;
alter table koji_stops add constraint koji_stops_hop_mode_check
  check (hop_mode is null or hop_mode in ('train', 'metro', 'bus', 'taxi', 'car', 'walk', 'boat'));
alter table koji_stops drop constraint if exists koji_stops_line_color_check;
alter table koji_stops add constraint koji_stops_line_color_check
  check (line_color is null or line_color ~ '^#[0-9A-Fa-f]{6}$');

-- ---------- 7. koji_bookings.stop_id ----------
-- Links a booking to the itinerary stop it is for (added live 2026-11-23).
-- The trip page reads it on the server, with the service key, and ships only
-- a per-stop flag ('booked' | 'needed') for the reserved corner
-- (getReservedFlags in src/lib/supabase.ts). koji_bookings itself keeps RLS on
-- and NO policies (sql/2026-11-10-koji-bookings.sql creates it); do not add a
-- public read policy for this. Guarded so the file still runs where the
-- bookings table has not been created.

do $$
begin
  if to_regclass('public.koji_bookings') is not null then
    alter table koji_bookings add column if not exists stop_id bigint
      references koji_stops(id) on delete set null;
    create index if not exists koji_bookings_stop_id_idx on koji_bookings(stop_id);
  end if;
end $$;

-- ---------- 8. koji_stays.who / lat / lng / area ----------
-- A stay for one traveller on a trip that splits (sql/2026-12-02-stay-who.sql,
-- added live 2026-12-02). who null = everyone; lat/lng are only read for a
-- traveller's own stay, for the weather on their part page (src/lib/parts.ts).
-- area (sql/2026-12-13-koji-stay-area.sql, added live 2026-12-13): a short
-- neighbourhood, the stays strip's second line for a place slept in twice.
-- koji_stays itself is created by sql/2026-11-09-koji-stays.sql, not here, so
-- this is guarded like section 7.

do $$
begin
  if to_regclass('public.koji_stays') is not null then
    alter table public.koji_stays
      add column if not exists who text,
      add column if not exists lat numeric,
      add column if not exists lng numeric,
      add column if not exists area text;
  end if;
end $$;

-- ---------- 9. koji_stop_prep ----------
-- The owner's "Before you go" notes (sql/2026-11-12-stop-prep.sql), RLS on
-- and NO policies: read and written only through /api/prep with the service
-- key. booking_id (sql/2026-12-10-koji-prep-booking.sql, added live
-- 2026-12-10) is the booking a note is about; the note hides once that
-- booking is booked or skipped. Guarded on koji_bookings like section 7.

create table if not exists koji_stop_prep (
  stop_id    bigint primary key references koji_stops(id) on delete cascade,
  prep_md    text not null,
  done_at    timestamptz,
  updated_at timestamptz not null default now()
);
alter table koji_stop_prep enable row level security;

do $$
begin
  if to_regclass('public.koji_bookings') is not null then
    alter table koji_stop_prep add column if not exists booking_id bigint
      references koji_bookings(id) on delete set null;
    comment on column koji_stop_prep.booking_id is
      'The booking this note is about. The note hides once that booking is booked or skipped; the strip links to its row on the board.';
  end if;
end $$;

-- kind, title, due_on, due_label, surface_stop_id
-- (sql/2026-12-10-koji-prep-kinds.sql, added live 2026-12-10): the stub's
-- kind, bold line and "when", and a second stop that also shows it.
alter table koji_stop_prep add column if not exists kind text;
alter table koji_stop_prep add column if not exists title text;
alter table koji_stop_prep add column if not exists due_on date;
alter table koji_stop_prep add column if not exists due_label text;
alter table koji_stop_prep add column if not exists surface_stop_id bigint
  references koji_stops(id) on delete set null;
alter table koji_stop_prep drop constraint if exists koji_stop_prep_kind_check;
alter table koji_stop_prep add constraint koji_stop_prep_kind_check
  check (kind is null or kind in ('book', 'check', 'ask'));

-- ---------- 10. Deadlines: koji_days.out_by…, koji_fixed ----------
-- Out-the-door times on days and fixed points on stops
-- (sql/2026-12-10-koji-deadlines.sql, added live 2026-12-10; lib/deadlines.ts).
-- koji_fixed is public read, like koji_stops.

alter table koji_days
  add column if not exists out_by    text,
  add column if not exists out_note  text,
  add column if not exists out_hard  boolean not null default false,
  add column if not exists ready_min integer;

create table if not exists koji_fixed (
  id          bigint generated always as identity primary key,
  stop_id     bigint not null references koji_stops(id) on delete cascade,
  at          text not null,
  level       text not null default 'hard' check (level in ('hard', 'soft')),
  label       text not null,
  note        text,
  leave_by    text,
  leave_from  text,
  chip        text,
  line        text,
  miss_md     text,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists koji_fixed_stop_id_idx on koji_fixed(stop_id);
alter table koji_fixed enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'koji_fixed' and cmd = 'SELECT') then
    create policy koji_public_read_fixed on koji_fixed for select using (true);
  end if;
end $$;

-- ---------- 11. koji_desk_cards ----------
-- Cards to show a hotel front desk (sql/2026-12-10-koji-desk-cards.sql,
-- created live 2026-12-10; DeskCard.tsx). PRIVATE, they carry the guest's
-- name: RLS on and NO policies, read only through GET /api/prep (owner
-- cookie) with the service key, like koji_stop_prep.

create table if not exists koji_desk_cards (
  id            bigint generated always as identity primary key,
  stop_id       bigint not null references koji_stops(id) on delete cascade,
  place         text not null,
  seal          text not null default '荷',
  button_label  text not null,
  ask_local     text not null,
  ask_gloss     text not null,
  big_local     text,
  big_gloss     text,
  address_local text,
  phone         text,
  rows          jsonb not null default '[]'::jsonb,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now()
);
alter table koji_desk_cards enable row level security;
