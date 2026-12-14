import { createClient } from '@supabase/supabase-js';

const url  = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// Browser-safe client — public reads only (RLS enforced)
export const supabase = createClient(url, anon);

// Server-only client — bypasses RLS for admin writes
export function supabaseAdmin() {
  return createClient(url, process.env.SUPABASE_SERVICE_KEY!, {
    auth: { persistSession: false },
  });
}

// ── TYPES ──────────────────────────────────────────────────────────────────

export type HeaderTheme =
  | 'forest' | 'navy' | 'plum' | 'earth' | 'sand'
  | 'ocean' | 'rust' | 'slate'
  | 'oxblood' | 'fog' | 'pewter' | 'pacific'
  | 'shrine' | 'marigold' | 'lagoon' | 'cobalt'
  | 'linen' | 'stone' | 'lacquer' | 'persimmon' | 'honey';

export type TagColor =
  | 'green' | 'navy' | 'amber' | 'pink' | 'sky'
  | 'emerald' | 'gray' | 'brass';

// Free-form. Whatever string you put here will render as the pill label.
// Tag visual styling comes from `tag_color` (which is still a strict enum).
export type Tag = string;

export interface Trip {
  id:           number;
  slug:         string;
  title:        string;
  subtitle:     string;
  eyebrow:      string;
  meta:         string;
  header_theme: HeaderTheme;
  companion:    string | null;
  date_start:   string | null;
  date_end:     string | null;
  location:     string | null;
  /** IANA zone, stored so the sun works offline and away from the place. */
  tz:           string | null;
  lat:          number | null;
  lng:          number | null;
  published:    boolean;
  sort_order:   number;
  created_at:   string;
  updated_at:   string;
  /** Names that can vote on dinners. No logins: a phone picks one once. */
  voters?:      string[];
  /** Per-voter weight where it isn't 1, e.g. { Mom: 1.5 }. */
  vote_weights?: Record<string, number>;
  /** Dinners one person decides alone, by stop id, e.g. { "480": "Mom" }. */
  dinner_choosers?: Record<string, string>;
  /** Shareable slices of the trip; /trips/<slug>/<key> shows only those dates. */
  parts?: TripPart[];
  /** On: once the trip is over, its link opens on the family version
   *  (TripView with `finished`). Null/false: the trip page is unchanged. */
  finished_view?: boolean | null;
  /** The photo album, a link out; null hides the album button. */
  album_url?:  string | null;
  /** The planner version's name. Set: /trips/<slug>/plan is public. Null: owner only. */
  plan_title?: string | null;
}

export interface TripPart {
  /** URL segment, e.g. "family-week". Never "dinners" (that route exists). */
  key:       string;
  /** What the owner sheet calls it, e.g. "Family week". */
  label:     string;
  /** First and last day shown, YYYY-MM-DD, both inclusive. */
  from:      string;
  to:        string;
  /** Replaces the trip subtitle in the part view, e.g. "with Dez". */
  subtitle?: string;
  /** Whose part this is ("Dez"): stops marked for someone else are left out. */
  who?: string;
}

export interface Logistics {
  id:         number;
  trip_id:    number;
  column_key: 'logistics' | 'book';
  category:   string;
  label:      string;
  value_md:   string;
  sort_order: number;
}

export interface Day {
  id:             number;
  trip_id:        number;
  label:          string;
  sort_order:     number;
  lat:            number | null;
  lng:            number | null;
  tz:             string | null;
  location_label: string | null;
  /** One emoji on the day pill, for the days that matter. */
  icon?:          string | null;
  /** Deadlines (sql/2026-12-10-koji-deadlines.sql, lib/deadlines.ts): the REAL
   *  latest time to leave the hotel ("7:15am"; the page shows 15 min earlier),
   *  a line under it, whether the morning is fixed, and minutes from alarm to
   *  door (null = 60). */
  out_by?:        string | null;
  out_note?:      string | null;
  out_hard?:      boolean | null;
  ready_min?:     number | null;
  /** The out time is a working time, nothing ticketed yet
   *  (sql/2026-12-13-koji-deadlines-tentative.sql): it still shows and drives
   *  the page, with a quiet "working time", but sends no push and no alarm. */
  out_tentative?: boolean | null;
  stops?:         Stop[];
}

