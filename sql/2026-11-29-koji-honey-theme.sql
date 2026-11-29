-- koji: the honey header theme. A light honey band (#F2BF5A) with dark brown
-- text (#4A2C03), for Japan 2025, which is persimmon today. persimmon stays a
-- theme. Widens the koji_trips.header_theme check to allow honey; writes no
-- content and changes no row. Safe to re-run: the constraint is dropped and
-- re-added with the full list (the 20 themes the live constraint allowed on
-- 2026-11-29, plus honey), so it never ends up narrower than what is in use.
--
-- Run it before setting any trip to honey. Move a trip to it only after the
-- code that knows the theme (TripView, page.tsx, globals.css) is deployed;
-- older code falls back to forest for an unknown theme.

alter table koji_trips drop constraint if exists koji_trips_header_theme_check;
alter table koji_trips add constraint koji_trips_header_theme_check
  check (header_theme in (
    'forest','navy','plum','earth','sand','ocean','rust','slate','oxblood',
    'fog','pewter','pacific','shrine','marigold','lagoon','cobalt','linen','stone','lacquer',
    'persimmon','honey'
  ));
