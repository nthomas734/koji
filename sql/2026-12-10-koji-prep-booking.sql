-- 2026-12-10 · A "Before you go" note can name the booking it is about.
-- Applied live by hand on 2026-12-10 (and set on the Japan 2027 notes that
-- are about a booking); this file is the record. Additive and safe to re-run.
--
-- The owner's strip links to that booking's row on /admin/bookings, and the
-- note leaves the card once the booking is booked or skipped (/api/prep reads
-- the booking's state; nothing on the public page changes). Deleting the
-- booking just unlinks the note.

alter table koji_stop_prep
  add column if not exists booking_id bigint references koji_bookings(id) on delete set null;

comment on column koji_stop_prep.booking_id is
  'The booking this note is about. The note hides once that booking is booked or skipped; the strip links to its row on the board.';