/** A photo on a stop, finished trips only (koji_photos, getStopPhotos). Only
 *  these fields reach the page: never the frame time or the table's id. */
export interface StopPhoto {
  /** The 900px copy, for the card. */
  src:    string;
  /** The 2000px copy, for the tap-to-open view. */
  large:  string;
  width:  number;
  height: number;
  /** CSS object-position for a crop; null = centre. */
  focus:  string | null;
  alt:    string;
  /** Scenery only (no people): may show on the planner version. */
  planner: boolean;
}

export interface Stop {
  id:          number;
  day_id:      number;
  time_label:  string | null;
  tag:         Tag;
  tag_color:   TagColor;
  title:       string;
  body_md:     string;
  is_optional: boolean;
  /** Optional stops only (review G): 'extra' (default) an add-on in time order;
   *  'instead' replaces replaces_stop_id and sits under it; 'swap' is another
   *  way to do the day and sits at the top. maybe_head overrides the heading. */
  maybe_kind?: 'extra' | 'instead' | 'swap' | null;
  replaces_stop_id?: number | null;
  maybe_head?: string | null;
  sort_order:  number;
  /** "3½ h · 2 changes", shown on a travel stop's pill. */
  duration_label?: string | null;
  /** When a journey arrives, as the ticket shows it: "4:30pm JST · Fri", "12:45pm PT".
   *  A zone after the time marks a trip that crosses zones. */
  arrive_label?: string | null;
  /** Plane Lab aircraft id ("787-10") on a Flight stop: shows a See the plane link. */
  aircraft?:   string | null;
  /** On an optional stop: how long it takes or where it fits. */
  fit_label?:  string | null;
  /** An optional stop moved into the plan from the "if there's time" list. */
  added?:      boolean;
  /** Dinner choices. A stop with options renders the vote cards. */
  options?:    DinnerOption[];
  /** Trip alerts (lib/tripAlerts): the lock-screen body, minutes of lead, or off. */
  alert_md?: string | null;
  alert_lead?: number | null;
  alert_off?: boolean | null;
  /** On a trip that splits: whose stop this is ("Dez", "Nathan"). Null = everyone. */
  who?: string | null;
  /** Destination dress (sql/2026-11-15-koji-stop-dress.sql). Ticket details, shown
   *  only on a stop that already renders as a JourneyTicket: the stations in the
   *  local script (岡山, 博多), the train ("のぞみ Nozomi 21"), the car and seat. */
  from_local?:    string | null;
  to_local?:      string | null;
  service_label?: string | null;
  seat_label?:    string | null;
  /** The stations in Latin letters ("Gora", "West Kowloon"). They lead on the
   *  ticket, on any trip; the local names ride beside them, smaller. */
  from_name?:     string | null;
  to_name?:       string | null;
  /** A phrase for the Say it (Japan) / Show it (China) chip: the local script,
   *  how to say it (romaji / pinyin) and the English. say_local turns the chip on. */
  say_local?:     string | null;
  say_reading?:   string | null;
  say_gloss?:     string | null;
  /** The stub (sql/2026-11-15-koji-stop-thread.sql, TravelStub): a short hop
   *  drawn as the ticket's torn-off end instead of a card. hop_mode turns it on
   *  and picks the glyph; hop_line is the line under the title; line_color is
   *  the operator's own colour for the line (#RRGGBB), else the day's accent. */
  hop_mode?:      HopMode | null;
  hop_line?:      string | null;
  line_color?:    string | null;
  /** Finished trips only, attached on the server (lib/finished). */
  photos?:        StopPhoto[];
  /** Deadlines: this stop's fixed points (koji_fixed, public read), by sort_order. */
  fixed?:         Fixed[];
  /** Multi-leg journeys (lib/legs.ts): the rides inside one ticket, in order,
   *  and the dropdown's label ("3 trains, then the ferry"). Fewer than two
   *  legs, or null: the ticket renders as before. */
  legs?:          Leg[] | null;
  legs_label?:    string | null;
}

