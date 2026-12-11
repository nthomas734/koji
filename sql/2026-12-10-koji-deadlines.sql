-- 2026-12-10 · Deadlines: out-the-door times on days, fixed points on stops.
-- Applied live by hand on 2026-12-10 (with Japan 2027's 15 out_by days and
-- 40 fixed rows); this file is the record of the shape, read from the live
-- database, and is safe to re-run. It adds no data.
--
-- What reads it: lib/deadlines.ts (the out-the-door block, the "Fixed today"
-- list, the Now card, the pushes, /api/alarms). See CLAUDE.md "Deadlines".

-- A day's morning. out_by is the REAL latest time to leave the hotel; the page
-- shows 15 minutes earlier and only names out_by once you're late.
alter table koji_days
  add column if not exists out_by    text,
  add column if not exists out_note  text,
  add column if not exists out_hard  boolean not null default false,
  add column if not exists ready_min integer;

comment on column koji_days.out_by is
  'Real latest time to leave the hotel that morning ("7:15am"). The page shows it 15 minutes earlier.';
comment on column koji_days.out_note is 'One line under the out-the-door time.';
comment on column koji_days.out_hard is 'The morning is fixed: the out-the-door block is solid cinnabar.';
comment on column koji_days.ready_min is 'Minutes from alarm to door; null = 60.';

-- Fixed points: several per stop allowed. Public content like the stop itself.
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

comment on table koji_fixed is
  'Times on a stop that cannot move. hard = no way round it, soft = a strong should. Read by lib/deadlines.ts.';
comment on column koji_fixed.leave_by   is 'When to leave for it ("4:30pm"): pushes at 15 min and at the time; hard ones also make an iPhone alarm.';
comment on column koji_fixed.leave_from is 'Where you leave from ("Honmura"), as in "leave Honmura 4:30".';
comment on column koji_fixed.chip       is 'On a plain stop card: the cinnabar chip at its foot ("Closes 4:30").';
comment on column koji_fixed.line       is 'The sentence beside the chip.';
comment on column koji_fixed.miss_md    is 'The "If you miss it" box (inline markdown).';

alter table koji_fixed enable row level security;
-- Public read, like koji_stops. Created only if the table has no select policy
-- yet, so re-running this on the live database doesn't add a second one.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'koji_fixed' and cmd = 'SELECT') then
    create policy koji_public_read_fixed on koji_fixed for select using (true);
  end if;
end $$;
