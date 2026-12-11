-- 2026-12-10 · Desk cards: full-screen cards to show a hotel front desk.
-- Created live by hand on 2026-12-10 (nine rows for japan-2027); this file is
-- the record. Idempotent: safe to re-run.
--
-- A stop can carry any number of cards (sending luggage, "our bags were sent
-- here", a favour such as phoning a restaurant). Each opens on the shared
-- placard (DeskCard.tsx) from a button in the stop's action row.
--
-- PRIVATE: the cards carry the guest's name. RLS on, NO policies: read only
-- through GET /api/prep (koji_admin cookie) with the service key, cached on
-- the owner's phone. Never add a public policy or put them in page props.
--
--   place          The placard label's place: "Show to the desk · <place>".
--   seal           One character for the cinnabar seal (荷 bags, 願 a favour).
--   button_label   The stop button's words, after the seal.
--   ask_local      The sentence, in Japanese; ask_gloss its English.
--   big_local      Optional: the big line (the destination hotel); big_gloss.
--                  With none, ask_local is the big text.
--   address_local  Optional: postcode and address, one line.
--   phone          Optional: shown as "TEL <phone>".
--   rows           [{ "k": key, "v": value (\n for a line break), "gloss": English }]
--   sort_order     Order of the buttons on the stop.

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

comment on table koji_desk_cards is
  'Cards to show a hotel front desk (sending luggage, bags sent ahead, a favour). Private: they carry the guest name. RLS on, no policies; owner API only.';
