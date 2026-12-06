-- 2026-12-06 · Finished-trip views: a family version and a planner version.
-- Applied live on 2026-12-06. Additive, nullable, idempotent: every existing
-- row stays null and renders exactly as before.
--
--   finished_view  boolean  on: once the trip is over, /trips/<slug> opens on the
--                           family version ("what we did") instead of the plan.
--                           Null or false: the trip page is unchanged.
--   album_url      text     the trip's photo album, a link out. Null hides the
--                           album button. Never a koji-hosted photo.
--   plan_title     text     the planner version's name ("The Cotswolds and
--                           London"). Setting it turns /trips/<slug>/plan on for
--                           everyone; null keeps that page owner-only.
--
-- The code is src/lib/finished.ts and src/components/FinishedTrip.tsx.
alter table public.koji_trips
  add column if not exists finished_view boolean,
  add column if not exists album_url text,
  add column if not exists plan_title text;

-- The one row change: Mom's 70th is the first trip to use it.
update public.koji_trips set finished_view = true
where slug = 'moms-70th' and finished_view is null;

-- Read back:
-- select slug, finished_view, album_url, plan_title from koji_trips order by date_start;
