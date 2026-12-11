-- 2026-12-10 · "Before you go" notes get a kind, a title and a due date.
-- Applied live by hand on 2026-12-10 (and filled on Japan 2027's open notes);
-- this file is the record. Additive and safe to re-run.
--
-- The note is now a tear-off stub at the foot of its stop card (PrepStub) and
-- one list on the itinerary (PrepList), both owner-only through /api/prep:
--   kind             'book' (amber, To book), 'check' (blue, To recheck) or
--                    'ask' (violet, On the trip). Null on old rows reads as
--                    'check'.
--   title            The stub's bold line. Null: the note's first sentence.
--   due_on           When the job comes due; groups the list (Now, by month,
--                    On the trip, No date yet).
--   due_label        The "when" words on the stub ("opens about Dec 15",
--                    "Wed Feb 17, at check-in"). Null: due_on, formatted.
--   surface_stop_id  For an 'ask' note, a second stop (usually that day's
--                    hotel check-in) whose card also shows the stub. The list
--                    still has one row.

alter table koji_stop_prep add column if not exists kind text;
alter table koji_stop_prep add column if not exists title text;
alter table koji_stop_prep add column if not exists due_on date;
alter table koji_stop_prep add column if not exists due_label text;
alter table koji_stop_prep add column if not exists surface_stop_id bigint
  references koji_stops(id) on delete set null;

alter table koji_stop_prep drop constraint if exists koji_stop_prep_kind_check;
alter table koji_stop_prep add constraint koji_stop_prep_kind_check
  check (kind is null or kind in ('book', 'check', 'ask'));

comment on column koji_stop_prep.kind is
  'book | check | ask: the stub''s colour, icon and words. Null reads as check.';
comment on column koji_stop_prep.title is
  'The stub''s bold line. Null: the note''s first sentence.';
comment on column koji_stop_prep.due_on is
  'When the job comes due; groups the Before you go list.';
comment on column koji_stop_prep.due_label is
  'The "when" words on the stub. Null: due_on, formatted.';
comment on column koji_stop_prep.surface_stop_id is
  'A second stop whose card also shows the stub (an ask note''s check-in).';