/** One ride inside a journey ticket (koji_stops.legs). Times are 24-hour
 *  "HH:MM" in the day's own zone. Exactly one leg is `main`. */
export interface Leg {
  mode:   'train' | 'ferry' | 'bus' | 'walk';
  dep:    string;
  arr:    string;
  from:   string;
  to:     string;
  label:  string;
  sub?:   string | null;
  platform?: string | null;
  main?:  boolean;
  /** How to get from this leg to the next ("Walk to Uno Port"). */
  transfer_note?: string | null;
}

/** A time on a stop that can't move (koji_fixed; see lib/deadlines.ts). */
export interface Fixed {
  id:         number;
  stop_id:    number;
  /** "5:35pm" */
  at:         string;
  level:      'hard' | 'soft';
  label:      string;
  note:       string | null;
  leave_by:   string | null;
  leave_from: string | null;
  /** Card footer: the chip ("Closes 4:30") and the line beside it. */
  chip:       string | null;
  line:       string | null;
  /** "If you miss it" box. */
  miss_md:    string | null;
  sort_order: number;
  /** A working time, not booked yet: shown with "working time", no pushes. */
  tentative?: boolean | null;
}

export type HopMode = 'train' | 'metro' | 'bus' | 'taxi' | 'car' | 'walk' | 'boat';

// ── STAYS ───────────────────────────────────────────────────────────────────
// One row per place you sleep. Drives the stays strip in the hero, the town
// colour under each day pill, and the chapter heading before each town's first
// day. A stay covers the nights check_in .. check_in + nights - 1.
export type StayColor = 'blue' | 'green' | 'violet' | 'rose' | 'teal' | 'red' | 'amber' | 'olive';
export const STAY_COLORS: StayColor[] = ['blue', 'green', 'violet', 'rose', 'teal', 'red', 'amber', 'olive'];

export interface Stay {
  id:          number;
  trip_id:     number;
  place:       string;
  local_name:  string | null;
  check_in:    string;
  nights:      number;
  color:       StayColor;
  hotel:       string | null;
  hotel_query: string | null;
  booked:      boolean;
  desk_hours:  string | null;
  /** For the driver card (review C): the name and address as a taxi reads them. */
  hotel_ja?:   string | null;
  address_ja?: string | null;
  address_en?: string | null;
  phone?:      string | null;
  intro_md:    string | null;
  photo_url:   string | null;
  /** CSS object-position for the stay photo ("50% 30%"); null = centre. See Stays.tsx. */
  photo_focus?: string | null;
  sort_order:  number;
  /** On a trip that splits: the one traveller who sleeps here ("Ana"). Null =
   *  everyone. Resolved per page by `staysFor` / `wholeTripStays` in lib/parts. */
  who?:        string | null;
  /** Where the stay is. Only a traveller's own stay uses them: on their part
   *  page, the days they spend there take its weather (lib/parts). */
  lat?:        number | null;
  lng?:        number | null;
  /** A short neighbourhood ("Lancaster Gate", "Ebisu"): the second line on a
   *  stays-strip tile when the trip sleeps in the same place twice (Stays.tsx
   *  stayQualifier). Null = none. */
  area?:       string | null;
}

// ── DINNER VOTES ────────────────────────────────────────────────────────────
// Options hang off a dinner stop. `source` keeps the family's picks ahead of
// Claude's suggestions; `status` is set by hand (SQL or chat), never from the
// public page: 'booked' closes the vote, 'held' marks a placeholder.
export interface DinnerOption {
  id:            number;
  stop_id:       number;
  sort_order:    number;
  name:          string;
  maps_query:    string;
  price:         string | null;
  kind:          string | null;
  draw:          string | null;
  order_md:      string | null;
  booking_url:   string | null;
  phone:         string | null;
  note:          string | null;
  walk_in:       boolean;
  source:        'family' | 'claude';
  status:        'option' | 'held' | 'booked';
  booked_detail: string | null;
  why_md:        string | null;
  food_md:       string | null;
  getting_there: string | null;
  menu_url:      string | null;
}

