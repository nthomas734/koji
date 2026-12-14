# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev     # next dev — local dev server
npm run build   # next build
npm run start   # next start — serve the production build
npm run lint    # next lint
```

There is **no test setup** in this repo — no test runner, no test files, no test script. Do not invent test commands. Verification is done by running `npm run build` and exercising the app in the browser.

There is also no lockfile and no ESLint config file checked in (`next lint` falls back to Next's defaults; the code contains `eslint-disable-next-line` comments for `@typescript-eslint/no-explicit-any` and `react-hooks/exhaustive-deps`). Deployment is Vercel, tracking `main` (production: `koji-iota.vercel.app`). Per `UPDATE.md`, changes have historically been committed straight to `main`, sometimes via the GitHub web upload UI.

## Environment

Copy `.env.example`. Four variables, all required:
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`, `ADMIN_PASSWORD`.

## What this is

Koji is a single-user trip-itinerary publisher: a public read-only Next.js 15 App Router site (React 19, TypeScript, no CSS framework) backed by Supabase, plus a password-gated admin CRUD panel at `/admin` for authoring the itineraries.

## Domain model

Four Supabase tables, all prefixed `koji_`, in a strict parent→child chain. Types live in `src/lib/supabase.ts` and are the single source of truth:

```
koji_trips  (slug, title/subtitle/eyebrow/meta, header_theme, companion,
             date_start/date_end, location + lat/lng, published, sort_order)
  ├─ koji_logistics  (column_key: 'logistics' | 'book', category, label, value_md)
  └─ koji_days       (label, sort_order, optional per-day lat/lng + location_label)
       └─ koji_stops (time_label, tag, tag_color, title, body_md, is_optional, sort_order)
```

Conventions that hold everywhere:
- **Ordering is explicit.** Every child table has `sort_order`; nothing relies on insertion order. The nested day+stop fetch orders stops via `.order('sort_order', { referencedTable: 'koji_stops' })`.
- **Dates are derived, not stored per day.** A `Day` has no date column. The date for day *i* is `trip.date_start + i` (`dateForDay` in `TripView.tsx`). This is what keys the weather map.
- **Coordinates cascade.** A day uses `day.lat/lng` if set, else falls back to `trip.lat/lng`. Days sharing coordinates are batched into one weather request.
- **The home page splits trips into upcoming and past** (`splitTrips` in `page.tsx`): a trip is past once `date_end` (else `date_start`) is before today; undated trips count as upcoming. Upcoming sort soonest first, past most recent first, `sort_order` as the tie-break. `sort_order` alone no longer decides the home page order. **Past-trip tiles don't prefetch** (`prefetch={false}`, 2026-11-15); the next trip and the other upcoming ones still do. Prefetching every past trip cost ~150 KB of page data on each cold home visit. The cost: a past trip is not in the service worker's offline cache until it has been opened once. Don't turn it back on to "fix" that.
- **`published` is the only visibility gate.** Public queries (`getTrips`, `getTripBySlug`) filter `.eq('published', true)`; the admin panel reads unfiltered via the service-key client and shows a "draft" badge.
- **`tag` is free-form text, `tag_color` is a strict enum.** The pill label is whatever string you type; only the color is constrained (`TagColor`). Likewise `header_theme` is a 21-value `HeaderTheme` enum (forest, navy, plum, earth, sand, ocean, rust, slate, oxblood, fog, pewter, pacific, shrine, marigold, lagoon, cobalt, linen, stone, lacquer, persimmon, honey), held to the same list by `koji_trips_header_theme_check`.

## Data flow

- **Public pages** (`/` and `/trips/[slug]`) are async Server Components with `export const revalidate = 60`. They read through the anon Supabase client in `src/lib/supabase.ts` (RLS-enforced) and pass fully-resolved props into the client component `TripView`.
- **Client components never import a value from `lib/supabase.ts`** (`import type` is fine). The file calls `createClient` at the top, so one value import puts supabase-js (~65 KB compressed) into every reader's trip page. That is how `mapsSearchUrl` did it until 2026-11-15; it now lives in `lib/maps.ts`, and `lib/push.ts` talks to `koji_push` with plain `fetch` against PostgREST. Check with `npm run build`: `/trips/[slug]` First Load JS is ~196 kB (build of 2026-11-24); a value import from `lib/supabase.ts` would add ~65 kB to that.
- **Admin pages** are Server Components that check the cookie themselves and `redirect('/admin/login')`, then fetch with `supabaseAdmin()` (service key, bypasses RLS) and hand data to the client editor.
- **Admin writes** never touch Supabase from the browser. `TripEditor` holds `useState` copies of trip/logistics/days, updates local state optimistically, and `fetch`es the `/api/admin/*` routes. There is no `router.refresh()` after save — local state *is* the post-save truth until reload.

## Auth model

Deliberately minimal single-password auth, no Supabase Auth:
- `POST /api/admin/auth` compares the submitted password to `ADMIN_PASSWORD` and, on match, sets the plaintext password as the value of an httpOnly `koji_admin` cookie (30 days).
- Every protected surface re-checks `cookie === process.env.ADMIN_PASSWORD`. `src/lib/auth.ts` exports `isAuthenticated()` / `checkAuth()`, but **the API routes and admin pages do not use it** — each file duplicates a local `authed()` helper inline. If you change the auth scheme, grep for `koji_admin` rather than trusting `lib/auth.ts` to be the chokepoint.
- The service key is only ever used server-side (`supabaseAdmin()`), never exported to the client.

## API routes (`src/app/api/`)

`admin/trips`, `admin/trips/[id]`, `admin/days`, `admin/stops`, `admin/logistics` — thin CRUD wrappers over Supabase. Consistent shape: auth check → parse body → `supabaseAdmin()` call → `{ error }` with 500 or `{ ok: true }` / `{ <entity>: data }`. Collection routes take the row id as a **query param** (`?id=`) for PATCH/DELETE; only trips use a dynamic segment.

`api/weather` is a proxy, not CRUD. It exists because **`archive-api.open-meteo.com` is unreachable from Vercel's network** — it forwards to `historical-forecast-api.open-meteo.com` instead, with `revalidate = 86400` and an explicit `s-maxage=86400` cache header. It is what powers the seasonal-average weather fallback for far-future trips.

## Weather (the most fragile area — see git history)

All of this lives in `src/components/TripView.tsx` and runs client-side in a `useEffect`:
- Days are grouped by unique `lat,lng`, one Open-Meteo request per location, results merged into `weatherMap` keyed by ISO date.
- Live forecast comes straight from `api.open-meteo.com` in the browser; fetches are wrapped in `fetchWithTimeout` (AbortController).
- Trips more than **16 days in the future fall back to seasonal averages**: `fetchSeasonalWeather` / `fetchArchiveYear` fetch the same date range from 1 then 2 years ago **through the `/api/weather` proxy** (`historical-forecast-api` — confirmed reachable from Vercel) and shift the dates forward to match `weatherMap` keys. This path was dead code between commit `baca617` ("claude gave up on weather") and its re-enable; the browser-direct `archive-api.open-meteo.com` call still exists only for *past* trips and must not be moved server-side (unreachable from Vercel).
- Forecast requests **clamp `end_date` to today+16** (`fetchWeather`) — Open-Meteo rejects out-of-range end dates, and without the clamp a trip partially inside the window would get no weather at all.
- **Seasonal averages go in one request and stay on the phone (2026-11-15).** The years for every location go to `/api/weather?q=lat,lng,start,end;…` as one batch (`fetchArchiveDailies`); the proxy makes the same upstream calls as before, **six at a time** with a retry on "Too many concurrent requests": Open-Meteo refused 55 of 70 sent all at once. Don't lift that cap. If the batch fails, the old one-per-item GET (still served) runs five at a time. Each year's `daily` block is kept in localStorage (`koji:wx-season:v1`) **only once its range ended more than 7 days ago**. China 2027's "last year" is Nov–Dec 2026 and is fetched every visit until then. Live forecasts and the past-trip archive are never stored. Location groups now run side by side (forecast and past-trip calls four at a time), and group order is kept, because where two groups' ranges share a date the later one wins.
- WMO weather codes are mapped to emoji + label by `wmoDisplay`; `summarizeWeather` averages highs/lows and picks a dominant condition bucket for the hero card.

## Rendering & presentation conventions

- **The serif stack leads with `AmpSerif`, and that is deliberate.** Fraunces
  draws a stylised et-ligature for `&` which reads as a symbol at heading sizes
  ("Land & to the Cotswolds" looked like "Land ⊗ to the Cotswolds" on a phone).
  A `@font-face` in `globals.css` scoped to `unicode-range: U+0026` pulls the
  ampersand from a system serif while everything else stays Fraunces. Don't
  remove it from `--font-serif`, and don't rewrite day labels to avoid `&`.
- **`MacronSerif` sits second in the serif stack for the same reason.** Fraunces
  draws the macron of ā ē ī ō ū beside the letter ("Arigato¯"), roman and italic.
  A second `unicode-range` face in `globals.css` takes just those ten letters from
  a system serif, so romaji on the Say it card and anywhere else in serif reads
  correctly. Pinyin lines are still set wholly in Georgia (`SayIt.tsx`,
  `TripView.tsx`), since they carry other tone marks too.
- **Styling is inline React style objects plus CSS custom properties** in `src/app/globals.css`. There is no Tailwind, CSS-in-JS library, or component library. The design tokens (parchment `--bg: #F5F0E8`, `--ink-*`, `--brass`, tag colors, the 21 `--trip-*` theme pairs, `--font-serif` Fraunces / `--font-sans` Manrope / `--font-mono` Geist Mono, `--max-w: 640px`, `--px`) are the vocabulary — use them instead of literal hex values. **Fonts are served by koji itself** (2026-11-15): `scripts/fetch-fonts.mjs` runs as `prebuild`/`predev`, fetches Google's CSS for the exact request the old `<link>` made, saves it and the `.woff2` files to `src/app/fonts/` (gitignored), and `layout.tsx` imports `./fonts/google.css`, so Next emits the files under `/_next/static/media` (immutable, cache-first in the service worker, offline after one visit). The `<link>` to fonts.googleapis.com blocked first paint on two extra connections. **Not `next/font`**: it requests every weight × style pair, which adds a Fraunces italic 400 the site never loaded; italic serif text at weight 400 (stay notes, dinner names) uses the italic 300 face today and would come out heavier. To add a weight, edit `FAMILIES` in the script. A failed fetch fails the build (Vercel keeps the last deploy live). `npm run build` needs network; plain `next build` without the script fails on the missing import.
- The `HeaderTheme` → `{bg, fg}` map is **duplicated** as a JS object in `src/app/page.tsx` (`THEME_COLORS`), `TripView.tsx` (`THEMES`) and `admin/trips/[id]/TripEditor.tsx` (`THEME_COLORS`, plus its `THEME_OPTIONS` picker list), and again as CSS vars (`--trip-<name>` / `--trip-<name>-fg`, which the bookings hero reads). Adding a theme means touching all of those, the `HeaderTheme` type, `SCHEMA-SYNC.sql`, and the live check constraint (a migration in `sql/`, applied before any trip uses the theme; the deploy goes out before the trip row changes, since unknown themes fall back to forest). A theme with a light band also goes in `LIGHT_THEMES` in `BookingsBoard.tsx`. A theme is only the pair: every tint (day banners, logistics headings, tabs) is derived from `bg`/`fg` with hex alpha, and there are no dark-mode or print variants. **persimmon** (`#B0501A` / `#FFF3E8`, 2026-11-29, `sql/2026-11-29-koji-persimmon-theme.sql`) is Japan 2025's: cream on the band is 4.80:1, white 5.24:1, the band as text on parchment 4.62:1. **honey** (`sql/2026-11-29-koji-honey-theme.sql`) is Japan 2025's theme (persimmon stays a theme). It began as a light band (`#F2BF5A` / `#4A2C03`) and was deepened the same day to `#9E6C10` / `#FFF8E6` so the card carries white text like the others: it is now a **dark** theme (`heroIsLight` 0.44, under the 0.45 line), so it gets the white title, the solid `fg` tab pill and the band as text on parchment. Contrast: white on the band 4.56:1, cream `fg` on the band 4.30:1, the band as text 4.02:1 on `--bg` and 4.38:1 on `--surface` (both under 4.5:1; accepted for now). Being near the line, any further lightening flips it to light.
- **Light themes (linen, stone, pewter, marigold: anything `heroIsLight(bg)` in `lib/stayColors.ts` calls light) never use the band as text.** Marigold is 2.0:1 on parchment. Wherever a theme's band colour is text or a small mark on parchment (logistics headings and their icon, logistics card labels, the alerts label and switch, the day accent when no stay colours it, the Weather tab's first-city colour), go through `themeInk(theme)` (the dark `fg` on a light theme, the band on a dark one) or `themeInk(theme, true)` (fg a quarter of the way toward the band: `#72480D` for marigold, 7.62:1 on `--surface`). Faded `fg` text inside a light hero is lifted too (subtitle 90%, weather pill lines and stay-tile nights full `fg`, home tile eyebrow/subtitle 90% via `.home-tile.light`), since 72-75% falls under 4.5:1 there. A new light theme gets all of this for free; don't reach for `theme.bg` as a text colour.
- **Tabs on a light header** (2026-11-29): on a light hero the active Itinerary / Logistics / Weather tab and the active day chip are a cream pill (`LIGHT_TAB_CREAM`, `#FFF8E6`, in `lib/stayColors.ts`) with `fg` text at weight 500 and a `0 1px 3px` shadow of `fg` at 25%; the tab container is `fg` at 10%, and inactive tabs and chips take the full `fg`. Dark themes keep the solid `fg` pill with band-coloured text. The switch is `heroIsLight`, never a theme name.
- Only genuinely responsive/pseudo-selector things are classes in `globals.css` (`.stop-row`, `.stop-tag`, `.logistics-grid`, `.body-content`), with a `max-width: 480px` breakpoint.
- **Desktop is planning mode** (the trip itself is used on phones): at `min-width: 1000px` the column widens to `--max-w: 780px`, the Weather tab grids 3-up (`.weather-list` / `.weather-span`), and Logistics cards grid 2-up (`.logistics-cards`). The itinerary stays a single prose column at every width — don't multi-column it.
- **Markdown is inline-only.** `renderMd` in `src/lib/markdown.ts` calls `marked.parseInline` and post-processes anchors to add `target="_blank" rel="noopener noreferrer"`. It also escapes every lone `~` before parsing (`escapeLoneTildes`) so `~45min` is never read as strikethrough, even when two tildes appear in one string; `~~strike~~` still works. Intentional; don't remove it.
- The trip page is a three-tab client view (`itinerary` / `logistics` / `weather`) driven by `activeTab` state in `TripView`; the tab mirrors to the URL hash (`#logistics`, `#weather`) so a link can open on a tab. No routing.
- **Motion utilities** in `globals.css` (borrowed from clip/stack): `.row-in` staggered entrance (pair with an inline `animationDelay`, capped at 8 steps), `.pressable` scale-on-tap (only on elements that navigate — tabs, trip-card links — never on inert content cards), `.shimmer-anim` skeleton (pair with an inline `backgroundImage` gradient), `.num` tabular numerals, all guarded by `prefers-reduced-motion`. Ease token: `--ease-out`.
- **Today**: see "Trip page shell" below. Day sections are `day-<index>` (index, not row id), stops `stop-<id>`.

