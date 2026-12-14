// ─────────────────────────────────────────────────────────────────────────────
// Parts: a trip cut down to a run of dates, for sharing. Marshall gets the
// family week, Dez gets the days she's there, a friend asking about a first
// trip to Japan gets whichever stretch makes the best example.
//
// A part is a filter on dates, not a privacy boundary: the page links back to
// the whole trip. Days, stays and logistics are trimmed here, on the server,
// so the part page prerenders like any trip page and TripView needs nothing
// special beyond the "whole trip" link.
// ─────────────────────────────────────────────────────────────────────────────

import type { Day, Logistics, Stay, Trip, TripPart } from '@/lib/supabase';
import { outIsOthers } from '@/lib/dayFold';

function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b + 'T00:00').getTime() - new Date(a + 'T00:00').getTime()) / 86400000);
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = '(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*';
const RANGE_RE = new RegExp(`\\b${MONTH_RE}\\s+(\\d{1,2})(?:\\s*[-–]\\s*(?:${MONTH_RE}\\s+)?(\\d{1,2}))?\\b`);

/**
 * The dates a logistics row is about, read from its text: "Mar 19-23 - hotel",
 * "**JL 55** - Thu, Mar 19 - ORD to NRT", "through Mar 7". Null when the row
 * names no date (IC card tips, luggage notes), which keeps it in every part.
 */