export interface DinnerVote {
  stop_id:   number;
  option_id: number;
  voter:     string;
  round:     number;
}

// ── VERDICTS ────────────────────────────────────────────────────────────────
// Nathan's private "was it worth it" call on a place. Never read with the anon
// client: the table has RLS on and no policies, and every access goes through
// /api/verdicts. See sql/2026-11-08-koji-verdicts.sql.

export type VerdictValue = 'back' | 'once' | 'skip';
export type VerdictSource = 'stop' | 'app' | 'share' | 'photo';

export interface Verdict {
  id:         number;
  client_key: string;
  trip_id:    number;
  day_id:     number | null;
  stop_id:    number | null;
  title:      string;
  maps_url:   string | null;
  source_url: string | null;
  verdict:    VerdictValue | null;
  note:       string | null;
  source:     VerdictSource;
  visited_on: string | null;
  created_at: string;
  updated_at: string;
}

// mapsSearchUrl lives in lib/maps.ts: importing it from here pulled the whole
// Supabase client into every reader's trip page. Re-exported for server code.
export { mapsSearchUrl } from './maps';

// ── KOMA ────────────────────────────────────────────────────────────────────
// The shooting plan. Hidden rather than locked: the mode is reached by a
// long-press on the aperture mark in the header, the same call daizu makes for
// /barista. Reads are public so it works without being logged in and survives
// in the service-worker cache offline.

export type ShotType =
  | 'compression' | 'detail' | 'rhythm' | 'moment'
  | 'macro' | 'wildlife' | 'night' | 'portrait';

/** A fixed set (DB check constraint since 2026-11-11). Times are never stored:
 *  lib/shotLight.ts works the window out from the sun for the place and date. */
export type ShotLight = 'golden' | 'blue' | 'morning' | 'midday' | 'afternoon' | 'night' | 'any';
export type ShotPriority = 'must' | 'want' | 'maybe';
export type ShotStatus = 'planned' | 'got' | 'missed' | 'skipped';

/**
 * A roll is one outing's worth of frames. It either hangs off a koji trip day,
 * or stands alone with its own date and coordinates — which is all the sun
 * chart needs. Balboa Park on a Sunday is as much a roll as a trip day is.
 */
export interface Roll {
  id:             number;
  slug:           string;
  title:          string;
  subtitle:       string | null;
  roll_date:      string | null;
  lat:            number | null;
  lng:            number | null;
  tz:             string | null;
  location_label: string | null;
  notes_md:       string | null;
  sort_order:     number;
}

export interface Shot {
  id:          number;
  /** Exactly one of trip_id / roll_id is set — enforced by a check constraint. */
  trip_id:     number | null;
  roll_id:     number | null;
  day_id:      number | null;
  stop_id:     number | null;
  title:       string;
  subtitle:    string | null;
  shot_type:   ShotType | null;
  lens:        string | null;
  focal_hint:  string | null;
  light:       ShotLight | null;
  /** One of the trip's big shots: shown in the owner's itinerary on its stop
   *  (stop_id), or by its time when it has no stop. */
  in_itinerary: boolean;
  at_time:     string | null;
  position_md: string | null;
  tech_md:     string | null;
  notes_md:    string | null;
  ref_url:     string | null;
  /** Attribution for ref_url — required by the CC licences these come under. */
  ref_credit:  string | null;
  /** Hand-written Google Maps link. A fallback only: it names a venue, and
   *  several frames share one. Prefer lat/lng, which name the standing point. */
  scout_url:   string | null;
  /** Composition diagram spec, drawn by KomaSketch when there is no photo. */
  sketch:      string | null;
  /** The standing point — not the venue. Null unless derived from a real
   *  location; a guessed coordinate sends you to the wrong corner with
   *  confidence. Set together or not at all (checked in the database). */
  lat:         number | null;
  lng:         number | null;
  /** Direction of view, degrees from true north. Null unless derived from
   *  real coordinates — a guessed bearing prints a confident wrong sentence. */
  bearing:     number | null;
  /** Street View coverage at lat/lng, checked by hand. null = never checked,
   *  false = checked and absent. The deep link does not fail closed: with no
   *  coverage Google snaps to the nearest user photosphere, so the button has
   *  to be gated on a real check rather than on having a coordinate. */
  pano_ok:     boolean | null;
  /** The exact panorama that check confirmed. Pinning it means the link opens
   *  what was verified, not whatever Maps picks as nearest on the day. */
  pano_id:     string | null;
  priority:    ShotPriority;
  status:      ShotStatus;
  status_note: string | null;
  sort_order:  number;
  /** 'spot' is a place to stand. 'area' is a neighbourhood to wander with the
   *  camera out: lat/lng is its middle, radius_m its reach, look_md a few
   *  things to look for, and bearing stays null. */
  kind:        'spot' | 'area';
  radius_m:    number | null;
  look_md:     string | null;
}

