-- koji: the persimmon header theme. A warm orange band (#B0501A) with cream
-- text (#FFF3E8), for Japan 2025, which was oxblood. Widens the
-- koji_trips.header_theme check to allow it; writes no content and changes no
-- row. Safe to re-run: the constraint is dropped and re-added with the full
-- list (the 19 themes the live constraint allowed on 2026-11-29, plus
-- persimmon), so it never ends up narrower than what is already in use.
--
-- Run it before setting any trip to persimmon. Move a trip to it only after
-- the code that knows the theme (TripView, page.tsx, globals.css) is deployed;
-- older code falls back to forest for an unknown theme.

alter table koji_trips drop constraint if exists koji_trips_header_theme_check;
alter table koji_trips add constraint koji_trips_header_theme_check
  check (header_theme in (
    'forest','navy','plum','earth','sand','ocean','rust','slate','oxblood',
    'fog','pewter','pacific','shrine','marigold','lagoon','cobalt','linen','stone','lacquer',
    'persimmon'
  ));