function rowDates(text: string, year: number): { start: string; end: string; range: boolean } | null {
  const m = RANGE_RE.exec(text);
  if (!m) return null;
  const iso = (mon: string, day: string) =>
    `${year}-${String(MONTHS.indexOf(mon.slice(0, 3).toLowerCase()) + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
  const start = iso(m[1], m[2]);
  const end = m[4] ? iso(m[3] ?? m[1], m[4]) : start;
  return { start, end, range: !!m[4] };
}

export function findPart(trip: Trip, key: string): TripPart | null {
  return (trip.parts ?? []).find(p => p.key === key) ?? null;
}

/** Whether a part holds the trip's first and last days. The first and last
 *  lines of a dressed trip (itte kimasu / tadaima) belong to those days, so a
 *  part shows them only if it contains them. */
export function partEnds(trip: Trip, dayCount: number, part: TripPart): { opensTrip: boolean; endsTrip: boolean } {
  const start = trip.date_start;
  const lastDate = start ? addDays(start, dayCount - 1) : null;
  return { opensTrip: !!start && part.from <= start, endsTrip: !!lastDate && part.to >= lastDate };
}

// ── WHO SLEEPS WHERE ────────────────────────────────────────────────────────
// On a trip that splits, a stay can belong to one traveller (koji_stays.who),
// e.g. the night one of them sleeps in another city before flying home.
// Each page resolves its own list of beds once, here on the server, and
// everything downstream (strip, stay headings, day colours, the check-in card,
// the driver card, Tonight, night numbers, the home card) just reads it:
//   - a part with `who`: shared stays plus that traveller's own;
//   - the whole trip, and parts without `who`: shared stays plus the stays of
//     travellers who have no part of their own (the owner's). A traveller who
//     has a part sees their own bed there; on the whole trip it stays a stop.
// An own stay takes its nights from any shared stay it overlaps, so no night
// is counted twice. A shared stay cut in two by one keeps its longer piece
// (it can't keep both under one id); trips don't do that today.

/** The travellers who have a part of their own ("Ana"). */
function partTravellers(trip: Trip): Set<string> {
  return new Set((trip.parts ?? []).map(p => p.who).filter((w): w is string => !!w));
}

/** Shared stays plus the ones `isMine` says are this view's, without overlaps. */
export function staysFor(stays: Stay[], isMine: (who: string) => boolean): Stay[] {
  if (!stays.some(s => s.who)) return stays;
  const own = stays.filter(s => s.who && isMine(s.who));
  const taken = new Set(own.flatMap(s => Array.from({ length: s.nights }, (_, k) => addDays(s.check_in, k))));
  const out: Stay[] = [];
  for (const s of stays) {
    if (s.who) { if (isMine(s.who)) out.push(s); continue; }
    // Runs of this stay's nights that nobody's own stay has taken.
    const runs: string[][] = [];
    for (let k = 0; k < s.nights; k++) {
      const night = addDays(s.check_in, k);
      if (taken.has(night)) { runs.push([]); continue; }
      if (!runs.length) runs.push([]);
      runs[runs.length - 1].push(night);
    }
    const best = runs.reduce<string[]>((a, r) => (r.length > a.length ? r : a), []);
    if (!best.length) continue;
    out.push(best.length === s.nights ? s : { ...s, check_in: best[0], nights: best.length });
  }
  return out.sort((a, b) => a.check_in.localeCompare(b.check_in) || a.sort_order - b.sort_order);
}

/** The stays the whole trip shows (and any part without `who`). */
export function wholeTripStays(trip: Trip, stays: Stay[]): Stay[] {
  const theirs = partTravellers(trip);
  return staysFor(stays, who => !theirs.has(who));
}

/** Great-circle km between two points; near enough for "same city". */
function km(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const r = Math.PI / 180;
  const x = Math.sin(((bLat - aLat) * r) / 2) ** 2
    + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLng - aLng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

export function slicePart<T extends { trip: Trip; days: Day[]; stays: Stay[]; logistics: Logistics[] }>(
  data: T,
  part: TripPart,
): T {
  const { trip } = data;
  const beds = part.who ? staysFor(data.stays, who => who === part.who) : wholeTripStays(trip, data.stays);
  if (!trip.date_start) return { ...data, stays: beds };
  const { from, to } = part;

  // Days are one per date, in order from date_start.
  // A part for one person drops the stops marked for someone else, so the
  // day the trip splits ends with their own journey, not the other's evening.
  const mine = (s: { who?: string | null }) => !part.who || !s.who || s.who === part.who;
  const dated = data.days
    .map((d, i) => ({ d, date: addDays(trip.date_start!, i) }))
    .filter(({ date }) => date >= from && date <= to)
    .map(({ d, date }) => {
      if (!part.who || !d.stops) return { date, d };
      const kept = d.stops.filter(mine), dropped = d.stops.filter(s => !mine(s));
      // The out-the-door time and its alarm go with the other traveller's
      // journey when that is what sets them (lib/dayFold outIsOthers).
      const out = outIsOthers(d, kept, dropped) ? { out_by: null, out_note: null, out_hard: false, ready_min: null } : {};
      return { date, d: { ...d, stops: kept, ...out } };
    });

  // A stay counts if any of its nights falls before the last day; clip it to
  // the part so the strip and headings say "3 nights", not the whole run.
  const stays = beds
    .filter(s => s.check_in < to && addDays(s.check_in, s.nights) > from)
    .map(s => {
      const start = s.check_in < from ? from : s.check_in;
      const out = addDays(s.check_in, s.nights);
      const end = out > to ? to : out;
      return { ...s, check_in: start, nights: daysBetween(start, end) };
    });

  // Weather follows the traveller to their own bed. The days around one of
  // their own stays that has coordinates take its place: every night there,
  // and the morning after unless another stay opens that day (that day is the
  // next stay's, as everywhere else in the app: the day you move belongs to
  // where you sleep). Day rows are shared, so on the whole trip they stay
  // the other traveller's. The zone comes from the trip's nearest
  // day within 50 km of the stay, when there is one, so the driver card and
  // the stay mark use that city's script.
  const swap = new Map<string, Stay>();
  if (part.who) {
    for (const s of stays) {
      if (s.who !== part.who || s.lat == null || s.lng == null || s.nights < 1) continue;
      for (let k = 0; k < s.nights; k++) swap.set(addDays(s.check_in, k), s);
      const out = addDays(s.check_in, s.nights);
      if (!stays.some(o => o.check_in === out)) swap.set(out, s);
    }
  }
  const zoneNear = (lat: number, lng: number): string | null => {
    let best: { tz: string; d: number } | null = null;
    for (const d of data.days) {
      if (d.lat == null || d.lng == null || !d.tz) continue;
      const dist = km(lat, lng, Number(d.lat), Number(d.lng));
      if (dist < 50 && (!best || dist < best.d)) best = { tz: d.tz, d: dist };
    }
    return best?.tz ?? null;
  };
  const days = dated.map(({ d, date }) => {
    const s = swap.get(date);
    if (!s) return d;
    const lat = Number(s.lat), lng = Number(s.lng);
    return { ...d, lat, lng, location_label: s.place, tz: zoneNear(lat, lng) ?? d.tz };
  });

  // Logistics keep undated rows and rows that touch the part, with a day of
  // grace before it for the flights that get everyone there. The book-ahead
  // list is the owner's to-do list, so a shared part leaves it out.
  const kept = new Set(stays.map(s => s.id));
  const gone = data.stays.filter(s => !kept.has(s.id) && s.check_in >= from && s.check_in < to);
  const year = Number(trip.date_start.slice(0, 4));
  const grace = addDays(from, -1);
  const logistics = data.logistics.filter(l => {
    if (l.column_key === 'book') return false;
    const r = rowDates(`${l.label} ${l.value_md}`, year);
    if (!r) return true;
    // A hotel run that starts on the last day is the next leg, not this one;
    // a flight on the last day is how this part ends.
    if (!(r.end >= grace && (r.range ? r.start < to : r.start <= to))) return false;
    // On a part for one traveller, a hotel row for a stay that is someone
    // else's bed here (the hotel the other traveller checks into the day
    // they part) goes with it: same town at the start of the label, same
    // check-in date. Rows aren't linked to stays, so that pair is the match.
    return !(part.who && l.category === 'hotel' && gone.some(g => r.start === g.check_in && l.label.trim().startsWith(g.place)));
  });

  const nights = daysBetween(from, to);
  const towns = stays.map(s => s.place).filter((p, i, a) => i === 0 || a[i - 1] !== p);

  return {
    ...data,
    trip: {
      ...trip,
      date_start: from,
      date_end: to,
      subtitle: part.subtitle ?? trip.subtitle,
      eyebrow: trip.eyebrow.replace(/\d+\s+nights?/, `${nights} night${nights === 1 ? '' : 's'}`),
      meta: towns.length ? towns.join(' → ') : trip.meta,
    },
    days,
    stays,
    logistics,
  };
}