/**
 * What to put in the bag, written by hand rather than derived from the frames.
 * The derived list only knows what was planned, so a day with one frame on it
 * gives confident, wrong advice — and it can never know about the dinner, the
 * museum you wander into, or the five miles of walking between them.
 */
export interface Carry {
  id:      number;
  day_id:  number | null;
  roll_id: number | null;
  /** In carry order, longest first. Drives the lens icons and the total weight. */
  lenses:  string[];
  body_md: string;
}

/**
 * Everything koma can open, in one list: standalone rolls *and* the trips that
 * have frames planned against them. A trip day is a roll that happens to hang
 * off an itinerary, so /koma is the single way in to all of it.
 */
export interface KomaEntry {
  kind:      'roll' | 'trip';
  slug:      string;
  title:     string;
  subtitle:  string | null;
  location:  string | null;
  date:      string | null;
  date_end:  string | null;
  days:      number;
  frames:    number;
  got:       number;
  href:      string;
}

export async function getKomaEntries(): Promise<KomaEntry[]> {
  const admin = supabaseAdmin();
  const [rollsRes, tripsRes, shotsRes, daysRes] = await Promise.all([
    admin.from('koma_rolls').select('*').order('sort_order'),
    supabase.from('koji_trips').select('id, slug, title, subtitle, location, date_start, date_end')
      .eq('published', true),
    admin.from('koma_shots').select('roll_id, trip_id, status'),
    supabase.from('koji_days').select('trip_id'),
  ]);
  if (rollsRes.error) throw rollsRes.error;

  const shots = shotsRes.data ?? [];
  const count = (pred: (s: { roll_id: number | null; trip_id: number | null }) => boolean) => {
    const mine = shots.filter(pred as never);
    return { frames: mine.length, got: mine.filter((s: { status: string }) => s.status === 'got').length };
  };

  const rolls: KomaEntry[] = (rollsRes.data ?? []).map((r: Roll) => ({
    kind: 'roll', slug: r.slug, title: r.title, subtitle: r.subtitle,
    location: r.location_label, date: r.roll_date, date_end: null, days: 1,
    ...count(s => s.roll_id === r.id),
    href: `/koma/${r.slug}`,
  }));

  const dayCounts = (daysRes.data ?? []).reduce<Record<number, number>>((acc, d: { trip_id: number }) => {
    acc[d.trip_id] = (acc[d.trip_id] ?? 0) + 1;
    return acc;
  }, {});

  const trips: KomaEntry[] = (tripsRes.data ?? [])
    .map((t: { id: number; slug: string; title: string; subtitle: string | null; location: string | null; date_start: string | null; date_end: string | null }) => ({
      kind: 'trip' as const, slug: t.slug, title: t.title, subtitle: t.subtitle,
      location: t.location, date: t.date_start, date_end: t.date_end,
      days: dayCounts[t.id] ?? 0,
      ...count(s => s.trip_id === t.id),
      href: `/trips/${t.slug}#koma`,
    }))
    .filter(e => e.frames > 0);

  // Soonest first; anything undated sits at the end, since it is a someday.
  return [...trips, ...rolls].sort((a, b) => {
    if (a.date && b.date) return a.date.localeCompare(b.date);
    if (a.date) return -1;
    if (b.date) return 1;
    return a.title.localeCompare(b.title);
  });
}

