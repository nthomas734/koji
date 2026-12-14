-- 2026-12-13 · Deadlines: working times.
-- Applied live by hand on 2026-12-13, before this file; this is the record of
-- the shape and is safe to re-run. It adds no data and changes no rows.
--
-- A working time is an out time or a fixed row for a train or flight that is
-- not ticketed yet. It still shows on the page and still drives the Now card,
-- the tomorrow card, the quiet morning and "Fixed today", with a quiet
-- "working time" beside it. It sends no push (lib/deadlines deadlineAlerts)
-- and makes no alarm (alarmLines, /api/alarms). Set it back to false once the
-- ticket is bought. See CLAUDE.md "Deadlines".

alter table koji_days
  add column if not exists out_tentative boolean not null default false;

comment on column koji_days.out_tentative is
  'The out time is a working time, nothing ticketed yet: shown with "working time", no push, no alarm.';

alter table koji_fixed
  add column if not exists tentative boolean not null default false;

comment on column koji_fixed.tentative is
  'A working time, not booked yet: shown with "working time", no pushes.';