- **Journey tickets** (`src/components/JourneyTicket.tsx`, 2026-11-10). A stop with a clock time in `time_label` and either a `duration_label` or an `arrive_label` renders as a ticket instead of a `StopRow` card ("Land at ..." stops never do). The ticket sits in a pale wash of the day's accent (tonight's stay colour, else the trip's): departure on the left, a drawn train / plane / ferry / car on a dotted route with one dot per "N changes", and the arrival on the right, from `arrive_label` ("4:30pm JST · Fri") or worked out from the duration (`~1:30pm`; none when the duration has a `+`, e.g. "35 min + bus"). The title already names the destination, so the ticket never repeats it. When `arrive_label` names a zone the departure shows the day's zone too (US zones read PT/MT/CT/ET via `zoneAbbr`). Optional stops still in the maybes, and hops with no duration, stay cards. **Untimed tickets** (2026-11-23, for past trips, whose departure times were never kept): a stop with no clock in `time_label` ("morning", or null) is a ticket too when it has both `from_name` and `to_name` and a `duration_label` of 45 min or more (or unreadable), and isn't a flight or a "Land" stop (`isUntimedJourney`). Stations, service note, livery, duration and change dots as usual; the label sits where the departure would, in the small mono note style (nothing when null), with an unseen twin on the right so the route stays centred; no arrival, no "~". Nothing that needs a clock counts it: no night ticket, no Now card, alerts or folding. **Drives** (2026-11-24, for past trips' rental-car legs): a ticket whose title has the word drive / drives / driving or "by car" (`DRIVE_RE`, whole words, case-insensitive) and isn't a flight or ferry gets a side-view car (`JourneyGlyph` mode `car`) on the plain dotted line: no livery, no speed streaks, never the night ticket or the next-day sunrise, any `service_label` shown as a plain note with no train kind. Timed or untimed as above. Titles that only start "Car to …" (China's hops, and "Car to Guilin West, train to Hong Kong", which is a train ticket) don't match and keep the train; on 2026-11-24 no stop that rendered as a ticket matched the regex. `koji_stops.aircraft` (a Plane Lab id such as `787-10`) adds a "See the plane" link to `https://san-plane-lab.vercel.app/#<id>`. Migrations: `sql/2026-11-10-koji-stop-aircraft.sql`, `sql/2026-11-10-koji-stop-arrival.sql`.
- **Multi-leg tickets** (`src/lib/legs.ts`, `src/components/LegsFold.tsx`, 2026-12-13, mockup `~/Documents/Code/mockups/koji-multileg-ticket-2026-12-13.html` frames 2-5). `koji_stops.legs` (jsonb: ordered `{mode train|ferry|bus|walk, dep, arr ("HH:MM" 24h, the day's zone), from, to, label, sub?, platform?, main?, transfer_note?}`) and `legs_label`. With two or more readable legs, the journey ticket's body opens with a dropdown (`.legs-*` in `globals.css`): mode glyphs (main leg larger), `legs_label` over "N changes · X hr Y min", a chevron; opened, one row per leg with the change line composed from data between rows ("19 min to change · platform 8", "Walk to Uno Port · 14 min to board"). The top of the ticket is untouched, and null / one leg renders exactly as before. **While the day's clock is inside the legs** (first dep to last arr, `legNow`), the Now card names the next leg ("8:09 to Chayamachi", "Platform 8", or "Walk to Uno Port for the 9:22 ferry"; riding the last leg, "Arrives 9:42"), the now rule sits on the ticket, and the dropdown's subline switches to the next leg with a stronger tint; opened, finished legs fade and the next row is tinted with "in N min". It never opens itself on load or by the clock; the one thing that opens it is a tap on the Now card's Ticket button (`openLegs`, a `koji:legs-open` window event with the stop id), once, and closing it afterwards sticks. A red deadline card still wins; legs never make deadlines, alarms or pushes. Body prose isn't parsed.
- **The stub** (`src/components/TravelStub.tsx`, 2026-11-15). The journey ticket's torn-off end, for a short hop: a rounded block in the same pale wash as the ticket (`color-mix` 17% into the surface), no border or edge bar, a punched notch in the page colour at the middle of each side. Row 1: the time in mono, the mode glyph and title, the duration at the right; row 2: `hop_line` in small muted text, wrapping. About 58px. Tapping opens `body_md` under a dashed tear line (with any Directions link); a stub with no body isn't tappable, and a small chevron marks one that is. A stop is a stub only when `hop_mode` is set, it isn't a journey ticket and it isn't an unpicked optional stop; one with a Say it phrase stays a card. Verdict stamps, the who-chip, koma footnotes and the now rule all carry over. It replaced "the thread" (a dotted line between stops) the day it shipped. Three nullable columns on `koji_stops` (`sql/2026-11-15-koji-stop-thread.sql`, check constraints on the first and last; comments in `sql/2026-11-15-koji-stop-stub.sql`):
  - `hop_mode`: `train`, `metro`, `bus`, `taxi`, `car`, `walk` or `boat` (the glyph, `HopGlyph`).
  - `hop_line`: the line under the title, a sentence of its own, so it starts with a capital ("Then M+ in the evening"). It must say nothing the body doesn't and leave out nothing a traveller must not miss (the bags at Hongqiao, "by name").
  - `line_color`: the operator's own colour for the line, `#RRGGBB`, with a source: Odakyu `#0082C0` (sampled from Odakyu's route-map PDF line badges), Keihan Main Line `#32327B` (Keihan's English guide PDF, vector stroke and KH badges), MTR Airport Express `#00888A`. Null for Chinese high-speed trains, cars and buses, which have none; the day's accent fills in. The wash is a pale tint of it; time, glyph, title and duration take the ticket's deep tone (62% into ink), darkened further if it reads under 4.5:1 on the wash. A stub in Odakyu blue on a day whose tickets are another colour is intended.
    ```sql
    update koji_stops s set hop_mode = 'train', line_color = '#0082C0',
      hop_line = 'Shinjuku to Umegaoka, after hotel breakfast'
    from koji_days d join koji_trips t on t.id = d.trip_id
    where s.day_id = d.id and t.slug = 'japan-2027'
      and d.sort_order = 30 and s.sort_order = -5 and s.hop_mode is null;
    ```
- **The sleeper ticket and its berth stub** (PR #30, 2026-11-15). An overnight journey ticket (not a flight; departure plus duration lands the next morning) wears night on the departure side and a fixed dawn on the arrival side, with "Tonight" under the departure and the weekday under the arrival. The day after it, the first stop carries the small rising sun. The dawn colours are fixed on purpose, not taken from the stay colour.
  - **Berth format in `seat_label`.** The stub at the end of the seat line reads the berth with `parseBerth`, from either `Berth 23 lower` (level `upper` / `middle` / `lower` optional) or `23号下铺` (上 / 中 / 下 optional). The stub shows the number and level; the rest of the label stays as the seat text. With no berth in `seat_label` it shows a dash over "sleeper".
  - Example: `update koji_stops set seat_label = 'Car 9 · Berth 23 lower' where id = 849;`
- **Stay photos** (`koji_stays.photo_url` + `photo_focus`, 2026-11-29). The photo over a stay heading (`.stay-photo` in `globals.css`) is framed 16:9 on phones and 21:9 from 600px, `object-fit: cover`, positioned by `photo_focus` (a CSS object-position, `'50% 30%'`; null = centre; `stayPhotoFocus` in `Stays.tsx` ignores anything malformed). **Store the whole photo, never a pre-cut strip**: upload the full export (landscape about 2000px wide, portrait 1600px wide, JPEG q82) to the public bucket `koji-photos/stays/full/` and set the focus to the point that must survive (a tower top, a face, the lanterns). object-position keeps that point inside every frame. The old files in `koji-photos/stays/` were baked 1400x600 crops, which is how Kyoto 2025 lost its lanterns and Tsutenkaku its top. Prefer landscape: a portrait photo shows a third of itself in either frame. The admin stay editor previews both frames and sets the focus by clicking the photo, and warns on strips, portraits and files under 1500px. Migration: `sql/2026-11-29-stay-photo-focus.sql`. Nathan's photos: exports in `~/Documents/Photos/<Trip><Year>/`; rated-but-unexported frames as Lightroom previews (see the photo-library memory); a review of every slot with candidates is `~/Documents/Code/mockups/koji-photo-review.html`.
- **Check-in card** (`src/components/CheckIn.tsx`, 2026-11-23, option A "night band"). On the day a stay opens, its first `Hotel` stop whose title matches `/check[\s-]?in/i` renders as a card with a dusk-to-night band (the sleeper ticket's `NIGHT` colours and crescent, never the stay colour): time and "Check in" on the light end, "Nights N–M" on the dark end. The hotel name leads in the serif (the stop title when the stay has no hotel), then `hotel_ja` and an area taken from `address_en`, the body, and a row of Directions / Say it / "out Sun 14" / "taxi card" (only when the stay has `address_ja`; opens the same `DriverCard` as Tonight). There is no room number on it (removed 2026-11-24: it is only known at the desk, too late to be useful; do not add it back). Band gradient stops are in px from each end so the text never sits on the plum-to-rose middle; recheck contrast if you change them. Every other Hotel stop stays a plain card.
- **Reserved corner** (`src/components/Reserved.tsx`, 2026-11-23). A stop with a `koji_bookings` row linked by `stop_id` (kinds other than train, flight, hotel; skipped rows ignored) gets a torn corner at the card's top right: "Reserved" when booked, "Book ahead" in deep brass otherwise. `getReservedFlags` in `lib/supabase.ts` reads the private table with the service key inside `getTripBySlug` (server only, like `getRollBySlug`/`getNotes`) and returns only `{ [stopId]: 'booked' | 'needed' }`; never add titles, notes, URLs or dates to it, and never add a public policy to `koji_bookings`. A failed read returns `{}` and the page renders without corners. The check-in card shows the same mark as a chip in its facts row, because its top is the night band. For the owner only, both link to the booking on the board (see "Before you go notes and their bookings").
- **Times are always 12-hour with lowercase am/pm** ("7:40pm"), in data and in UI; zones are "PT", not "LA time". `fmtTime` in `src/lib/bookings.ts` formats booking times that way.

## Text-parsing conventions (non-obvious)

Several fields are free-text but are parsed by regex for display, so the authoring format matters:
- `Day.label` is split on a spaced dash (` - `, ` – `, ` — `) into headline + subtitle (`parseDayLabel`).
- `Logistics.value_md` is split on `' - '` into fields, then interpreted per `category` (`flight`, `train`, `hotel`, `book`, `other`) by `parseLogisticsValue` and `condenseRow` — e.g. a flight row reads as `UA970 - Sun, May 24 - ORD to FCO - Departs 3:45 PM - Arrives 7:55 AM`. Hotel labels are auto-linked to a Google Maps search by `hotelLink` — unless the row's value contains "Not booked yet", in which case the QuickStrip shows the label as plain text with a TBD marker (placeholder labels like "London base" make junk maps queries). Flight/train/hotel categories also feed the QuickStrip at the top of the itinerary tab — rows left as `other` never appear there.
- In the public Logistics tab, rows group by `category`, **except `column_key: 'book'` rows, which always group under "Book Ahead"** regardless of category (`LogisticsSection`).
- **Parts** (`koji_trips.parts`, jsonb): named date ranges, e.g. `{"key":"family-week","label":"Family week","from":"2026-03-20","to":"2026-03-29","subtitle":"with Dez, Marshall and Francesca"}`. `/trips/<slug>/<key>` prerenders the trip cut to those dates (`src/lib/parts.ts`): days by date, stays clipped, logistics rows kept if undated or their first date touches the part (a day of grace before it for arrival flights; hotel runs starting on the last day drop), book-ahead rows dropped. It's a filter, not a lock: the page links to the whole trip. The owner sheet's Share section has two buttons for each: "copy link" (clipboard, says "copied") and "send" (the phone's share sheet, shown only where there is one). They are separate on purpose (2026-11-24): one button that always opened the share sheet left no plain way to copy. No editor UI yet; set parts in SQL. Never use the key `dinners`.
- **Stays for one traveller** (`koji_stays.who`, `lat`, `lng`, 2026-12-02, `sql/2026-12-02-stay-who.sql`). On a trip that splits, a stay can belong to one person, as stops can: one traveller's night in another city while the other stays on. Each page resolves its beds **once, on the server**, in `lib/parts.ts`, and everything in `TripView` (strip, stay headings, day colours and "· town", the check-in card, the driver card, Tonight, night numbers) just reads the result; don't filter stays again in a component.
  - A part with `who`: shared stays plus that traveller's own (`staysFor`). The whole trip, a part without `who`, the home cards and `/japan`: shared stays plus the stays of travellers who have **no** part of their own (`wholeTripStays`). So the other traveller's bed shows only on their part and stays a stop on the whole trip. Corollary: adding a part for someone hides their `who` stays from the whole trip.
  - An own stay takes its nights from a shared stay it overlaps (an unmarked shared stay loses those nights on the traveller's page, and drops out if none are left); nothing is counted twice. A shared stay cut in two keeps its longer piece (one id can't be two headings).
  - The day you move belongs to where you sleep, as on every other travel day (a "A to B" day is a B day): on the traveller's page, the day they leave for their own stay is that stay's day.
  - Weather: on a part with `who`, every night of the traveller's own stay that has `lat`/`lng`, and the morning after unless another stay opens that day, gets the stay's coordinates and `place` as the day's `lat`/`lng`/`location_label`, and the `tz` of the trip's nearest day within 50 km (so the driver card and stay mark use that city's script). Done in `slicePart`, so the 16-day forecast, the seasonal averages, the Weather tab and the day chip all agree with no change in `TripView`. Day rows are shared, so the whole trip keeps the days' own places.
  - On such a part, a `hotel` logistics row for a stay that dropped out (label starts with its town, same start date) goes too.
  - Helpers that read `koji_stays` (`getStays`, `getTripBySlug`) return every row; pass them through `wholeTripStays` / `slicePart` before showing them. The admin stay editor has an "Only for" field for `who` (sent only when set or cleared); `lat`/`lng` are SQL-only.
  - The check-in card needs a Hotel stop titled "check in" on the stay's first day, as always: rename the hotel's stop if it doesn't say so.
- `Trip.companion` is a formatted string round-tripped by `parseCompanion`/`formatCompanion` in `TripEditor.tsx`.

Editing these regexes changes how already-authored trip data renders — check existing content before tightening them.

## Admin editor notes

`src/app/admin/trips/[id]/TripEditor.tsx` (~1.4k lines) is the whole authoring UI: inline field editors, a theme picker, a companion picker, and `LocationAutocomplete`, which debounces (250ms) against `geocoding-api.open-meteo.com` to fill `location` + `lat/lng` on a trip or day. Setting those coordinates is what enables weather for that day.

## Icons / PWA (from UPDATE.md)

`layout.tsx` declares `manifest: '/manifest.json'`, an SVG + 32px PNG favicon, and `apple-touch-icon.png` at 180px — iOS reads that file specifically, and its absence was why the home screen showed a generic "K". `public/` carries icons at 32/180/192/512. `next.config.js` exists solely to serve `/manifest.json` with `Content-Type: application/manifest+json`. Manifest `theme_color`/`background_color` and the viewport `themeColor` are all parchment `#F5F0E8`; `appleWebApp.statusBarStyle` is `'default'` to match (flip to `'black-translucent'` only if the app goes dark). `KojiMark.tsx` (the inline logo) is proportioned to match `icon.svg` — change them together.

`public/sw.js` (registered by `SWRegister` in `layout.tsx`) provides offline support: network-first with cache fallback for same-origin pages/RSC payloads, cache-first for `/_next/static`. It never intercepts `/api/`, `/admin`, cross-origin, or non-GET requests — the `UpdateBanner` deploy check (`/api/version`) always goes to the network. Bump its `VERSION` constant to invalidate old caches. **Saved trips** (2026-11-21, `lib/saveTrip.ts`): from 14 days before a trip until it ends, opening it posts `koji:save-trip` to the worker, which stores the trip page, its part page and `/` with the scripts each names (`refresh()`), at most every 6 hours per page. The time goes in `koji:saved:<path>`; the footer says "Saved on this phone", and offline both the footer and the Now card say which copy you're on. Nothing floats: no offline banner. **Page navigations time out to the cache** (v4, 2026-11-15): with a cached copy, the network gets `NAV_TIMEOUT_MS` (3 s) before the copy is shown, and its late response is stored in the background. A stalled connection doesn't throw, so plain network-first used to wait as long as the network did. Don't drop `refresh()`'s fetch of the `/_next/static` files the late page names: that page was never rendered, so without it a cached copy from a newer deploy could be shown offline pointing at chunks the phone never fetched (and the old deploy's chunks 404 on Vercel). Don't drop the `cache: 'no-store'` retry either: Chrome cancels the racing `fetch(event.request)` once the cached copy is chosen, so without it the cache was never refreshed. No cached copy still waits for the network, and RSC fetches stay network-first.

**The update banner** (`UpdateBanner`, 2026-11-15). Production sends no `x-vercel-deployment-id` header, so the old HEAD-`/` check returned early and the banner never showed. Now: `next.config.js` inlines `VERCEL_DEPLOYMENT_ID` at build as `KOJI_DEPLOY_ID`, into the client bundle and the server. The banner's baseline is the id in the **running JavaScript**, so it always describes the scripts actually executing, whether the HTML came from the network, the ISR cache or the service worker's page cache (a cached page from deploy A runs A's cached chunks and reports A). `GET /api/version` (`force-dynamic`, `no-store`, never touched by the worker) answers with the live deploy's id. The banner shows when the two differ: checked on load, on becoming visible (at most every 5 min) and every 10 min while open. Never in local builds or when either id is missing, never on a current page, and once per deploy: × stores the id in `koji:update-dismissed` and stays quiet until a different id goes live. Reload first fetches the page with `no-store` (the worker's network-first path, no 3 s timer, so the new copy lands in the page cache), then reloads, so a slow link can't put the old cached page back. It's a fixed strip at the foot of the screen above the home indicator, z 40 (under every sheet): an overlay that holds no space and covers neither the sticky day headers nor the owner switch. The id changes on every deploy, so the chunk carrying it gets a new hash each time.

## Verdicts — private "was it worth it" stamps (2026-11-08)

`VERDICTS.md` is the full account, including the iOS Shortcut setup and the post-trip photo rebuild and Hitlist steps.

How the parts fit:
- **Table.** `koji_verdicts` (`sql/2026-11-08-koji-verdicts.sql`) has RLS on and **no policies**.
- **Who sees them.** Only `/api/verdicts` (needs the `koji_admin` cookie) and `/api/verdicts/share` (needs the `KOJI_SHARE_TOKEN` bearer token) touch the table. `lib/verdicts.ts` asks the API on mount, and a 200 is the only thing that turns on `owner`. The prerendered trip page never carries verdicts.
- **Private, not hidden.** Don't add a public read policy, and don't ship verdicts with the page payload.
- **Offline writes.** These follow komaQueue: the tap goes into a localStorage queue, overlays the last server list, and drains when there is a network.
- **One key per place.** Every write is an upsert on `client_key`:
  - `stop:<id>` for a planned stop
  - `x:<uuid>` for a place added in the app
  - `share:<uuid>` for one sent by the Shortcut
  - `photo:<…>` for one found by the photo rebuild
- **Unplanned places stay private.** They never become `koji_stops` rows, which are public.
- **Cookie lifetime.** The admin cookie lifetime went from 30 days to a year so the stamps can't disappear mid-trip.

## koma — the shooting mode (2026-09-16)

A private photography-planning layer over an existing itinerary, named for 齣
(*koma*), a single frame of film. Toggled from the camera mark in the
site header (the glass top bar it also lived in is gone); it replaces the itinerary tab's body with
`KomaView` and leaves logistics and weather alone.

**Private since 2026-11-11.** koma shipped auth-gated on 2026-09-16 and was
opened the same day ("hidden, not locked": public read policies, shots inside
the trip page, open GET and status PATCH). That put the whole shot plan in
every trip link, every part link and the anon key — Dez's shared links
included. Nathan closed it on 2026-11-11. Now:

- **Nothing koma is in a public page.** `getTripBySlug` does not load shots or
  carry lists; don't add them back, and don't add any koma field to a
  prerendered payload.
- **The owner's phone fetches them.** `lib/komaData.ts` (`useKomaData`) asks
  `GET /api/koma/shots?trip=` — the same pattern as `useVerdicts`. A 200 is
  cached in localStorage so koma opens offline; a 401 clears it. The cache is
  written only after a 200.
- **Every verb on `/api/koma/shots` needs the `koji_admin` cookie**, and so does
  `/api/koma/kml`. A status PATCH that gets a 401 stays in komaQueue until the
  cookie is back. `/koma`, `/koma/[slug]` and `/koma/notes` render per request
  and redirect to `/admin/login` without the cookie. Server code reads the koma
  tables with `supabaseAdmin()`; `lib/owner.ts` has `isOwner()`.
- **The koma tables have no public read policy** (dropped in
  `sql/2026-11-11-koma-private.sql`). Don't add one.
- **Entry** is Shoot in the owner switcher, or `/trips/<slug>#koma` on a
  signed-in phone; anyone else asking for `#koma` gets the itinerary. The
  shooting phone must be signed in (the cookie lasts a year).
- **Still public:** the `koma-refs` storage bucket of reference photos (links
  are unguessable, not locked). Making it private means signed URLs and a new
  offline cache for them; that's a separate change.

`KomaMark` keeps the long-press code (the roll page still uses it). If a
long-press ever returns, it must stay an icon: a long-press on text raises
iOS's Copy/Look Up callout and the gesture never reaches the handler.

**Big shots in the itinerary (2026-11-11).** A handful of shots per trip
(`koma_shots.in_itinerary`) show in the owner's koji itinerary as a two-line
copper footnote (`ShotNote`): name and arrow, then light window · lens ·
"area". Owner only — they come from `useKomaData`, never the page payload. A
shot shows on its main stop (`stop_id`, same day) only; one with no stop on its
day is a `TimedShot` row placed after the last planned stop that starts at or
before its `at_time`. "Got" goes grey with a ✓. A tap (or a `#koma-<id>` link)
opens `KomaShotCard` — the koma card over the itinerary; closing returns to the
same day. The light window is worked out by `lib/shotLight.ts` from `sunDay()`
for the shot's coordinates and its day's date; `light` is a fixed set (DB check
constraint) and no time is ever stored. After itinerary edits, check no big shot
lost its stop:
`select id, title from koma_shots k where in_itinerary and stop_id is null and id not in (98,104);`
(98 and 104 are placed by time on purpose.)

**Frames.** A shot is a named picture, not a location. `buildFrames` numbers a
day's shots 1..n in itinerary order: shots inherit their stop's `sort_order`,
and loose shots (`day_id` set, `stop_id` null) fall in at the end under
"Anywhere this day". A shot's time is `at_time` if set, else the parent stop's
`time_label` via `parseTimeLabel` (which handles koji's free-text labels —
"3:15pm", "Noon", bare "11:45").

**The sun chart is the centrepiece.** `lib/sun.ts` is NOAA's solar position
algorithm; `SunTrack` draws the day's real altitude curve with the golden band
(0–6°) and blue band (−6–0°) shaded, and the frames hung *below* the axis so
the curve is never obscured by its own data. Colliding chips are pushed apart
by an iterative relaxation pass while a tick and a slanted leader keep pointing
at the true time. The curve's shape is the information: a low flat arc means
raking light all day, a tall dome means an unusable middle.

Sun times need the location's UTC offset, which koji does not store.
`utcOffsetFor` gets it in **two steps, and the split matters**: Open-Meteo is
asked only for the IANA zone at the coordinate, and `zoneOffsetSec()` then
derives the offset for the trip's date from that zone with `Intl`. Do not put
the date back into the Open-Meteo call — it serves a rolling ~fortnight window
and anything outside it 400s. That bug shipped: every day of a trip a month out
fell through to the longitude fallback and rendered an hour early, golden hour
included, and would have corrected itself silently as the window rolled
forward. `sql/sun-audit.md` has the full account. The Intl step also gets DST
transitions inside a trip right, which a single offset never can.

This is a separate fetch from the weather code on purpose — don't couple koma
to `TripView`'s weather effect.

**Four marks sit on the curve** where it crosses each boundary: a half-sun
rising out of the horizon line at sunrise, the same sun gone under it at sunset,
and small filled dots in the band's own colour at the start of golden and the
end of blue. The footer labels carry the matching mark, so the association is by
shape — **no times are printed on the plot**, because the frame times are
already listed underneath and that is where the overload would be.

The half-discs are deliberate: a dot cannot say which way the sun was going, and
a sun with rays is about six pixels wide at the real render size. The three
evening marks also scale down together as they crowd (`squeeze`) — London leaves
17px between golden and sunset, Balboa 9px, because the sun sets more steeply at
33°N. Don't remove that; it is the difference between tight and overlapping.

**Colour.** koma swaps koji's brass for a copper sampled off a Sony E-mount
ring: `--k-copper #B83C01` (5.0:1 on parchment) with `#CF6A21` and `#FBB04F`
for fills and tints. Brass is 2.5:1, which is decorative-only contrast — koma's
labels are the first in koji that survive daylight. The scoped tokens live
under `.koma` in `globals.css`; **sun mode** is `.koma.sun`, which pushes every
role past 7:1 and also goes up a type size and weight, to 2px borders and solid
fills. Under glare a light and a dark UI lose contrast at about the same rate;
what helps is contrast and form, so there is deliberately no dark mode.

**Authoring is SQL**, like the rest of koji's content (see `sql/`). The route
supports POST/PATCH/DELETE and the app writes `status` from the field, but
there is no admin editor yet — `TripEditor` is untouched.

### Rolls (2026-09-16)

A **roll** is one outing's worth of frames — the word the UI already used, and
the pair to koma meaning *frame*. A roll either hangs off a koji trip day, or
stands alone in `koma_rolls` with its own `roll_date` and coordinates, which is
all `sunDay()` needs. A check constraint on `koma_shots` keeps every frame owned
by exactly one of `trip_id` or `roll_id` — never both, never neither.

`/koma` lists the standalone rolls; `/koma/[slug]` renders one. `KomaRollView`
reuses `KomaDay` by handing it a **synthetic stop-less Day** (negative id, so it
can never collide with a real `koji_days` row) and rewriting its shots to
`stop_id: null`, so they all fall into the loose group in sort order. Curve,
clock, sun mode and the frame sheet come along unchanged — don't fork them.

`KomaDay` is deliberately generic: it takes `eyebrow`, `heading`, `lat`, `lng`
rather than a trip and a day index, so both callers drive it the same way.

An undated roll draws today's curve at its own coordinates. The shape of the
light barely moves day to day, so it is honest enough to plan against; it just
will not place a now-line unless the date matches.

Entry is the same everywhere: long-press `KomaMark`. On the itineraries list
(`KomaHomeMark`) it routes to `/koma`; on a trip page it toggles the mode.

### The frame sheet (2026-09-17)

**Information first.** Sketch or photograph, title, lens, where to stand, then
the technical note. The sheet is read *before* the shot; the mark happens after,
often much later, so the reading order is not negotiable.

That put "Got it" at the foot of the content and below the fold on every frame,
so the action bar is **pinned** (`position: sticky; bottom: 0`, the dialog is a
flex column so it sits at the foot of a short sheet rather than floating).
Bottom-right, where the thumb is — the header was considered and rejected, top-
right being the hardest corner one-handed.

The bar carries the stepper, which used to be drawn twice. **Missed stays down
in the content on purpose**: it is the rarer mark and does not need to hold a
permanent 58px of a phone screen.

Rings on the list rows and a catch-up triage flow were both designed and
rejected — the list is cleaner without a second tap target, and no frame in the
app has ever been marked, so a triage flow would be built on no evidence. New
York in October is the first trip that will produce any. Revisit then, not
before.

### Writing a frame (2026-09-17)

**`tech_md` carries a setting only when it binds.** Three kinds exist and only
one belongs in the note:

- *Binding* — get it wrong and the frame is gone. Subject motion (1/500 on a
  walking figure; stabilisation does nothing for it), minimum focus (0.26m),
  a venue rule (no tripod at St Paul's, the Abbey, Warner Bros), a focal the
  space forces (40mm in the Great Hall), or an exposure the meter reliably gets
  wrong in a known direction (+1 EV on pale stone). **Bold, first, and stated
  as its consequence** — "1/500 minimum. Anything slower and the head blurs."
- *A starting point* — f/5.6, ISO 3200. You would have landed there anyway and
  will move off it the moment you see a histogram. **Leave it out.**
- *The choice is the picture* — 1/500 versus 1/15 at the mill wheel. That is not
  a setting, it is which photograph you are taking. It goes in the sentence.

26 of 63 frames have a binding line; 37 are prose only. An earlier sweep put a
settings line on about 45 and most of them were noise.

**A binding line names the control, not just the number** (2026-09-17). The
camera now runs aperture priority with Auto ISO, a 1/250 shutter floor, two
zebra presets and focus on the thumb, so "1/500 minimum" no longer tells you
what to touch — it could mean raise the floor or leave A mode entirely, and
those are different actions. Frames say **"Floor to 1/500, and hold AF-ON"**.
The mill wheel says the slow version needs manual, because aperture priority
only gives a floor and will run faster whenever there is light.

Nine frames carry a pivot: six raise the floor for a moving subject, two switch
to the skin zebra because a face is the subject and the meter will get it wrong,
one needs manual. The other fifty-six do not, and the rule below still governs —
a pivot is a binding setting, so it earns a line only where the default setup
would produce a failed frame.

**Never repeat the focal length.** The lens chip above the note already reads
"70-200mm @ 135-200". Say a focal only when you are arguing about it.

**Directional claims get derived, not asserted.** "Port side heading west" was
wrong — St Paul's is on the north bank and the boat runs west, so it is
starboard at every point of the run. The Shard only stacks behind Tower Bridge
from downriver (15° apart west of Southwark, 3–5° at Limehouse). A New York stop
claimed the sun goes down the cross-streets at 5pm; it is 40–50° off, and that
alignment is Manhattanhenge in late May and mid-July. Compute the bearing from
coordinates and **validate the method against a known answer first** — the
azimuth formula used here was inverted until it was checked against the NYC
summer-solstice sunset (302°) and the real Manhattanhenge dates.

The Balboa Park roll failed the same way a third time and it is worth the
specifics, because the sentence read perfectly: *"the walk runs east to west, so
the low sun is behind you for the last shot instead of in your face."* Walking
west puts the sun **in front of you**, and the California Tower frame inherited
the error — "sun behind you, the tile goes warm and fully lit" when the standing
point bears 289° and the sun sits at 266°, 23° off axis, with the camera-facing
side in shade for all of golden hour. The rule of thumb is one subtraction:
**under 45° between your look-bearing and the sun's azimuth means you are
shooting into it, over 135° means it is behind you.**

Two things make that check trustworthy. Derive the *subject's* bearing from real
coordinates — OSM's Overpass API gives a named feature's centre, and its way
geometry gives a street's true bearing (El Prado is 269.6°, not "roughly
east-west"). And **validate the azimuth formula before using it**: NOAA's
`acos` form needs `(a + 180) mod 360` in the afternoon and `(540 - a) mod 360`
otherwise, and without them NYC's solstice sunset comes out 237° instead of
302° — mirrored, wrong by 65°, and still a plausible-looking westerly. Check it
against a known answer and a known *date* (Manhattanhenge, solved for the sun's
centre at +0.5° because the horizon there is the Jersey skyline). A method can
be internally consistent, symmetric about the solstice, and five days wrong.
`sql/sun-audit.md` carries the full working.

### Sun direction, and the bearing column (2026-09-19)

Every content error two review passes found was a **direction, not a time**:
port versus starboard on the Thames, Manhattanhenge in October, the California
Tower called front-lit with the sun behind it. Prose keeps getting this wrong
because it is easy to picture wrongly. A subtraction does not.

`solarPosition` returns azimuth beside altitude and `solarAltitude` calls
through it, so there is one copy of the NOAA maths. **The quadrant correction
is the whole formula** — `(a + 180) % 360` in the afternoon, `(540 - a) % 360`
otherwise. Without it the answer is mirrored about the meridian: New York's
solstice sunset comes out 237° instead of 302°, wrong by 65° and still a
plausible-looking westerly. Verified in production against a hand calculation:
Plaza de Panama at 6:20pm prints "22° to your left", matching 267.4° − 289°.

`sunRelation(bearing, azimuth)` gives the sentence — into the sun, side light
from a named side, behind a named shoulder — with the consequence attached. The
sheet prints it only while the sun is above the horizon.

**`koma_shots.bearing` is nullable and mostly null: six of 65.** A bearing is
authored only where the standing point and the subject are both real places
with real coordinates — four at Balboa from OSM feature centres and the El
Prado way geometry, one at Cuyamaca, one on the Thames. London is not
authorable: nobody has stood in those places, and a guessed bearing prints a
confident wrong sentence, which is the failure the column exists to prevent.
The review asked for twenty; twenty would have meant fourteen guesses.

### The standing point, and why panos are gated (2026-09-19)

`koma_shots` carries `lat`/`lng` for the **standing point, not the venue**. The
scout link used to be a hand-written Maps search for a place name, and several
frames shared one — five pointed at Warner Bros, three at Tower Bridge. On a
frame whose content is *which corner of a 3km common*, that is two kilometres
of slop sitting on top of prose that already knew the answer. The link is now
derived from the coordinate, so it cannot drift from the prose the way 46
hand-written URLs did.

**Derive distances from the relation polygon, never a bounding box.** A
Nominatim bbox put Minchinhampton Common's nearest edge 1.09km from the hotel;
the actual boundary geometry puts it at 388m, and a frame note had already
shipped telling him to leave fifteen minutes early for a six-minute walk. That
is twice a bbox has produced a wrong distance. Fetch the way or relation
geometry and measure to the nearest vertex.

**This reverses the earlier decision not to ship Street View links.** That
decision was right on its premise — an invented viewpoint is worse than none —
and what makes the reversal defensible is that a pano link now ships only after
somebody loaded it and saw the right place. `pano_ok` records the check (null =
never looked, false = looked and there is no coverage) and `pano_id` pins the
exact panorama that was confirmed, passed as `pano=<id>` with `viewpoint`
alongside so a retired pano still lands nearby.

The gate is not optional, because **the Maps deep link does not fail closed**.
Given a coordinate with no coverage it does not show nothing — it silently
snaps to the nearest user photosphere. Of eight bearings checked, four had no
coverage: the Blue Bridge in St James's Park, the Wolfe statue at Greenwich,
the Tower Bridge span and Minchinhampton Common. The bridge resolved to **The
O2, six kilometres east**; the Wolfe statue to a 2018 phone upload titled
`TEST.JPG00000`. Both look authoritative and neither is the place.

One thing that is *not* a fact worth recording: PostgREST serialises `numeric`
as a JSON number, so coordinates arrive as numbers on the app's path. Direct pg
drivers hand back strings, which is what a SQL console will show you. The
`Number()` coercion in KomaView is cheap insurance, not a workaround for the
app's actual behaviour.

### Frames to Google Maps (2026-11-09)

`GET /api/koma/kml?trip=<slug>` returns the trip's frames as KML for Google My
Maps (Import at mymaps.google.com; the map then shows in the Maps app under
Saved → Maps). Field report from England: the frame sheet went mostly unused
because finding the spot meant leaving koji for Maps and coming back for the
direction; on Japan 2025 plain saved pins in Google Maps got used. So the pins
go where navigation already happens. Only frames with a standing point are
exported, one folder per day, coloured by priority; skipped frames are left
out. Public like the shots themselves.

### Near me, and the frame as an idea (2026-11-09)

The other half of the England field report: a frame is an idea for a trip
that is for fun first, not a step in a shot list. koma opens on **Near me**
during a trip (`KomaNearby`): every frame with a standing point, closest
first, grouped walkable (≤1.6km) / a short ride (≤8km) / elsewhere, with a
north-up arrow, distance and walk time. **Light is a label on the row, not
the sort order** — "golden 4:30pm", "blue now", filled copper when the light
is here or within the hour. Morning or evening comes from the frame's
`at_time`; without that a dusk frame read "blue 6:09am" before dawn.
`light` is typed as an enum but later trips wrote prose ("golden 5:23-5:57",
"sunset 5:58, blue till 6:23"), so `lightKind` reads the kind out of the text.

Location is asked for by a tap the first time (iOS will not re-prompt after a
refusal) and is watched only while the list is mounted; `koma:loc` remembers
the grant. Without it the view shows today's frames by time. By day is the
plan and stays one tap away; the choice sticks in `koma:view`.

The sheet became the idea card: picture, title, one sentence (`subtitle`, else
the first sentence of `position_md`), light / lens / face, and a pinned bar of
**Open spot in Maps** + Got it. Everything else — the full where-to-stand,
coordinates, Street View, technical, notes, the itinerary stop, Missed — is
under More. The stepper moved to the header. Nathan keeps his own Google Maps
list of photo spots, so the Maps button is the bridge and the KML export
stays unadvertised.

### Areas, not a shot list (2026-11-09)

Nathan is a casual photographer on a trip for fun: "go walk around nearby and
see what shots pop up" beats a pinned frame for most places. So `koma_shots`
has `kind` ('spot' | 'area'). **An area** is a neighbourhood: lat/lng is its
middle (from OSM, same rule as standing points), `radius_m` its reach,
`look_md` three or four "- thing to look for — how to get it" lines,
`subtitle` why it is worth the walk, `light`/`lens` read as Best/Bring, and
`bearing` stays null. **A spot** stays only where the exact spot is the photo
(a viewpoint, a ferry crossing, a lantern lined up with its reflection).

Near me measures an area to its edge. Standing inside one opens it at the
top as the dark "You're in…" card with its first three prompts; areas and
spots share the list below. The area card lists the spots inside its radius,
and a spot opened from there closes back to the area. Maps opens the
middle, and Got it reads "Been". Write new trips mostly as 2–4 areas per
city, and put his own Google Maps pins inside them as prompts ("your pin")
rather than duplicating them as spots.

### Cloud, and absent meaning absent (2026-09-19)

The day card carries a forecast flag off the daily WMO code the trip page
already fetches. The hourly strip along the curve was scoped and deferred: it
needs a new `hourly=cloud_cover` parameter and a new data path, and the claim
that "the fetch already exists" was only half true — the existing hourly field
is humidity, averaged into a daily mean.

**A missing forecast renders as nothing, never as "clear".** Open-Meteo's
window is about sixteen days; England at twenty-six days out returns an empty
set. Rendering that as good weather would be the UTC-offset bug again — a
plausible number nobody checked, self-correcting silently as the window rolls
forward.

### Sketches (2026-09-16)

`KomaSketch` draws a composition diagram from a short spec. The rule, learned by
breaking it: **two different pictures must never get the same drawing.** The
first version had one `macro` bullseye standing in for a rose, a pair of hands,
a seam of rivets and moving water, and one `subject` person-glyph standing in
for cattle, a deer, a tree and a plume of steam. Nathan's report was that it was
"not always clear the shot I want to get", and he was right: the diagram said
"round thing, centred" or "a person", neither of which was true.

The archetype set is now grouped by what the picture *is*, and `subject` takes a
typed glyph (`person|group|animal|bird|tree|plume`) plus an optional `near` for
a subject that fills the frame rather than sits small in it — a raven at 200mm
and a figure three blocks away are opposite instructions.

Every archetype annotates itself in-frame; the caption underneath is a reminder,
not the explanation. The caption gets its own band at y=362 because text printed
over the drawing is unreadable, which is half of what "unclear" meant.

Orientation is the **last argument**, `v` or `h` — not a `;v` flag, because
everything after the first semicolon is the caption and a flag there is
swallowed by it. A portrait frame draws at 2:3 and the body scales uniformly
inside it. Five frames say "vertical" in their notes and used to draw square.

The archetype's own advice only shows when a frame has **no caption**. A tree
frame was carrying a generic slogan, a frame-specific note and a caption —
three lines of text over one drawing. `Slogan` is suppressed; `Note` (a
structural label: a band name, "sky", "dark") always draws.

If a frame does not fit an archetype, **add one** rather than borrowing the
nearest. `fill` was an eight-way share and did not survive scrutiny: it stood for
lichen, a crate, a prop, a mosaic and a pair of hands. It is now `fill:texture`
and `fill:object`, and three of those frames moved to kinds of their own —
`flow` (shutter speed *is* the subject, so the frame is split frozen/smeared),
`shadows` (light on a floor, the window out of frame) and `subject:hands`.

### The reference shelf (2026-09-16)

`koma_notes` + `/koma/notes`. Frames answer *what is the picture*; notes answer
*how does this behave*. They hang off no trip and no roll on purpose — the
shutter speed for a moving subject is the same in Balboa Park and in
Bourton-on-the-Water, and pinning it to an outing means rewriting it for the
next one. Seeded with street, food, close focus, movement and light.

**Everything is on one page**, not a list that navigates to a detail. It is read
in the field, where a second request may not resolve and where the service
worker can only cache what has been fetched — one page is one thing to have
cached. And it is read by scanning for a number, so the browser's own find beats
a menu of links.

`body_md` goes through **`renderBlockMd`**, so headings, lists and GFM tables
work. This is the opposite of `koma_shots` and `koma_rolls`, which are
`parseInline` and need literal `<br><br>` for a paragraph break — `\n\n` there
collapses silently and looks fine in the database. Both of those bit once.

### The index as film (2026-09-17)

`/koma` was the weakest screen in the app: plain cream cards with a copper rule,
next to an itineraries page built from deep themed blocks. Each roll is now **a
frame of film** — warm base (`#17150F`), perforated top and bottom, with the
got/planned count in the corner a frame counter occupies.

Film rather than borrowing the trip themes, because those colours belong to
*trips*. A standalone roll has no `header_theme`, so half the list would have had
to invent one, and the two screens would then have read as the same thing twice.

Two details are load-bearing. **The perforations are `var(--bg)`**, so they are
punched through to the page rather than painted cream onto the card; that is what
makes them read as holes. And **the hole rhythm has to come from the gradient's
own axis** — a `to bottom` ramp tiled with `background-size` fills the full width
of every tile, which shipped a solid stripe along each edge on the first attempt.
`repeating-linear-gradient(to right, …)` clipped to a 5px strip is the fix.

The reference shelf carries the same edge turned ninety degrees, at 10px down the
left of each note, and **deliberately stays on parchment**. That page is
long-form reading at a table; a dark ground would cost more legibility than it
buys character.

The meta row drops the day count when the date is a range — "Oct 9-11 · 3 days"
restated itself and was what wrapped three of four cards onto a second line. It
stays for a single-day roll, where it is the only duration given.

### Working offline (2026-09-16)

koma is used on a phone, one-handed, in places with no bars. Three things had
to change before that was true rather than claimed.

**`at_time` goes through `parseClock`, never `parseTimeLabel`.** The label
parser guesses at koji's free-text stop times and pushes a bare hour under 7
into the afternoon — right for "5:15" on a travel day, and it hung the Cuyamaca
roll's 06:30 and 06:55 dawn frames at 18:30 and 18:55. `parseClock` is strict
and returns null rather than a plausible number, and a check constraint on
`koma_shots.at_time` keeps the 24-hour convention out of the realm of habit.

**Status writes go through `lib/komaQueue.ts`, not straight to `fetch`.** The
tap updates state, lands in a localStorage queue, and the queue drains on
reconnect and on visibility change. `usePendingStatus()` renders the queued
status *over* what the page was served with, so a reload before the queue
drains still shows what you marked. Do not "simplify" this back to an awaited
fetch: the old version only moved state on `res.ok`, which on the Tube meant
the button did nothing at all.

**The offset says which of three sources answered it.** First the stored `tz`
on the day, trip or roll — the zone at a coordinate never changes, so it lives
in the database and ships in the page HTML: no request, right offline, right
from six thousand miles away, right across the BST boundary inside the trip.
Failing that, Open-Meteo. Failing that, the phone's own zone when it is within
90 minutes of solar time for that longitude (right when you are standing in the
place, correctly refused when you are not). Failing that, longitude. `OffsetSource` is returned rather than swallowed and
the chart prints a ⚑ whenever it is a guess. The negative cache has a TTL —
the first version cached a failure forever, so one dead spot poisoned the
session — and the in-flight promise is shared, so eleven `KomaDay`s make one
request.

Reference photographs are cross-origin (Supabase storage) and the service
worker skipped every cross-origin request, so the nine interiors were broken
squares offline. `sw.js` now cache-firsts the `koma-refs` bucket, matched on
host *and* path, and caches opaque responses explicitly — an `<img>` to another
origin is no-cors, so `res.ok` is false even on success. The rows load their
references eagerly for the same reason: the worker can only cache what was
fetched, and lazy loading made a photograph's survival depend on whether you
had scrolled past its row while online.

### The carry (2026-09-16)

"Carry today" used to be read off the day's planned frames, which is backwards.
The frame list is what got written down, not what the day is: the Warner Bros
day had one frame on it and the card said `40mm`, on a day that wants all three
lenses; the Tower/Borough day's five frames are all 70-200, so it said to bring
only the zoom on a day that includes St Paul's interior.

`koma_carry` holds a written call — `lenses[]` in carry order plus `body_md`
arguing it — one row per `day_id` *or* `roll_id`, same check constraint as
`koma_shots`. When a row exists it wins; otherwise the derived list still shows
and **labels itself as derived**, so a day nobody has thought about cannot pass
for a decision.

Total weight comes from `lensWeight()` in `LensMark`, never from the database —
it cannot drift from the list that way. `fmtWeight` switches to kilos at 1000g,
which is the point: "all three" and "leave the zoom at the flat" read
identically until you see 1.34kg against 544g.

The notes are the one place in koji that uses `renderBlockMd`. `renderMd` is
`parseInline` on purpose — koji's bodies are single paragraphs that space
themselves with `<br><br>` — and a carry note run through it comes out as one
line with literal `- ` in it. They also need `.koma-carry-md`: `.body-content`
assumes paper, and its green links and ink-black bold both vanish on the dark
card.

### Prerendering (2026-09-16)

`/trips/[slug]` and `/koma/[slug]` need `generateStaticParams` or they are not
prerendered at all — a dynamic segment without it cannot be, so the
`export const revalidate = 60` sitting above them did nothing and every load
ran five sequential Supabase queries with `no-store` and no cached fallback.
Both slug lists swallow errors and return `[]`: a Supabase blip during a build
should degrade to on-demand rendering, not fail the deploy. `dynamicParams`
stays default so a slug added after a build still renders on request.

60 seconds was chosen, not inherited: on the trip a static page from the edge
on a bad connection beats second-fresh data, and a SQL edit during planning can
wait a minute.

## Trip page shell (2026-09-16)

Nothing floats over the trip page. A fixed glass top bar and a floating tab
capsule were both tried and removed on 2026-09-16: on a text-heavy page three
layers rode along with the reader. The three tabs (`HeroTabs`) are pills
inside the dark hero card at the top; Logistics and Weather are reference
pages reached by scrolling up. Glass (`.glass` in `globals.css`) is now used
only for the day headers.

Each day `<section>` has a glass header that is `position: sticky` under the
status bar. The scroll tracker in `TripView` decides which section is in view
and whether its header has pinned (its offset inside the section exceeds
`DAY_HEADER_MARGIN`); a pinned header folds to one line (date, day number or
"today", subtitle, weather) and tapping it drops the `DayRail` out beneath it.
Picking a day scrolls there (`scrollIntoView`, honouring the section's
`scroll-margin-top`) and folds the rail away; so does any change of pinned day.
During the trip, a folded header for any day other than today carries a brass
"today" chip that jumps there.

**Folding must never change layout height** (2026-10-08, redone 2026-10-11).
It used to: a folded header was ~40px shorter, so at a day boundary the
outgoing header unfolded, pushed the next section down past the tracker's 80px
line, the outgoing day became current again and folded, and the two chased
each other every frame (the "flutter"). The first fix measured the unfolded
height with a `useLayoutEffect` + `ResizeObserver` and padded the stops by the
difference — a layout change, a forced re-measure and a second render on every
fold, mid-scroll, and no compensation at all for a day that mounted already
folded. It still hitched. Now the sticky box in `DayBlock` is a grid with both
header variants in the same cell, toggled with `visibility`: the box is always
the full header's height and folding is a paint change only. The rail hangs
below the folded card with `position: absolute` for the same reason. Nothing
inside that box may change height on scroll. The day before the current one
also stays folded (`leavingDay`) until its section has scrolled off, judged by
the section's rect, not the header's. To check: scroll to each boundary, stop,
and confirm the next section's top is identical across 10+ animation frames.

**Scrolling must not re-render the trip** (2026-11-15). The tracker's output
(day in view, pinned and leaving headers, rail open) is a small store
(`createDayScroll` / `useDayScroll` in `TripView.tsx`), not state on `TripView`.
Each `DayBlock` subscribes to its own two booleans and the two rails
(`LiveDayRail`) to the active day, so crossing a boundary re-renders two days,
not all of them (Japan at 4x CPU: 46 ms to 7 ms; a rail tap 230 ms to ~65 ms).
Don't put these back into `useState` on `TripView`, and don't pass them down as
props. `React.memo` on `DayBlock` would not do it, because its callbacks are
fresh closures on every `TripView` render.

Day awareness: `todayIdx` is computed on the client by `todayIndex` in
`lib/now.ts` (2026-11-21): each day is judged in its own zone (`day.tz`, else
`trip.tz`), so a flight day on LA time and a landing day on Tokyo time can both
match for a few hours; the one whose zone has the phone's current offset wins
(the phone flips on landing), then the phone's own date, then the earlier day.
It used to be the phone's local date against `dateForDay`.

**The Now card** (`NowCard.tsx`, ink since 2026-11-21; Nathan chose ink over the
brass tint, which read brown). It shows only on today, while a timed stop is
still ahead (`nowState`; untimed stops, "late", "pick a showtime" and un-added
maybes never count), and is gone once the day's timed stops are done. Buttons:
Directions (`stopDirections`, the same link the stop card uses; none for
travel legs) and Ticket for a journey ticket. "Leave by" comes from
`leaveBy` in `lib/tripAlerts.ts`, the same parse as the push alert. Timed stops
behind the one under way fold to one grey line (`FoldedStop`, tap to open);
untimed ones there just fade. During the trip the page opens scrolled to today
(unless the URL carries `#logistics`, `#weather`, `#day-N` or `#stop-N`), and
the day chip and header are marked in brass. The hero's `DayRail` is where day
jumping lives from the top of the page.
Each `DayRail` day is a 44px-tall button around the 34px pill it always drew
(`.day-pill`; `.day-rail`'s -5px margin takes the extra back, so nothing
moves), named "Day 7, Sat Feb 13, today" (a planner rail, which hides dates,
"Day 7"). In the hero's stays strip, a place the trip sleeps in twice gets a
small italic second line from `koji_stays.area` (`stayQualifier`,
`sql/2026-12-13-koji-stay-area.sql`), only when every stay of that place has
an area and they aren't all the same: Mom's 70th's London "Lancaster Gate" /
"Whitehall", Japan 2026's Tokyo "Takadanobaba" / "Ebisu" / "Shinjuku". Osaka,
Rome and Hong Kong have no area on purpose and render as before. It is not
derived from the hotel name (tried 2026-12-13: five-line tiles). 12px,
wrapping at spaces; it shrinks only when its longest word would not fit the
tile (`.stay-q`, `--aw`), never under 10.5px, then breaks the word. With a
second line in the strip, tiles are flex columns with the nights line at the
foot (one baseline per row). Strips with none keep the plain grid.

**Nothing above the itinerary may pop in** (2026-11-15). The weather pill and
the alerts note are only known after the page runs, and used to push the
itinerary down 50-120px (layout shift 0.08). Now the weather shimmer is in the
server HTML (`weatherLoading` starts true under the effect's own condition) and
both hold space: `lib/hold.ts` records how tall each came out on this phone per
trip page, and an inline script in `layout.tsx` (`HOLD_SCRIPT`, before first
paint) sets `--koji-wx-h` / `--koji-alerts-h` for the placeholders. A phone
that didn't show the note holds nothing. Keep the script in `<head>` and keep
`suppressHydrationWarning` on `<html>` (the script writes its style).

`viewport-fit: cover` in `layout.tsx` stays (safe-area insets pad the header
and the bottom of the page), and `html` carries an explicit background and
`color-scheme: light` because Safari tints its toolbar from it.

A hidden tab re-fetches on wake after 10 minutes via `router.refresh()`.

Layout bar (2026-12-01, same as `/japan`): no sideways scroll, no cut-off
text, no word alone on a last line, at 320, 393 and 1300 px. At 393 px and
200% zoom (a 197 px layout viewport) nothing scrolls sideways either: under
260 px the one-line shapes wrap or stack (the `max-width: 259px` block at the
end of `globals.css`: hero tabs, weather pill, ticket ends, day header,
owner pill and sheet, koma frames). `.body-content` is `text-wrap: pretty`
and `renderMd` puts the last two words of each paragraph in a `.tie` span;
short labels go through `tieLabel()` (`src/lib/textFit.ts`); both hold only
from 300 px up, so at 200% a pair never overflows. The hero stay tiles and
the Say it romaji are sized from their longest word (`longestWordEm()`)
instead of ellipsizing. Japanese lines on the driver and Say it cards use
`line-break: strict`, plus `word-break: keep-all` when the text has spaces
(a hotel name breaks only at its spaces); addresses keep their numbers whole.

`sql/` holds dated records of content edits applied live through the Supabase
connection, like dashi's root `.sql` files. Read them, don't run them.

## Editing itinerary content from a cloud session

Trip content lives in Supabase, not in this repo, so a cloud session (phone, no laptop) edits it the same way a local one does: through the claude.ai Supabase connector, project `lrbmtcyhqzuyczovajnj` (Kura). The skills in `.claude/skills/` (`itinerary-builder`, `koji-export`) carry the formatting rules.

- **Apply edits directly** with `execute_sql`, wrapped in one `DO $koji$ ... $koji$;` block, then run a read-back query and report what changed. `koji-export` describes a paste-it-yourself `.sql` flow; for edits to an existing trip, skip that and apply live.
- **Look rows up by slug and `sort_order`**, never by hardcoded id. Read a day's stops before changing them; other sessions edit the same rows.
- **Read the trip's `koji_logistics` rows first.** They hold what isn't in the stops: must-do items that must never be cut or squeezed, what is booked and what still needs booking, and group notes. Keep them in step with any change to the stops.
- **Never mark anything as booked** unless the user says it is.
- Links in `body_md` and `value_md` are Google Maps search links only.

## Dinner votes (2026-10-08)

A one-off page per trip at `/trips/[slug]/dinners`, deliberately kept out of the
itinerary. Every stop with rows in `koji_dinner_options` appears there as a
dinner to vote on; the itinerary itself is unchanged.

- **Tables.** `koji_dinner_options` (per stop: name, menu link, why, food,
  getting there, booking URL or phone, `walk_in`, `source` family/claude,
  `status` option/held/booked) and `koji_dinner_votes` (one row per voter per
  stop per `round`). `koji_trips.voters` is the list of names that can vote.
- **No logins,** like koma's frame status: a phone picks a name once
  (localStorage) and `/api/votes` checks the name is on the trip, the option
  is on the stop and the dinner is not booked. Booking state (`status`) is set
  by hand in SQL or from chat, never from the page.
- **Ties go to a runoff** (`lib/dinnerRounds.ts`, shared by route and page):
  once everyone has voted in a round, a tie at the top opens the next round
  with only the tied options and closes the earlier rounds.
- **Weights.** `koji_trips.vote_weights` (e.g. `{"Mom": 1.5}`) feeds the same
  tally. 1.5 lets the guest of honour win a 2-2 split she is in, or a fully
  split vote, without ever outvoting two people who agree; results show
  headcounts and label a weight-decided night "Mom's tiebreak".
- **Choosers.** `koji_trips.dinner_choosers` (`{"<stop id>": "Mom"}`) makes a
  dinner one person's call: everyone browses the options, only the chooser
  gets Choose buttons, and the route refuses anyone else. Used for the
  birthday dinner.
- **Family picks first.** `source = 'family'` options lead; Claude's ideas show
  below as quieter dashed cards, never hidden.
- Once a dinner is decided and booked, write it into the itinerary stop by hand.

## Booking windows (2026-11-10)

`/admin/bookings` is an owner-only list of every reservation and ticket per
trip: when booking opens (date, optional time, IANA zone), how far out, a
Google Maps search link plus an optional official booking link, a status and
notes. koji only tracks and reminds — it never books or pays for anything, and
the table never holds confirmation or seat numbers.

- **Table.** `koji_bookings` (`sql/2026-11-10-koji-bookings.sql`), RLS on and
  **no policies**, same as verdicts. Only `/api/admin/bookings` (admin cookie)
  and the calendar feed read it. It is separate from the public
  `column_key = 'book'` logistics rows, which stay free-text on the trip page.
- **Status.** Stored `not_open | open | booked | skipped`. A `not_open` row
  whose opening has passed *shows* as open (`effectiveStatus` in
  `lib/bookings.ts`), so nothing needs flipping at 10:00 JST. Opening instants
  come from `zonedToUtc` (Intl, two passes for DST).
- **Board (redesigned 2026-11-10, Nathan's pick: A's header + B's timeline).**
  A hero in the trip's own `--trip-<theme>` colours (ink when the list spans
  several trips) with three counts (open now / opening / deadlines) and a To
  book / Booked / All capsule. Below it a timeline: Open now, then one heading
  per month of `opens_on`, then No date yet, with a dot per booking coloured by
  kind (restaurant amber, train/flight navy, ticket/tour emerald, hotel brass,
  deadline pink). Tapping a row opens notes, Maps / Book / Edit and the status
  switch in place. One 720px column at every width (the old ≥1000px table is
  gone). Countdown, sections and "your time" render client-side only, because
  the server runs in UTC.
- **Home page (same day, redesigned 2026-11-15 as "C2").** The next trip is
  a hero card: countdown (or "day N of M" while on it), its stays as a
  two-column list in travel order (down the left, then down the right; an odd
  count leaves the extra on the left), each name in its `STAY_PALETTE` colour
  (`lib/stayColors.ts`, shared with the client `Stays.tsx`; light variant on
  a dark card, ink on a light one) with its nights small at the column's
  right. The list alone nudges each name toward white on a dark card (toward
  ink on a light one) by the least that reaches 4.5:1 on that card, capped at
  30% (`readableOn` / `NAME_MIX_CAP` in `lib/stayColors.ts`); at 45% the
  cobalt names washed out to near-white. Cobalt can't reach 4.5 under the cap
  (3.2–3.7:1). The palette, the bar and the trip page keep the raw colours.
  A bar of the stays, one segment per stay as wide as its nights, runs
  flush along the card's bottom edge. One mono line above it reads "N nights
  · N stays", and for the owner "N to book" with an amber dot
  (`OpenBookingsChip`, asks `/api/admin/bookings` only when `verdicts:owner`
  is set; it's a span, not a link, because it sits inside the card's link).
  No chips, no dots. Past trips are a two-column tile grid; an odd count
  makes the last tile full width. At ≥900px the hero and past grid sit side
  by side. The owner's way out is three small links (Bookings, Rolls, Admin)
  on the koji mark's line (`OwnerLinks`), not the segmented `OwnerNav`, which
  stays on `/admin` and `/admin/bookings`. They sit in a line box the 32px
  mark already sets, so appearing after hydration shifts nothing.
- **Later trips abroad get the big card too (2026-11-15).** `TripCard` in
  `page.tsx` draws both. Abroad means the trip's `tz` is not a US zone
  (`isAbroad`, a list of US zones, not an `America/` prefix, so Mexico City
  and Toronto count as abroad). A later card is one step down: the dates
  alone in the eyebrow (no "Next trip"), a smaller title, and a quiet count
  that turns to months past eight weeks out. Domestic later trips stay tiles;
  later trips keep date order, so a domestic trip between two abroad ones
  sits between their cards. The bookings chip counts only that card's trip
  (`byTrip` from `/api/admin/bookings`, one request shared by every card).
- **Reminders = a calendar feed**, not push or email (Nathan's pick).
  `GET /api/bookings/ics?k=<token>` — one event per unbooked window (timed
  windows alarm the day before, 15 min before and at opening; all-day ones at
  9am the day before and the day of) plus a Sunday "N still to book" event for
  everything open and unbooked. Booked/skipped drop out on the next refresh.
  The token is an HMAC of `ADMIN_PASSWORD` (`lib/bookingsFeed.ts`), so there is
  no extra env var and changing the password rotates the subscription URL. On
  a Mac, subscribing must untick "Remove: Alerts" or the alarms are dropped.
- **Deadlines.** `window_type = 'deadline'` reuses `opens_on`/`opens_time` as an
  act-by date (free-cancellation cut-offs, go/no-go calls). The statuses read
  To do / Overdue / Done / Skip, and the feed alarms 3 days before and on the
  day. Japan 2027's rows are in `sql/2026-11-10-japan-2027-bookings.sql`.

## Before you go notes and their bookings (2026-12-10)

The owner's "Before you go" notes (`koji_stop_prep`, RLS on and no policies,
`sql/2026-11-12-stop-prep.sql`) show on stop cards in Plan mode, read through
`/api/prep` (owner cookie) by `lib/stopPrep.ts` and drawn by `PrepStub.tsx`
(until 2026-12-10 an amber strip with a checkbox, `PrepStrip.tsx`, gone). Most
of them were "book this", which left a note nagging after the booking was
made, and no way from the card to the booking.

- **A note can name its booking.** `koji_stop_prep.booking_id` (nullable, `on
  delete set null`; `sql/2026-12-10-koji-prep-booking.sql`). `/api/prep` GET
  returns each note with `booking_id` and `booking_status` (that booking's
  `effectiveStatus`). A note whose booking is booked or skipped is off the
  card, the same as a ticked one (`prepDone`); its row stays. Notes with no
  booking behave as before. If the bookings read fails the notes still show.
- **Nothing says "only you".** It only ever shows for Nathan, so it never
  says so. A note with a booking gets "Booking details →" (in the opened
  stub since 2026-12-10), to the board.
- **The board is addressable.** `/admin/bookings#b-<id>` opens the board on
  that row, expanded and scrolled to the top, switching To book / Booked
  and the trip chip when the row would otherwise be filtered out. Read after
  mount and on `hashchange`.
- **The owner's reserved corner is a link.** The same GET also returns
  `bookings: [{ stop_id, id, status }]` for the trip's stops (the bookings
  `getReservedFlags` counts: not train, flight or hotel, not skipped). TripView
  turns them into a stop → booking map (`BookingLinkProvider` in
  `Reserved.tsx`; the first booking still to book, else the first) only when
  `verdicts.owner`, and the corner and the check-in chip become `<a>`s to the
  board with a larger invisible hit area. Everyone else keeps the plain span.
  The corners themselves still come from the server flags, so nothing shifts
  when the links arrive, and the public `reserved` shape stays flags only.
- **Cache.** Notes stay cached as an array under `koji:prep:<trip>` (rows
  cached before this have no booking fields and show as before); the booking
  ids sit under their own `koji:prep-bookings:<trip>`, the list's bookings
  under `koji:prep-todo:<trip>`. A 401 clears all three.

### Kinds, the stub and the list (2026-12-10)

Mockup `koji-prep-desk-deadlines-2026-12-10.html`, screens 1a-1c.
`sql/2026-12-10-koji-prep-kinds.sql` added `kind` (`book` amber "To book",
`check` blue "To recheck", `ask` violet "On the trip"; null reads as
`check`), `title` (the bold line; null: the note's first sentence),
`due_on`, `due_label` (the "when" words; null: `due_on` formatted) and
`surface_stop_id` (an `ask` note's second card, usually that day's
check-in, so the job shows where it gets done). Words, colours, the phone
and site-name parsing and the grouping are in `lib/prepItems.ts`.

- **The stub** (`PrepStub.tsx`) is a tear-off at the card's foot: dashed tear
  line, a punched notch each end, a 7% tint of the kind. It measures its
  card (`closest('article')`) and takes the padding back with negative
  margins, so the same footer works in a stop card, a journey ticket and the
  check-in card; it must stay **last** in the footer. Not inside a card (a
  maybe) it is a small card of its own. Tapped, it opens the note, a solid
  button to the booking's `booking_url` named by its site ("TableCheck ↗",
  else "Book online ↗"), "Call <number>" for the first Japanese number in
  the note (`tel:+81…`), "Booking details →", and **Mark booked** (a
  "Booked? Yes / No" step first) or **Done** for a note with no booking.
- **Mark booked** PATCHes `/api/admin/bookings?id=` with `{ status:
  'booked' }`: the stub goes and the corner turns Reserved at once
  (`liveFlags` over the server's flags), and both come back with "Not
  saved" if the save fails. Done is the old tick (`PATCH /api/prep`).
- **The list** (`PrepList.tsx`): a pill at the top of the itinerary, owner,
  Plan mode, not on a past or finished trip ("1 now · 14 later ›", the dot
  the notes' amber `#B7791F` while anything is due now, and the Now heading
  and its dates the deep amber `#8A5A12`: cinnabar is for fixed deadlines
  only, 2026-12-10), raising a sheet (`useSheetDismiss`,
  the owner sheet's classes). Rows are every open note plus every unbooked
  booking of the trip no open note points at (`todo` in the GET). Groups:
  Now (due today or earlier, or the booking open), each month of the due
  date, On the trip (`ask`, or due inside the trip), No date yet. A note
  about a booking is listed by the booking's title. A tap closes the sheet,
  then (after the page lock lets go) opens the note's stub on its own card
  (`koji:prep-open`); a booking with no stop goes to `/admin/bookings#b-<id>`.
- **The owner's corner** carries a "→" when it is a link (`CORNER_ROOM_LINKED`).

### Private warnings (2026-12-13)

Mockup `koji-time-aware-2026-12-13.html`, frame 4. Places where the plan
contradicts itself, at the top of the Before you go sheet. Logic is
`lib/planWarnings.ts` (pure); `GET /api/plan-warnings?slug=` (owner cookie,
401 otherwise) reads the trip with the service key and runs it per request;
`components/PlanWarnings.tsx` fetches it from `PrepList` only on the whole
trip's own page (`/trips/<slug>`, never a part page, `/plan` or `/japan`).
Never cached, never in page props. With none, nothing renders and the pill
reads as before; with some, the pill gains "N to fix · ".

- **leave** (red dot): a day's `out_by` is later than its first departure: the
  earliest hard `koji_fixed` time on a Travel/Flight stop, else a Travel/Flight
  stop's exact `time_label`, else a hard fixed row whose label names a ride.
  Not departures: Travel stops titled check-out/bags/pick up/return/walk (Feb
  17's 10:30 check-out sits before a 12:10 out time on purpose), and
  "about …" times. Links to `#day-<index>`.
- **booked** (brass): the stop's body or its fixed notes say "booked" (not "not
  booked", "to be booked", "booked up"…) while none of its `opens` bookings is
  booked; or they say "not booked yet" while all of them are. Text that says
  both is skipped. Links to the booking on the board.
- **unfixed** (brass): a booked booking (not a hotel) on a Travel/Flight or
  shuttle/transfer stop with no `koji_fixed` row. Links to `#stop-<id>`.
- **reminder** (brass): an unbooked `opens` row whose date is after a
  `deadline` row's for the same stop, or, with no stop, the deadline named for
  it ("HOTEL WOOD: free cancellation ends" and "HOTEL WOOD").

Ride names always say their type, from the row's own words ("the 8:10 Nohi bus
to Shirakawa-go"); the booking's title is preferred for unfixed rides. Japan
2027 and China 2027 produced no warnings on 2026-12-13.

### Desk cards (2026-12-10)

Mockup `koji-prep-desk-deadlines-2026-12-10.html`, section 2 (2a-2c). The
taxi card works because the driver reads it and you say nothing; sending
luggage is the same problem with more facts. A stop can carry any number of
**desk cards**: full-screen cards to hand across a hotel front desk (send the
suitcases on, "our bags were sent here", a favour such as phoning a
restaurant that takes no online bookings). In Japanese, with a small mono
English line under each part so Nathan knows what he is showing.

- **Private.** `koji_desk_cards` carries the guest's name: RLS on, NO
  policies (`sql/2026-12-10-koji-desk-cards.sql`, SCHEMA-SYNC section 11).
  The cards ride in `GET /api/prep` as `desk: [...]` (the owner request the
  page already makes, so one cookie check and one 401 path clear everything;
  a failed read sends no `desk` key and the phone keeps its cache). Cached in
  localStorage under `koji:desk:<trip>` so they open at a desk with no
  signal; a 401 clears it. `TripView` hands them down through
  `DeskCardsProvider` only when `verdicts.owner` and not on a finished
  trip's versions, in any mode; everyone else gets an empty map, so no button
  renders and nothing moves. Never read them in `getTripBySlug` or page props.
- **The buttons** (`DeskButtons` in `DeskCard.tsx`): one per card, the seal
  character then `button_label`, after the stop's own buttons. A plain stop
  card: a row under Directions / Say it, the first card the solid ink button
  ("荷 Show to the desk"), any more outlined in the stop's colour. The
  check-in card: a chip like "taxi card" in its facts row. A journey ticket
  or a stub: a pill in the ticket's deep tone. The mockup's facts table (To /
  There by / Bags) and the "Sent? Keep the slip" stub were not built.
- **The card** (`DeskPlacard`) is the shared `Placard` (label "Show to the
  desk · <place>", the `seal` in the cinnabar chop), body set from the top
  (`align="start"`) and scrolling inside the frame when long. With
  `big_local`: the ask at 17px, soft; the destination big and bold, sized
  like the driver card's hotel (`cjkWords`, longest word fits, never under
  24px); a dotted rule; the address with the postcode on its own line, then
  `TEL`; a rule; the rows. Without: the ask is the big text (21px). Rows are
  a 86px key column and the value at 19px, each `\n` its own line, broken
  only between words; under 260px (200% zoom) the key sits above the value
  (`.desk-row`). Every Japanese string has `lang="ja"` and `cjkFont('ja')`.

Authoring (`rows` values break at `\n`; `seal` 荷 for bags, 願 for a favour):

```sql
insert into koji_desk_cards (stop_id, place, seal, button_label, ask_local, ask_gloss,
  big_local, big_gloss, address_local, phone, rows, sort_order)
select s.id, 'Hakone', '荷', 'Show to the desk',
  'スーツケースを宅配便で送りたいです。', 'We''d like to send our suitcases by courier.',
  'グランド ハイアット 福岡', 'To: Grand Hyatt Fukuoka',
  '〒812-0018 福岡県福岡市博多区住吉1-2-82', '092-282-1234',
  jsonb_build_array(
    jsonb_build_object('k', '個数', 'v', 'スーツケース 2個', 'gloss', '2 suitcases'),
    jsonb_build_object('k', 'お届け希望', 'v', E'最短で\n（2月18日・木まで）', 'gloss', 'As soon as possible, by Thu Feb 18')),
  0
from koji_stops s join koji_days d on d.id = s.day_id join koji_trips t on t.id = d.trip_id
where t.slug = 'japan-2027' and d.sort_order = 60 and s.sort_order = 20;
```

## Owner switcher (2026-11-10)

Nathan's owner views had five different ways in (a public link, verdict
circles that appeared by surprise after logging in, a hidden long-press for
koma, typing `/admin`, a link on admin to Bookings). Now there is one:

- **The pill.** Signed in (`useVerdicts().owner`), the trip header shows one
  pill naming the mode, e.g. "Plan ▾" (`OwnerSwitch`). Tapping it raises a
  sheet with **Plan / Shoot / Verdicts** for this trip, then Bookings (with an
  "N open" badge from `GET /api/admin/bookings`), Edit this trip, Admin, Rolls
  and All trips. Option B of three mockups; Nathan picked it. The pill is
  one outlined capsule (mode glyph, label, chevron; copper in Shoot). The
  black-inside-grey version read as awkward. The sheet is portalled to
  <body> so no header ancestor can capture its fixed positioning.
- **Lens names.** Frames type lenses loosely ("20-70", "70-200 + 20-70",
  "20-70 / 35mm"). `lensParts` in `LensMark.tsx` splits and names them
  ("20-70mm") before the carry card looks up length and weight. Add new
  glass to both `LENGTH_MM` and `WEIGHT_G`.
- **Plan is what Dez sees.** Verdict stamps and unplanned-place rows render
  only in Verdicts mode. The maybe shelf's add/remove buttons stay in Plan,
  since they are planning.
- **Mode lives in the hash**, `#koma` or `#verdicts`, so a PWA resume keeps it.
  Changing mode from another tab returns to the itinerary first.
- **Logged out sees nothing new**, and lost the gear icon that used to send
  everyone to the admin login. koma stays hidden-not-locked through the
  `#koma` link; the camera mark appears only inside koma as the way out.
  Accepted trade: a logged-out phone can no longer stumble into koma.
- **The way back.** `OwnerNav` sits at the top of `/admin`, `/admin/bookings`
  and (signed in only, from the `verdicts:owner` flag) the itineraries list:
  "← <last trip>" (written by TripView to `koji:lastTrip`), then Trips ·
  Bookings · Admin · Rolls. `KomaHomeMark` (long-press to `/koma`) is gone;
  Rolls is in the nav and the sheet.

## Bottom sheets close by swipe (2026-11-29)

Every bottom sheet (the owner switcher in `OwnerSwitch`, `VerdictSheet`, the
dinner "Who's voting?" `NameSheet`) goes through `useSheetDismiss`
(`src/components/useSheetDismiss.ts`). Before it, the grab handle was a bare
div with no drag, and nothing locked the page: the owner sheet is too short to
scroll, so `overscroll-behavior: contain` did nothing on iOS and a downward
swipe moved the itinerary behind instead ("it grabs the background").

- The page is locked while a sheet is up: `position: fixed` on `<body>` with
  the scroll position saved and restored on close (ref-counted). Plain
  `overflow: hidden` does not stop iOS Safari or the home-screen PWA.
- Drag the handle/header (`data-sheet-handle`, `touch-action: none`, pointer
  events) or, when the sheet's scroller is at the top, the content (touch
  events: iOS cancels pointer events once a scroll starts). Past 25% of the
  height or a flick closes it; less springs back. Text fields are left alone.
- The handle is a button labelled Close; the dim area and Escape close too.
  Use `dismiss()` (slides away) rather than calling `onClose` directly.
- A new bottom sheet should use the hook, not copy a grab bar.

## Past-trip wording (2026-11-23)

Once a trip is over (`tripOver`: `date_end`, else `date_start`, before the
phone's date, the home page's `splitTrips` test) the Logistics heading "Where
you sleep" reads "Where you stayed", and the hero weather pill drops its
packing sentence ("Cold and some rain.") and carries "As it was" where a
far-off trip says "Usual for these dates". A past trip's weather is the
recorded weather (`fetchWeather`: the archive API once the start is over 16
days back, the forecast API's past dates before that), never the seasonal
average, so the caption is true. Both surfaces only exist after the page
runs (the tab is client state, the pill loads in an effect), so the server
HTML of every trip is unchanged except the past trip's shimmer, which
reserves the caption's line the way `expectSeasonal` does.

**No booking to-dos on a past trip** (2026-11-24). A past trip is a record, so
the owner's Logistics tab leaves out the Book ahead group: `useBookRows` isn't
asked once `tripOver`, and `LogisticsSection` drops `column_key = 'book'` rows
when `past` anyway. The rows stay in the database. A stop's "Book ahead"
corner (a `needed` reserved flag) goes too: `getTripBySlug` drops `needed`
flags once the trip's last day is more than a day behind the server's UTC date,
so every phone already counts the trip as over; "Reserved" corners stay. Stay
headings read their nights ("nights 6–9"; they said "stayed" until 2026-11-29, when the owner asked for the nights back). Upcoming and current trips are unchanged.

## Finished trips: family and planner versions (2026-12-06)

Opt-in per trip, two versions of a trip that is over
(`mockups/koji-two-versions-2026-12-05.html`). Both are **the trip page
itself**: `TripView` with a `finished` prop, which wraps the page in a
`FinishedProvider` (`components/FinishedContext.tsx`). Every change is gated on
that prop or on `useFinished()`, which is null on every other trip, so
upcoming and current trips render exactly as before (checked element by
element against main for Japan 2027 and China 2027 at 393px). Three nullable
columns on `koji_trips` (`sql/2026-12-06-koji-finished-views.sql`) and one new
table, `koji_photos` (`sql/2026-12-06-koji-stop-photos.sql`).

- **`finished_view`** on, and the last day more than a day behind the server's
  UTC date (`showFinished` in `lib/finished.ts`): `/trips/<slug>` renders the
  family version. Decided on the server, so the prerendered HTML is already it.
- **The data is shaped on the server** (`familyDays`, `planShape`); TripView
  only swaps tabs and drops dates and planning tools. What a version leaves out
  never reaches the browser.
- **Family** ("what we did"): the trip's own hero, weather ("as it was"), stay
  tabs, day chips, day cards, stay headings, coloured stop cards and who-chips.
  Tabs Days / Places. Drops flights (tag `Flight`), optional stops not
  `added`, open shortlists (a sentence opening "in the running"), ticket and
  stub fields (travel legs become plain cards), the Logistics and Weather
  tabs, bookings (`reserved` is not passed) and planning notes. Clock times
  soften (`softTime`); sentences about places nobody went to ("in the
  running", "pencilled in") are dropped from bodies. Nothing is rewritten.
- **Planner** at `/trips/<slug>/plan` (`force-dynamic`, reads the cookie):
  named `plan_title`, subtitle "N days", the trip's own theme. Empty days at
  either end (the flights) are dropped, so the count is the trip on the ground.
  Days read "A Saturday" with "DAY 2 OF 10", day chips "day N", no date range
  in the hero, stay headings or check-in cards. A "Based at <hotel>" line in
  each day header. Real times and tags, options as the usual dashed maybes, an
  open dinner shortlist as a dashed "dinner ideas" maybe. No flights, no
  who-chips, first names taken out of day labels and stop titles
  (`withoutNames`; Mom and Dad stay). Tabs Itinerary / Places / Travel (stays
  and the legs between them). **`plan_title` null = owner only** (404 for
  anyone else). Never use the part key `plan` (the static route wins).
- **Links**: on a finished trip, stop and check-in links are the place's own
  Maps search ("Maps ↗"), not directions (`firstMapsUrl`).
- **`album_url`**: the album button in the family hero; null hides it.
- **Photos on stops** (`koji_photos`, RLS on, no policies; read by
  `getStopPhotos` with the service key): files in the public bucket
  `koji-photos` at `trips/<slug>/900/` and `/2000/` (`<frame>.jpg`, progressive
  sRGB, no EXIF). Family shows the first three by `sort_order`; the planner
  shows the first three with `on_planner` (scenery, no people). `StopPhotos`
  sets them in one justified row inside the card's padding, every frame whole
  at its own shape: the row is as tall as fills the card's width, capped at
  240px on a phone (to 430px wide) rising to 320px at 820px and up, and a
  row that would be taller stops short, left-aligned with the text. On a
  phone, where one row would be under 100px (three landscapes come out about
  75px at 393px), the frames go over two short rows, each at most 150px and
  whole, about 300px of photos at most (Nathan chose this over a 130px /
  240px split that made 470px stacks). The split is the one whose emptier
  row comes out fullest on a 335px card, the fuller first row on a tie; rows
  are 3px apart like frames. Each row writes its own container query for its
  split width, so nothing shifts; at
  820px and up it is always one row. So a lone portrait is
  240px tall and 160px wide on a phone, never stretched across the card.
  Nathan has turned down tall photos and then hard crops (Dec 6: a lone
  portrait cropped to a 240px band across an 800px card), so keep both:
  frames whole, height capped. `focus` is no longer used. A page built
  before rows went in shows none until its 60-second
  revalidate runs. They load lazily and open whole on a tap. **No photo files
  in this repo, ever.**
- **The owner** keeps verdicts on the family page (the owner switch and
  "Stamp the verdicts" at the foot). Logistics and flights for a finished trip
  are in admin, not on the page.
- **Work** (tag `Work`, the night shifts of Japan 2026) is on neither version.
  Names come out of planner titles and day labels from the `who` fields, the
  "with …" lists in the trip's and its parts' subtitles, and the owner
  (Nathan). Bodies and stay intros are never rewritten: names and work in them
  are data edits. Planner stay stamps (Japan, Italy) drop their check-in date.
- **Parts** (2026-12-06): on a finished trip, `/trips/<slug>/<part>` is the
  family version of the part's days, and `/trips/<slug>/plan/<part>` its
  planner version (same `plan_title` switch). The two link to each other.
- **The Japan page** (`/japan`) links a trip's planner version
  (`/plan`, `/plan/<part>`) only once that trip has `finished_view` on, is
  over and has a `plan_title`; otherwise its links are unchanged.

## Trip alerts copy (2026-11-11)

`koji_stops.alert_md / alert_lead / alert_off` shape each stop's push (see the
header of `lib/tripAlerts.ts`). Write `alert_md` for a lock screen: ~110
characters, what to do next (route, cash, booking, last entry), never the stop's
opening description. Hotel stops are silent unless they carry `alert_md`.
Alerts turned on from a part link subscribe as `<slug>/<part>`: only that part's
days, linking to the part's page (Dez's end with her part).

## Emergency numbers (2026-12-02)

Logistics → Good to know ends with emergency numbers chosen by the countries
the days are in (`lib/emergency.ts`), not one hard-coded country: until this
date every trip showed Japan's (China told readers 119 was the ambulance).
Each day's `tz` maps to a region (`ZONES`); the first or last day is skipped
when it is in neither the trip's own zone nor its neighbour's (the flight out
of Los Angeles, Chicago or Newark). One row per region in visiting order,
labelled "Emergency", or "Emergency · Hong Kong" when the days cover more than
one region. A part page counts only its own days. Regions today: Japan (the
owner's wording, unchanged), mainland China, Hong Kong, UK, Italy, US, each
with an official source and the date checked in a comment. **A zone with no
entry gets no numbers, never another country's.** Add a region only with
numbers checked against an official source, cited the same way.


## Destination dress (2026-11-15, steps 1–3)

Small touches that appear only on Japan and China trips, and three of them on
Italy (see **Italy** below). Every other trip renders exactly as before;
check that any change here leaves an undressed trip's HTML unchanged.

- **`dressFor(tz)`** in `lib/maps.ts`: `Asia/Tokyo` → `'ja'`, `Asia/Shanghai`
  → `'zh-Hans'`, Hong Kong / Macau / Taipei → `'zh-Hant'`, `Europe/Rome` →
  `'it'`, anything else null. `cjkDress(dress)` is the same with `'it'` made
  null: anything that draws characters, a weekday, a phrase or a
  platform card takes it, so Italy can never land in a Chinese branch. Don't use `driverLang` for this (it returns `'ja'` for unknown
  zones). Day-level touches use the day's `tz`, else the trip's, so a flight
  day out of LA wears nothing; the weekday characters and the first/last line
  use the trip's. What each dress looks like lives in `lib/dress.ts`.
- **No web fonts.** CJK text uses system stacks (Hiragino / Yu Mincho;
  Songti / STSong) with a `lang` attribute, because the service worker
  doesn't cache cross-origin fonts. Pinyin is set in Georgia italic:
  Fraunces italic draws the macron of ā off its letter.
- **Stay mark** (`StayMark` in `Stays.tsx`) replaces the inline `local_name`
  span: round station stamp in the stay colour (Japan), square cinnabar seal
  `#B5322A` (China), oval date stamp in the stay colour (Italy). 60% opacity
  (`common` in `StayMark`; this line said 35% until 2026-11-24, but the code
  uses 0.6) before `check_in`, full from that day. It
  sits in the heading's line box via negative margins, so the heading is no
  taller. The tilted text stamp ("nights 3–5", also on past stays) is unchanged.
- **No season line (removed 2026-11-29).** Day headers and Weather tab rows
  used to name Japan's 72 micro-seasons (七十二候) and China's 24 solar terms
  (`lib/seasons.ts`). The owner found them bloated and unreadable to anyone
  else, so they were taken out everywhere and the file deleted. Don't bring
  them back.
- **Weekday character** after the date on each `DayRail` pill (日月火水木金土 /
  日一二三四五六).
- **First and last line** (`DoorLine`): 行ってきます / 一路平安 above day 1,
  ただいま / 到家了 under "The end" in the footer. A part page shows each
  only if the part contains the trip's first or last day (`opensTrip` /
  `endsTrip`, worked out in the part page from the unsliced trip).
- **Platform sign** (step 2, `PlatformSign` in `Tonight.tsx`): on the
  Logistics tab's Tonight card, a dressed stay with a `local_name` swaps the
  mono eyebrow for a white station board: "Tonight" / "First night" small,
  the local name large, the place under it, and a band with the previous stay
  (◀) and next (▶) from `LogisticsSection`. Japan rounded with the band in the
  stay colour; China square with railway blue `#2B5C9A`. Neighbours come from
  the stays the page was given, so a part page's band stops at the part's
  ends. Dress is `dressFor` of the stay's first-night zone.
- **Stop columns** (step 3, `sql/2026-11-15-koji-stop-dress.sql` and
  `sql/2026-11-15-koji-stop-station-names.sql`): nine nullable text columns
  on `koji_stops`. All null renders exactly as before,
  and stops load with `select('*')`, so code deployed before the migration
  is fine. Public content like the rest of a stop; no editor fields.
  - **Ticket** (`JourneyTicket`, only on a stop that already renders as one,
    i.e. a clock time plus a duration or arrival, 45 min or more, or an
    untimed ticket, which needs both names): above the
    times, a row of its own with two equal halves. **The readable name
    leads**: `from_name` / `to_name` ("Gora", "West Kowloon",
    `sql/2026-11-15-koji-stop-station-names.sql`) in sans 600 at 16px, on
    any trip. Nathan doesn't read kanji, and a ticket showing only 強羅 → 倉敷
    hid where the train went. `from_local` / `to_local` (the board's name,
    強羅, 重庆北) follow as the smaller partner, CJK serif 13px at 70%, and
    need a dress; they are nowrap, so a pair that won't fit drops the
    characters under the name. Characters with no name show alone, large, as
    before. The row adds 23px on one line, 43px when a side wraps.
    `service_label` ("のぞみ Nozomi 21", "G8602") sits above the duration
    under the dotted route, in flow so a long one ("ロマンスカー Romancecar")
    wraps inside the route column instead of running over the times, which
    hang from the top to stay level with the line. `seat_label`
    ("7号車 12番 D・E席") is one mono line in the lower half. The wash stays
    the day's colour; no JR green, no weave.
  - **Say it / Show it** (`SayIt.tsx`): `say_local` turns on a small chip in
    the Directions row ("Say it" on Japan, "Show it" on China; its own row
    when there's no Directions link). It opens a full-screen card like
    `DriverCard`, portalled to `<body>`, tap anywhere to close. Japan leads
    with `say_reading` (romaji) very large, `say_local` under it, `say_gloss`
    smaller; China leads with `say_local` (the waiter reads it), pinyin in
    Georgia italic and the English under it. A ticket stop can carry one too:
    the chip sits at the right of the seat line. Dress for both is the day's,
    else the trip's (so a flight day out of LA can still name 東京).
  - Filling them in SQL (look up by slug and `sort_order`, never by id):
    ```sql
    update koji_stops s set from_name = 'Okayama', to_name = 'Hakata',
      from_local = '岡山', to_local = '博多',
      service_label = 'のぞみ Nozomi 21', seat_label = '7号車 12番 D・E席'
    from koji_days d join koji_trips t on t.id = d.trip_id
    where s.day_id = d.id and t.slug = 'japan-2027'
      and d.sort_order = 90 and s.sort_order = <n>;
    ```
    Romaji as said aloud, sentence case with its "?"; pinyin with tone marks
    (wēi là), never tone numbers. Keep phrases rare, one or two a day.

### Italy (2026-11-24)

`dressFor('Europe/Rome')` is `'it'`; today that is only
`rome-florence-may-2026`. From Nathan's approved mockup
(`mockups/koji-italy-dress.html`), Italy wears exactly three touches:

- **First and last line**: "Buon viaggio" above day 1, "Bentornati" (plural:
  welcome back, both of you) under "The end". No reading line; the Italian
  stands alone in Fraunces italic 400 at 19px, a step above the romaji, with
  `lang="it"`. `doorLine` returns `reading: null` for it. Part pages use the
  same `opensTrip` / `endsTrip` rule.
- **Stay stamp**: an oval date stamp in the stay colour, double-ruled, the
  `local_name` in wide-tracked capitals (ROMA, FIRENZE) over the check-in date
  in Italian (`italianStampDate`: `25 MAG 2026`; GEN FEB MAR APR MAG GIU LUG
  AGO SET OTT NOV DIC), tilted -4deg. 70×41 with margins `-11px 0 -10px 8px`,
  so the 28px heading stays 28px (measured at 390px, Florence + FIRENZE
  included).
- **Italo on its ticket** (`TrainLivery`, `/\bitalo\b/i` on `service_label`):
  dot in Italo red, the name glossed, kind "high-speed train", a route line
  of a thin red line with a gold pinstripe under it, and the speed streaks
  (same class as China's G and D trains). Red `#A6160A` is Italo's own: the
  logo fill in italotreno.com's SVG sprite and the site stylesheet's
  `primary`. Gold `#BA953A` has no published value: it is sampled from the
  gold band in Italo's livery photos on italotreno.com/it/il-treno/italo-evo,
  and is marked approximate in the comment. Italo's paint is a bright red,
  not the burgundy the mockup guessed.
- **Glossary** (`IT` in `lib/glossary.ts`, used only on `'it'` days): Italo,
  Frecciarossa, S.M.N., Termini. The ticket's station names are glossed on
  Italy only ("Firenze S.M.N.", "Roma Termini"), since the bodies link both
  stations and links are never glossed. "Santa Maria Novella" written out is
  left out: on the Florence day it names the church. Dots in terms are
  escaped in the pattern; Japan's and China's patterns are unchanged.

Deliberately not for Italy (it renders as an undressed trip): weekday
characters on the day rail ("mar" reads as March), the platform sign on the Tonight card, Say it / Show it and
the driver card (only seen during a trip; worth doing for a future Italian
trip), CJK fonts and `lang` on characters. `from_local` / `to_local` are
ignored on `'it'` (null anyway). Japan, China, England and New York pages
were byte-identical against a build of main.

## Public Japan pages (2026-11-29)

Four public, shareable pages that sit outside the trip pages, built from the
approved mockup (`~/Documents/Code/mockups/koji-japan-share-page-mockups.html`):

- `/japan`: the main page (cover, section strip/tiles, the note, four
  itinerary cards, places, Japanese, before you go, YouTube, footer).
- `/japan/favorites`: favorites by city, with Marshall's picks.
- `/japan/study-guide`: the phrase guide; every row has a speaker button
  (`speechSynthesis`, ja-JP).
- `/japan/places`: every saved place on a MapLibre GL map over OpenFreeMap
  tiles (no key). MapLibre loads only on this page, lazily.
- `/japan/places/<group>.kml`: nine static KML files, one per group, for a
  Google My Maps import. They read only `public/japan/places.json`, never koma.

Home Screen: `/japan`, `/japan/places` and `/japan/study-guide` each install
as their own app ("Japan Trips", "Japan Map", "Study Guide"): page metadata
via `homeScreen()` in `src/app/japan/icon-data.ts` sets a route manifest
(`public/japan-*.webmanifest`, start_url and scope = the page), an inline
180px touch icon and the apple-mobile-web-app-title. `/japan/favorites` and
the rest of koji keep koji's own. Glyphs live in kura-icons.js (kura-ecosystem
skill). The note under the Japanese cards shows a row of four icons (Japan
Map, Study Guide, Phrasebook, Learn Japanese), each opening in a new tab.

All four and the KML are noindex. Visible text never names the apps, uses
first names only, and carries nothing from `koma_*`, verdicts, bookings or
hotels.

### Content rules

- Favorites and trip notes are in Nathan's voice: use his words, never invent
  his opinions. Any fact he did not state is checked against a current source
  or dropped. US units first.
- Two trips have happened (late winter 2025, spring 2026); 2027 is planned.
  No wording may imply three trips taken or 2027 places visited. No Nagoya.
- The itinerary is not what happened: the bamboo grove, Umeda Sky and the tea
  ceremony were skipped; sumo was Nathan alone, in Osaka.
- No app names in visible text, first names only, no work or schedule details
  (the Ichiran line doesn't say why he was up at 3am), no hotels in the places
  data, and never name the people behind "Tips someone shared with me".
- Day trips sit in "Day trips from here" blocks and are not favorites. Their
  "See Kyoto {dir}" links read above/below from the section order.
- Favorites order: Tokyo, Kyoto, Osaka, Nara, Hakone (slate band), Fukuoka,
  Nagasaki, Sapporo, then "Anywhere in Japan"
  (`ANYWHERE`, kanji 全国, pink band): sumo, then a "Late night and early
  morning" block with Ichiran and CoCo Ichibanya. All three count toward the
  favorites total (73 today).
- Place totals show as "500+" via `placeTotal()`; group and city counts stay exact.
- Layout bar: no orphan words, no cut-off labels; check 393px and 1300px. The
  side-band titles on favorites and the study guide are sticky on desktop.
  Paragraphs use `text-wrap: pretty`; where Chrome still leaves one word,
  `tieLast()` (`src/lib/japan.ts`) keeps the last two words together. Short
  headings, tile titles, place names and the study guide's phrase, English and
  "use" lines go through `tie()` instead (balance alone still leaves "Japanese
  for / travelers"): a `.tie` span that holds only from 300px up, so at 200%
  zoom it never pushes text out of its box. Counts go through `num()`/`count()`
  ("1,284 places", "1 place"). Empty data is hidden, not shown as "0": a
  favorites city with nothing in it (`shownCitiesOf`), an empty guide section,
  the picks box with no picks, a trip card's empty meta/line/stays; a
  favorites-card pick that no longer matches a place is skipped with a build
  warning (`picksOf`). The favorites card's "eight cities" is filled from the
  shown cities. A dev-only `?data=worst|empty|one|huge` toggle
  (`src/dev/japan-fixtures.ts`) is the regression test for all of this. The
  `/japan/places` panel never scrolls sideways (`overflow-x: hidden`, sideways
  chip rows `overscroll-behavior-x: contain`) so a swipe can't trigger Back.
- `ONE_MAP_URL` is the viewer link of Nathan's shared Google My Maps map
  ("Nathan’s Japan Map", the heading on the map cards and `/japan/places`
  too); the KML routes were its source. Visible copy says places "we saved",
  never "from our Google Maps lists" (some were added by hand).

- **Photos** (2026-12-06, approved in
  `~/Documents/Code/mockups/japan-page-photos-2026-12-06.html`, source list
  `japan-page-photos-manifest.json` beside it). Files are in
  `public/japan/photos/` (long edge 1600px, JPEG q80, metadata stripped),
  shown with plain `<img>` (no next/image, like the rest of koji), with
  width/height and a CSS aspect so nothing shifts, lazy-loaded.
  `src/content/japan-photos.ts` maps them: `CITY_PHOTOS` by city id,
  `DAY_TRIP_PHOTOS` by day-trip name, `FAVORITE_PHOTOS` by exact place name
  via `favoritePhoto()` (a no-break space in a name counts as a space). City
  tiles on `/japan` are square photos with nothing over them and the name and
  count underneath, three across on phones, nine across from a 560px card
  (iPad portrait); on desktop (900px) the square sits beside the name, three
  across, because nine with names under them don't fit and three rows of big
  squares left a gap beside the Japanese column. "Anywhere" is a blank square.
  On `/japan/favorites` (2026-12-06, approved in
  `~/Documents/Code/mockups/japan-favorites-strip-2026-12-06.html`): from
  900px each city card opens with one row of its favorites' photos (`.frow`),
  each whole at its own shape, 190px tall, the place name under it, in the
  order the rows appear (places, then Marshall's picks); the list below is
  plain text, and a row wider than the card scrolls sideways with no
  scrollbar. Below 900px there is no row: each photo sits above its own list
  row (`.pin`, inside the `<li>` so the pair has one divider), all 4:3,
  cropped by the photo's `pos`. Day trips show no photos there for now
  (`DAY_TRIP_PHOTOS` is kept). Gion District has no photo (that frame is not
  Gion; the Kyoto tile keeps it). Crops are object-position per photo: Osaka
  `50% 12%` on the tile; Hakone `58% 100%` (the digger); Fukuoka `40% 78%`
  (the person in the tree); favorites' 4:3 positions are in
  `FAVORITE_PHOTOS`. A
  favorite gets a photo only when it is of that place, never a city photo as
  a stand-in. No photos of Nathan, Dez or family. No hero, gallery or photo
  section: the page is about planning.
- **Copy** lives in `src/content/japan.ts`, in Nathan's wording from the
  mockup. Counts are not typed there: places and favorites come from the data,
  nights/seasons/stays from `koji_trips` / `koji_stays` (each card uses its
  trip's own `header_theme` colour).
- **Two config values** at the top of `src/content/japan.ts`:
  `PHRASEBOOK_URL` (the phrasebook card; null shows "link to come") and
  `ONE_MAP_URL` (the one shared Google map, set to its `/maps/d/viewer` link;
  null would show "link to come" on `/japan` and `/japan/places`). To rebuild
  the map: import the nine KML files at mymaps.google.com as nine layers,
  share it view-only, and paste its viewer link into `ONE_MAP_URL`.
- **Places data** is `public/japan/places.json`, generated by
  `python3 scripts/japan-places.py [path]` from the decoded Takeout export
  (`~/Documents/Code/maps-export/japan-places.json` by default). Re-run it
  when the saved lists change; the script's header lists every rule (hotels
  out, article notes dropped, favorites starred, sixteen favorites and sixteen
  unstarred places added by hand, misplaced saved pins moved via FIX, wrong
  kinds via KIND_FIX, note typos via NOTE_FIX, address-named places renamed via
  NAME_FIX, towns with three or more places
  made cities via TOWNS, hand-added places he has since saved merged by folded
  name). FIX holds the positions Google Maps gives for his own saved links
  (`!3d…!4d…` after the link redirects), wherever they differ from the export
  by more than 150 yards. Day trips
  and the "Anywhere in Japan" entries (sumo, the late-night chains) are not
  counted per city; the "Anywhere in Japan" entries count toward the
  favorites total. The total shows as exact under
  500 and as `500+` (hundreds, rounded down) from then on, via `placeTotal`
  in `src/lib/japan.ts`; per-group and per-city counts stay exact.
- **Styles** are `src/app/japan/japan.css`, the mockup's CSS scoped under
  `.jp-root`; desktop is a container query at 900px on `.kp`. The extra font
  weights come from `src/app/fonts/japan.css` (written by
  `scripts/fetch-fonts.mjs`, gitignored like the other font files).
- **Map notes** (`src/components/japan/PlacesApp.tsx`): below zoom 7.5 (the
  country view) one circle per city in `data.cities` (count = that city's
  places in the list, spot = its median), drawn as DOM markers by
  `syncCities`/`layoutCities`: circles that would overlap are nudged apart in
  screen space (a thin line goes back to the real spot when one moved far),
  and each name goes beside its circle where it overlaps nothing, else it's
  hidden (the circle stays). "Elsewhere" places are small dots of their own
  there. From zoom 7.5 in, MapLibre clusters as before. New cities in
  `places.json` appear in the circles and the Start from row on their own.
- **Address state**: the choice is mirrored into the query string with
  `replaceState` (`from=c:<City>|p:<place slug>|me|japan`, `walk`, `kind` =
  group key, `sub`, `q`, `towns=1`) and restored on load, so a tab iOS
  reloads comes back to the same list. Places go by name slug, never index;
  `from=me` asks for location again and never stores it; an unknown city
  falls back to All of Japan. A plain `/japan/places` is the ideas view, and
  "Ideas to start with" resets to it. Other pages may link in with
  `?from=c:<City>`. Japan trip pages do: each stay heading on a trip dressed
  `ja` (tz Asia/Tokyo) ends with "Nathan’s Japan Map: places in <place> ›"
  linking `/japan/places?from=c:<stay.place>` (`StayHeading` in
  `Stays.tsx`), same tab, by town name only, never the hotel.
- **The back link** (`MapBackLink`, 2026-12-02) reads `back=` and says where
  it goes: `guide` (‹ Japan, also the default for a bare or shared link and
  anything that doesn't parse), `fav` (‹ Favorites), or
  `t:<slug>[/<part>]@<stay id>` (‹ Itinerary, back to that trip or part page
  at `#stay-<id>`; `TripView` scrolls there instead of to today). `mapBack()`
  in `src/lib/japan.ts` builds the href from the matched pieces only, so the
  value can never send anyone off koji. The query-string writer in
  `PlacesApp` carries `back` along unchanged. The page stays static, so the
  link is read in the browser and is hidden until then.
- **Near me from the trip page** (2026-12-02): today's day header on a day
  whose zone is Asia/Tokyo (`dressFor(day.tz || trip.tz) === 'ja'`, as the
  stay heading's link) carries a "Near me ›" pill under the weather, and the
  same words before the weather in the folded row. It links
  `nearMeHref('t:<slug>[/<part>]')` (`lib/japan.ts`): `from=me&walk=15`, no
  stay id, so "‹ Itinerary" lands back on today. Today is `todayIdx`, which
  is only set on the client after mount, so the server HTML never has the
  link; `?now=<YYYY-MM-DD>T<HH:MM>` (lib/now) shows it ahead of time. The visible pill is
  small and `.hit-44` (globals.css) gives it a 44px tap box; under 260px the
  folded copy goes (`.fold-near`). At 393px it added no height on any day
  checked: the left column is always taller than the two pills.
- **Arriving on `from=me`**: until the phone answers, the list is replaced
  by "Finding where you are…" (no heading, fold line "Near you"). A refused
  permission keeps "Location is off, so pick a place to start from
  instead."; a timeout or no fix says "Couldn’t find where you are." with
  Try again. Near you with nothing in 15 minutes offers "Try a 30-minute
  walk" (the same change as the A longer wander button); nothing in 30 says
  so and offers "Pick a city", which opens the folded controls.
- **Phone layout and the place card**: below the 900px container, once
  anything is chosen the controls fold into one line ("Restaurants · 15 min
  walk / from Gion, Kyoto", "Change") so the list starts right under the map;
  the next choice folds them again. Desktop always shows the controls. A pin
  or a row opens a card over the map (note, walk time, "Open in Google Maps",
  "Walk from here"); rows no longer open Google Maps directly. "Walk from here"
  makes any place a start (`from=p:<slug>`). Near me with no kind shows Food,
  Coffee and tea, Bars and Sights (temples, museums, parks; `kind=sights`),
  two each, favorites first, with "More (n)" for the full list. Pins are drawn on
  demand with `setMissingStyleImageResolver` (the `styleimagemissing`
  event left them blank). The worker URL is set with `setWorkerUrl(new URL(...,
  import.meta.url))` so webpack emits it as an asset. Fit padding keeps
  circles clear of Near me and the edges.

## Deadlines (2026-12-10)

From the approved mockup (`~/Documents/Code/mockups/koji-prep-desk-deadlines-2026-12-10.html`,
section 3). A ferry you can't miss used to look like a coffee idea, its
warning a bold sentence in a paragraph. Now **one colour, cinnabar
(`CINNABAR` `#B5322A`, `CINNABAR_INK` `#8E231D` for text, `lib/dress.ts`),
means fixed**, and nothing else time-related on the page uses it. Logic is
`lib/deadlines.ts` (pure, "now" is an argument); drawing is
`components/Deadlines.tsx`. Nothing shows on a trip that is over or on a
finished trip's versions (`DeadlinesProvider on`, in `TripView`).

- **Out the door** (under a day's header, when `koji_days.out_by` is set).
  `out_by` is the REAL latest time to leave; the block shows 15 minutes
  earlier (`CUSHION`) and never prints the real one. Alarm = shown minus
  `ready_min` (null = 60). `out_note` under the time. `out_hard` makes the
  block solid cinnabar; otherwise surface with a grey edge bar. The owner
  (`verdicts.owner`) gets "set it →", a `shortcuts://` link (ALARMS.md).
- **Fixed today**: the day's `koji_fixed` rows in time order (filled dot =
  hard, ring = soft), each a link to its stop, then "Everything between these
  can move." A day with none has no list. Rows follow their stops: the other
  traveller's stops on a part page and un-added maybes take theirs with them.
- **On the stops**: a journey ticket with a fixed row gets a "Don't miss"
  band (solid for hard, outlined for soft) with "leave <leave_from>
  <leave_by>", and an "If you miss it" box from `miss_md` after the body. A
  plain card gets the box too, and a row with `chip` puts a cinnabar rule and
  the chip plus `line` at its foot (chip hollow when soft). A stub keeps its
  shape: a small dot before the time. The bold "Do not miss…" sentences in
  bodies are content and stay.
- **Now card** (`deadlineNow`): before the shown out time its leave line reads
  "Out the door 7:00am"; from the shown time to `out_by` it turns cinnabar,
  "N min left" with "Latest you can leave <from> is 7:15 for the 7:32." built
  from the fixed row whose `leave_by` equals `out_by`, plus that row's note;
  after `out_by`, "Go now" until the next fixed time. Within 15 minutes of a
  fixed `leave_by`: "Leave in N min" and chips for the chain to the target
  (labels cut at their first place word: "5:10 e-bikes back"); past it,
  "Go now · N minutes behind." until `at`. A fixed leave time within two
  hours takes over the ink card ("Next fixed · in 1 h 20"). `?now=` pins the
  clock as before; `node scripts/check-deadlines.mjs [out]` checks Thu Feb
  18 against the mockup's numbers (live read, anon key).
- **Pushes** (`deadlineAlerts`, called from `planTripAlerts`): 9pm the night
  before in that night's zone ("Tomorrow: out the door 7:00am", body "Set an
  alarm for 6:00." and the note; none after a "fly out" day in another zone),
  15 minutes before the shown time, and for every fixed row with `leave_by`
  one at 15 minutes and one at the time. Keys `out-eve-<date>`,
  `out-<date>`, `fixed-<id>-15`, `fixed-<id>-0`. A stop with a fixed leave
  time no longer gets the regex "Leave by" alert, and a "coming up" alert
  within 20 minutes of a deadline push is dropped.
- **Alarms** (`/api/alarms`, `alarmLines`; setup in `ALARMS.md`): wake, 15
  before the shown time, 15 before each HARD fixed leave time, as
  `HH:mm<TAB>label`. Token `alarmsToken()` in `lib/bookingsFeed.ts` (HMAC of
  `ADMIN_PASSWORD`, its own salt). The owner copies the link from
  /admin/bookings ("Alarms on your iPhone", one per trip not yet over with
  out times). Untested on a phone.

Authoring (look rows up by slug and `sort_order`; times 12-hour, lowercase):

```sql
update koji_days d set out_by = '7:15am', out_hard = true, ready_min = 60,
  out_note = 'For the 7:32 train to the ferry. Breakfast is the station konbini.'
from koji_trips t where d.trip_id = t.id and t.slug = 'japan-2027' and d.sort_order = 80;

insert into koji_fixed (stop_id, at, level, label, note, leave_by, leave_from, miss_md, sort_order)
select s.id, '5:35pm', 'hard', 'Ferry home', 'the next one gets you back at 9:47pm',
  '4:30pm', 'Honmura', 'Next ferry 7:02, and no train from Uno until 8:32: back in Kurashiki at 9:47pm.', 0
from koji_stops s join koji_days d on d.id = s.day_id join koji_trips t on t.id = d.trip_id
where t.slug = 'japan-2027' and d.sort_order = 80 and s.sort_order = 50;
```

`chip` + `line` ("Closes 4:30" / "Last entry 4:00. Then straight to the
bikes.") are for a plain card; `leave_by` makes pushes (and, when hard, an
alarm). Several rows per stop are fine; the ticket band takes the first hard
one. Schema: `sql/2026-12-10-koji-deadlines.sql`; `koji_fixed` is public read
and rides in `getTripBySlug`'s nested select.

- **Today following the clock** (`lib/dayFold.ts`, drawn in `DayDeadlines`,
  2026-12-13, mockup `~/Documents/Code/mockups/koji-time-aware-2026-12-13.html`
  frames 2-3). Screen-only: pushes, alarms and the feed are unchanged.
  *Tomorrow at a glance*: from 8pm in the day's zone, or once the day's last
  planned timed stop has started, the next day's card (its stay colour) sits
  in today's section: alarm | out the door (same `outTimes` math), `out_note`,
  and up to three hard times (`keyTimes`: first ride, plus the next hard time
  on that journey; flights; a traveller's own ride on a split day; the evening
  booking). Fixed times still ahead tonight stay above it; out the door and
  finished rows fold into "Today, Fri, Feb 12 · all done". None on the page's
  last day (so none on a part's last day), and none when the next day has no
  out time and no key time. Traveller-aware: a part with `who` already has
  only that traveller's stops; the whole trip leaves out stops of travellers
  who have a part of their own. `slicePart` also drops a day's `out_by` on a
  `who` part when it belongs to the other traveller (`outIsOthers`: its fixed
  leave time is only on their stops, or their stop starts the day).
  *Quiet morning*: after the first hard ride (else the shown out time), out
  the door folds to "Morning  Out at 7:00 · alarm 6:00"; fixed rows behind
  fold under "N earlier: 7:32 train, …" and the heading reads "Still ahead
  today". Every fixed row counts by its own time, the same in the quiet
  morning and in tomorrow's "tonight still ahead": once it has passed it
  folds into "earlier", even mid-journey (2026-12-13; the Now card and the
  ticket already carry the journey under way, so Feb 13 at 17:58 has the
  5:35pm ferry home under "earlier" and 8:00pm Sushi Zen still ahead). A row
  at the current minute is still ahead. A tap on any fold is kept in
  sessionStorage (`koji:fold:<which>:<day id>`) and never undone by the clock.
  While such a journey is under way (its row's time has gone, the last leg
  hasn't arrived; `underway` in `lib/dayFold.ts`), the row's time turns ink
  grey and a line over its label reads "In progress · arrives 9:42". Legs
  only: a single-ride ticket's row folds under "N earlier" at departure, as
  before. **Open (2026-12-13):** this landed in #136 alongside #135's
  per-row fold above, which moves such a row under "N earlier" (faded), and
  `FixedRow` skips the label on faded rows, so today the "In progress" line
  never shows. One of the two rules has to give.

- **Working times** (2026-12-13, `sql/2026-12-13-koji-deadlines-tentative.sql`).
  `koji_days.out_tentative` and `koji_fixed.tentative` (default false) mark a
  time for a train or flight not ticketed yet (all of China 2027 today). It
  shows and drives the page exactly as a booked one (Now card, tomorrow card,
  quiet morning, "Fixed today"), with the words "working time" in small grey
  sans: beside the out-the-door time, after the label in a "Fixed today" row,
  under the out time on the tomorrow card, and in the ticket's "Don't miss"
  band only when the leave line is 20 characters or fewer (`LEAVE_ROOM`;
  longer ones wrap at 393px). It sends nothing: no `out-eve-*` / `out-*` push
  for a tentative day, no `fixed-*` push for a tentative row, no alarm line,
  no owner "set it" link, and /admin/bookings offers no alarms link for a trip
  whose out times are all tentative. A stop with a tentative leave time still
  drops its regex "Leave by" alert. Set them false once the ticket is bought.