export async function getRollBySlug(slug: string): Promise<{
  roll: Roll; shots: Shot[]; carry: Carry | null;
} | null> {
  const admin = supabaseAdmin();
  const { data: roll, error } = await admin
    .from('koma_rolls')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  if (!roll) return null;

  const { data: shots } = await admin
    .from('koma_shots')
    .select('*')
    .eq('roll_id', roll.id)
    .order('sort_order');

  const { data: carry } = await admin
    .from('koma_carry')
    .select('*')
    .eq('roll_id', roll.id)
    .maybeSingle();

  return {
    roll: roll as Roll,
    shots: (shots as Shot[]) ?? [],
    carry: (carry as Carry | null) ?? null,
  };
}

/**
 * A trip's shots and carry lists. Server only, and only ever behind the
 * koji_admin cookie (GET /api/koma/shots): since 2026-11-11 the koma tables
 * have no public read policy and nothing koma rides in the trip page, so a
 * shared link, a part link or the anon key shows none of it. See CLAUDE.md.
 */
export async function getKomaForTrip(tripId: number): Promise<{ shots: Shot[]; carry: Carry[] }> {
  const admin = supabaseAdmin();
  const { data: days } = await admin.from('koji_days').select('id').eq('trip_id', tripId);
  const dayIds = (days ?? []).map((d: { id: number }) => d.id);
  const [shotsRes, carryRes] = await Promise.all([
    admin.from('koma_shots').select('*').eq('trip_id', tripId).order('sort_order'),
    dayIds.length
      ? admin.from('koma_carry').select('*').in('day_id', dayIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (shotsRes.error) throw shotsRes.error;
  return { shots: (shotsRes.data as Shot[]) ?? [], carry: (carryRes.data as Carry[]) ?? [] };
}

// ── DATA FETCHING ───────────────────────────────────────────────────────────

export async function getTrips(): Promise<Trip[]> {
  const { data, error } = await supabase
    .from('koji_trips')
    .select('*')
    .eq('published', true)
    .order('sort_order');
  if (error) throw error;
  return data ?? [];
}

/** One trip's stays, for the home page's next-trip card. Empty on any error.
 *  Every row, one-traveller stays included: pass them through `wholeTripStays`
 *  or `slicePart` (lib/parts) before showing them. */
export async function getStays(tripId: number): Promise<Stay[]> {
  const { data } = await supabase
    .from('koji_stays')
    .select('*')
    .eq('trip_id', tripId)
    .order('check_in')
    .order('sort_order');
  return (data as Stay[]) ?? [];
}

export async function getTripBySlug(slug: string): Promise<{
  trip: Trip;
  logistics: Logistics[];
  days: Day[];
  stays: Stay[];
  /** Per stop id, from koji_bookings: the flag only (getReservedFlags). */
  reserved: Record<number, ReservedFlag>;
} | null> {
  const { data: trip, error } = await supabase
    .from('koji_trips')
    .select('*')
    .eq('slug', slug)
    .eq('published', true)
    .maybeSingle();
  // A network/RLS error is not "no such trip". Throwing keeps the last good
  // prerendered copy in place instead of replacing it with a 404. That was
  // wishful until `generateStaticParams` landed below — without it the route
  // had no prerendered copy to keep.
  if (error) throw error;
  if (!trip) return null;

  const { data: logistics } = await supabase
    .from('koji_logistics')
    .select('*')
    .eq('trip_id', trip.id)
    // Book ahead is the owner's to-do list: never in the public page
    // (the read policy excludes it too). The owner loads it from /api/logistics/book.
    .neq('column_key', 'book')
    .order('column_key')
    .order('sort_order');

  const { data: days } = await supabase
    .from('koji_days')
    .select('*, stops:koji_stops(*, fixed:koji_fixed(*))')
    .eq('trip_id', trip.id)
    .order('sort_order')
    .order('sort_order', { referencedTable: 'koji_stops' });
  // Fixed points in their own order (sorted here, not by a nested-nested order).
  for (const d of (days ?? []) as Day[]) for (const st of d.stops ?? []) {
    if (st.fixed?.length) st.fixed.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    else delete st.fixed;
  }

  // koma's shots and carry lists are NOT loaded here: this payload is the
  // public, prerendered page that shared and part links get. The owner's phone
  // fetches them from /api/koma/shots instead (lib/komaData.ts).

  // Dinner options ride along with their stops: public read, prerendered, so
  // the cards work offline. Votes are fetched live instead.
  const stopIds = (days ?? []).flatMap((d: { stops?: { id: number }[] }) => (d.stops ?? []).map(st => st.id));
  const { data: options } = stopIds.length
    ? await supabase.from('koji_dinner_options').select('*').in('stop_id', stopIds).order('sort_order')
    : { data: [] };
  const byStop = new Map<number, DinnerOption[]>();
  for (const o of (options as DinnerOption[]) ?? []) {
    const list = byStop.get(o.stop_id) ?? [];
    list.push(o);
    byStop.set(o.stop_id, list);
  }
  for (const d of (days ?? []) as Day[]) {
    for (const st of d.stops ?? []) {
      const opts = byStop.get(st.id);
      if (opts) st.options = opts;
    }
  }

  // A missing table or a blip here should cost the strip, not the page.
  const { data: stays } = await supabase
    .from('koji_stays')
    .select('*')
    .eq('trip_id', trip.id)
    .order('check_in')
    .order('sort_order');

  const reserved = await getReservedFlags(stopIds);
  // A trip that's over keeps "Reserved" but loses "Book ahead": a record has no
  // to-dos. Judged here on the server's UTC date with a day's grace, so every
  // phone already counts the trip as past (the page's tripOver) by then.
  const last = trip.date_end || trip.date_start;
  if (last) {
    const cutoff = new Date();
    cutoff.setUTCDate(cutoff.getUTCDate() - 1);
    if (last < cutoff.toISOString().slice(0, 10)) {
      for (const id of Object.keys(reserved)) if (reserved[+id] === 'needed') delete reserved[+id];
    }
  }

  return {
    trip,
    logistics: logistics ?? [],
    days: (days as Day[]) ?? [],
    stays: (stays as Stay[]) ?? [],
    reserved,
  };
}

// ── RESERVED CORNERS ────────────────────────────────────────────────────────
// A stop with a booking linked to it (koji_bookings.stop_id) gets a torn corner
// on its card: "Reserved" once booked, "Book ahead" until then. koji_bookings
// is private (RLS on, no policies), so the anon client sees nothing; this reads
// it with the service key, on the server only, during the trip page's
// prerender, the same as getRollBySlug and getNotes. Only the flag map leaves
// this function: no titles, notes, URLs or dates ever reach the page.
// Trains, flights and hotels already have their own tickets and stay headings.
// A skipped booking draws nothing. Any failure costs the corners, not the page.

export type ReservedFlag = 'booked' | 'needed';

export async function getReservedFlags(stopIds: number[]): Promise<Record<number, ReservedFlag>> {
  const out: Record<number, ReservedFlag> = {};
  if (!stopIds.length || !process.env.SUPABASE_SERVICE_KEY) return out;
  try {
    const { data, error } = await supabaseAdmin()
      .from('koji_bookings')
      .select('stop_id, kind, status')
      .in('stop_id', stopIds)
      .not('kind', 'in', '(train,flight,hotel)');
    if (error || !data) return out;
    for (const b of data as { stop_id: number | null; kind: string; status: string }[]) {
      if (b.stop_id == null || b.status === 'skipped') continue;
      // Several bookings on one stop: it reads Reserved only once all are booked.
      out[b.stop_id] = b.status === 'booked' && out[b.stop_id] !== 'needed' ? 'booked' : 'needed';
    }
  } catch {
    return {};
  }
  return out;
}

// ── STOP PHOTOS ─────────────────────────────────────────────────────────────
// koji_photos (sql/2026-12-06-koji-stop-photos.sql) is RLS on with no
// policies, so it is read here with the service key and only the public
// fields go on. Finished trips only: the pages call this behind showFinished.
const PHOTO_BASE = `${url}/storage/v1/object/public/koji-photos/`;

export async function getStopPhotos(tripId: number): Promise<Map<number, StopPhoto[]>> {
  const out = new Map<number, StopPhoto[]>();
  if (!process.env.SUPABASE_SERVICE_KEY) return out;
  try {
    const { data, error } = await supabaseAdmin()
      .from('koji_photos')
      .select('stop_id, title, storage_path, width, height, focus, sort_order, on_planner')
      .eq('trip_id', tripId)
      .not('stop_id', 'is', null)
      .order('sort_order');
    if (error || !data) return out;
    for (const r of data as { stop_id: number; title: string | null; storage_path: string; width: number; height: number; focus: string | null; on_planner: boolean }[]) {
      const large = PHOTO_BASE + r.storage_path;
      const photo: StopPhoto = {
        src: large.replace('/2000/', '/900/'), large,
        width: r.width, height: r.height, focus: r.focus, alt: r.title ?? '', planner: r.on_planner,
      };
      out.set(r.stop_id, [...(out.get(r.stop_id) ?? []), photo]);
    }
  } catch {
    return new Map();
  }
  return out;
}

// ── PRERENDERING ────────────────────────────────────────────────────────────
// A dynamic segment with no `generateStaticParams` cannot be prerendered, so
// `export const revalidate` had nothing to attach to and every trip page ran
// five sequential queries at request time with no cached fallback. These give
// Next the slugs to build.
//
// Both swallow errors: a Supabase blip during a build should degrade to
// on-demand rendering, which is what we had before, not fail the deploy.
// `dynamicParams` stays at its default, so a slug added after the build still
// renders on request.

export async function getTripSlugs(): Promise<string[]> {
  try {
    const { data } = await supabase.from('koji_trips').select('slug').eq('published', true);
    return (data ?? []).map((t: { slug: string }) => t.slug);
  } catch {
    return [];
  }
}

/** Every published trip's parts, for prerendering /trips/<slug>/<part>. */
export async function getTripPartParams(): Promise<{ slug: string; part: string }[]> {
  try {
    const { data } = await supabase.from('koji_trips').select('slug, parts').eq('published', true);
    return (data ?? []).flatMap((t: { slug: string; parts: TripPart[] | null }) =>
      (t.parts ?? []).map(p => ({ slug: t.slug, part: p.key })));
  } catch {
    return [];
  }
}


// ── REFERENCE NOTES ─────────────────────────────────────────────────────────
// Frames answer "what is the picture"; notes answer "how does this behave".
// They belong to no trip and no roll on purpose — a shutter speed for a moving
// subject is the same in Balboa Park and in Bourton-on-the-Water, and pinning
// it to an outing would mean writing it out again for the next one.

export interface Note {
  id:         number;
  slug:       string;
  title:      string;
  subtitle:   string | null;
  /** The kerb layer: settings, pivots, tables. Every number lives here. */
  field_md:   string | null;
  /** The reading layer: the arguments. Shown only in read mode. */
  body_md:    string;
  sort_order: number;
  /** Position in the plane read, which is a course and not a lookup, so it
   *  differs from sort_order. Null omits the note from the continuous read. */
  read_order: number | null;
}

/** Published notes in shelf order. Swallows errors so the page degrades to
 *  empty rather than 500ing in the field, where it is least recoverable. */
export async function getNotes(): Promise<Note[]> {
  const { data, error } = await supabaseAdmin()
    .from('koma_notes')
    .select('id, slug, title, subtitle, field_md, body_md, sort_order, read_order')
    .eq('published', true)
    .order('sort_order');
  if (error) return [];
  return (data as Note[]) ?? [];
}
