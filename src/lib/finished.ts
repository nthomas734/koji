// ─────────────────────────────────────────────────────────────────────────────
// Finished trips: the family version ("what we did") and the planner version
// (the itinerary as it ran), both drawn by TripView. See CLAUDE.md "Finished
// trips". Pure helpers, safe for server and client: no Supabase import.
// ─────────────────────────────────────────────────────────────────────────────

import type { Day, Stay, Stop, StopPhoto, Trip } from './supabase';

/** The trip has `finished_view` on and its last day is more than a day behind
 *  the server's UTC date, so it is over everywhere on earth. Server side, like
 *  getReservedFlags' test: the prerendered page flips within a day of the end. */
export function showFinished(trip: Trip, now = new Date()): boolean {
  if (!trip.finished_view) return false;
  const last = trip.date_end || trip.date_start;
  if (!last) return false;
  const cutoff = new Date(now.getTime() - 24 * 3600 * 1000).toISOString().slice(0, 10);
  return last < cutoff;
}

/** A dinner (or any stop) still holding a shortlist: a sentence that opens with
 *  "in the running" ("The two in the running: …", "In the running: …").
 *  "…were the others in the running" mid-sentence is a decided stop. */
const SHORTLIST_RE = /(^|[.!?]\s+)(the \w+ )?in the running\b/i;

export function isShortlist(stop: Stop): boolean {
  return SHORTLIST_RE.test(stop.body_md ?? '');
}

/** An option nobody took. */
export function isSkipped(stop: Stop): boolean {
  return stop.is_optional && !stop.added;
}

/** Flights carry flight numbers in their titles; neither version shows them. */
export function isFlight(stop: Stop): boolean {
  return /^flight$/i.test(stop.tag ?? '');
}

/** Shifts and meetings (tag `Work`): neither version says anything about work. */
export function isWork(stop: Stop): boolean {
  return /^work$/i.test(stop.tag ?? '');
}

/** What happened: no flights, no work, no options nobody took, no open shortlists. */
export function tookPlace(stop: Stop): boolean {
  return !isFlight(stop) && !isWork(stop) && !isSkipped(stop) && !isShortlist(stop);
}

/** The planner keeps options (marked), shortlists included; flights and work go. */
export function plannerStop(stop: Stop): boolean {
  return !isFlight(stop) && !isWork(stop);
}

const CLOCK_RE = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i;

/** Minutes after midnight from a label holding a clock ("about 1:00pm", "9am"). */
export function clockMinutes(label: string | null | undefined): number | null {
  const m = label?.match(CLOCK_RE);
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3].toLowerCase() === 'pm') h += 12;
  return h * 60 + Number(m[2] ?? 0);
}

/** "2:25pm" reads oddly after the trip: a clock becomes part of the day.
 *  Labels with no clock ("morning", "late afternoon") are already soft. */
export function softTime(label: string | null | undefined): string | null {
  const min = clockMinutes(label);
  if (min == null) return label?.trim() || null;
  if (min < 11 * 60 + 30) return 'morning';
  if (min < 13 * 60) return 'midday';
  if (min < 16 * 60) return 'afternoon';
  if (min < 17 * 60 + 30) return 'late afternoon';
  if (min < 21 * 60) return 'evening';
  return 'night';
}

/** The day label's headline after the date ("Sat, Oct 17 - Stroud market…"). */
export function dayHeadline(label: string): string {
  const parts = label.split(/\s+[-–—]\s+/);
  return parts.length <= 1 ? label : parts.slice(1).join(', ');
}

export function dateOfDay(dateStart: string, index: number): string {
  const [y, m, d] = dateStart.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + index));
  return dt.toISOString().slice(0, 10);
}

const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });

/** "Sat, Oct 17" */
export const shortDay = (iso: string) => fmt(iso, { weekday: 'short', month: 'short', day: 'numeric' });
/** "Saturday" */
export const weekdayName = (iso: string) => fmt(iso, { weekday: 'long' });
/** "October 2026" */
export const monthYear = (iso: string) => fmt(iso, { month: 'long', year: 'numeric' });

/** The stay whose nights cover the night of this date, if any. */
export function stayOn(stays: Stay[], iso: string): Stay | null {
  return stays.find(s => iso >= s.check_in && iso < dateOfDay(s.check_in, s.nights)) ?? null;
}

const MAPS_LINK_RE = /\[([^\]]+)\]\((https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=[^)\s]+)\)/g;

export interface Place { name: string; url: string }

/** Every Google Maps search link in a body, in order. */
export function placesIn(md: string | null | undefined): Place[] {
  const out: Place[] = [];
  for (const m of (md ?? '').matchAll(MAPS_LINK_RE)) out.push({ name: m[1], url: m[2] });
  return out;
}

/** A body without its sentences about places nobody went to: the losing
 *  dinner options ("…were the others in the running") and the plan's guesses
 *  ("…was the one pencilled in"). */
function visitedText(md: string | null | undefined): string {
  // Links out of the way first, so "[St. John Bread and Wine](…)" is not split.
  const links: string[] = [];
  const flat = (md ?? '').replace(MAPS_LINK_RE, m => `\u0000${links.push(m) - 1}\u0000`);
  return flat.split(/(?<=[.!?;])\s+/)
    .filter(t => !/in the running|pencilled in/i.test(t))
    .join(' ')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => links[Number(i)]);
}

export interface PlaceGroup { area: string; places: Place[] }

/** Where everyone went, by area (the day's location_label, else the night's
 *  stay), each place once, in trip order. Only stops that happened count. */
export function placesByArea(days: Day[], stays: Stay[], dateStart: string | null): PlaceGroup[] {
  const groups: PlaceGroup[] = [];
  const seen = new Set<string>();
  days.forEach((day, i) => {
    const iso = dateStart ? dateOfDay(dateStart, i) : null;
    const area = day.location_label || (iso && stayOn(stays, iso)?.place) || 'Elsewhere';
    for (const stop of day.stops ?? []) {
      // Travel legs name stations, not places anyone went to.
      if (!tookPlace(stop) || /^travel$/i.test(stop.tag ?? '')) continue;
      for (const p of placesIn(visitedText(stop.body_md))) {
        const key = p.name.trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        let g = groups.find(x => x.area === area);
        if (!g) { g = { area, places: [] }; groups.push(g); }
        g.places.push(p);
      }
    }
  });
  return groups;
}

/** ["Cotswolds, 3 nights", "London, 7 nights"]: consecutive stays in one place merged. */
export function staysLine(stays: Stay[]): string[] {
  const runs: { place: string; nights: number }[] = [];
  for (const s of [...stays].sort((a, b) => a.check_in.localeCompare(b.check_in))) {
    const last = runs[runs.length - 1];
    if (last && last.place === s.place) last.nights += s.nights;
    else runs.push({ place: s.place, nights: s.nights });
  }
  return runs.map(r => `${r.place}, ${r.nights} night${r.nights === 1 ? '' : 's'}`);
}

// ── The two versions' data, shaped on the server ────────────────────────────
// Both versions are the trip page itself (TripView with a FinishedProvider);
// what each leaves out is taken out here, so it never reaches the browser.

/** A ticket or stub's own fields: without them a travel stop is a plain card. */
const TICKET_FIELDS = ['from_name', 'to_name', 'from_local', 'to_local', 'arrive_label', 'service_label', 'seat_label', 'hop_mode', 'hop_line', 'line_color'] as const;

/** The family version: what happened. No flights, no options nobody took, no
 *  open shortlists; clock times soften ("2:25pm" → "afternoon") and travel
 *  legs lose their tickets, so nothing reads like a booking. */
/** Up to three frames on a stop, as the mockup draws them. */
const FRAMES = 3;

export function familyDays(days: Day[], photos: Map<number, StopPhoto[]> = new Map()): Day[] {
  return days.map(day => ({
    ...day,
    stops: (day.stops ?? []).filter(tookPlace).map(stop => {
      // Its own words, less the sentences about places nobody went to.
      const s: Stop = { ...stop, time_label: softTime(stop.time_label), body_md: visitedText(stop.body_md), alert_md: null };
      for (const k of TICKET_FIELDS) (s as unknown as Record<string, unknown>)[k] = null;
      const mine = photos.get(stop.id);
      if (mine?.length) s.photos = mine.slice(0, FRAMES);
      return s;
    }),
  }));
}

/** koji has one owner. Trips he planned alone never name him in a `who`
 *  field, but stop titles still say "Nathan and Dez: …". */
const OWNER = 'Nathan';

const NOT_NAMES = /^(mom|dad|mum|grandma|grandpa)$/i;

/** First names from the trip's `who` fields ("Nathan & Dez" → Nathan, Dez),
 *  the "with …" list in its subtitle and its parts' subtitles ("solo, with
 *  Dez, Marshall and Francesca in the middle" → Dez, Marshall, Francesca), and
 *  the owner. Mom, Dad and the like are not names, and stay. */
function travellerNames(trip: Trip, days: Day[], stays: Stay[]): string[] {
  const out = new Set<string>([OWNER]);
  const add = (who: string | null | undefined) => {
    for (const n of (who ?? '').split(/\s*(?:&|,|\band\b)\s*/)) {
      const t = n.trim();
      if (/^[A-Z][a-z]+$/.test(t) && !NOT_NAMES.test(t)) out.add(t);
    }
  };
  // Only the first word of each piece after "with": "Francesca in the middle".
  const addWith = (subtitle: string | null | undefined) => {
    const list = subtitle?.split(/\bwith\b/)[1];
    if (!list) return;
    for (const piece of list.split(/\s*(?:&|,|\band\b)\s*/)) {
      const t = piece.trim().split(/\s+/)[0] ?? '';
      if (/^[A-Z][a-z]+$/.test(t) && !NOT_NAMES.test(t)) out.add(t);
    }
  };
  for (const d of days) for (const s of d.stops ?? []) add(s.who);
  for (const s of stays) add(s.who);
  addWith(trip.subtitle);
  for (const p of trip.parts ?? []) addWith(p.subtitle);
  return [...out];
}

/** Takes the travellers' first names out of a short label: "Soho for Nathan &
 *  Dez" → "Soho", "Nathan & Dez home" → "Home". */
export function withoutNames(text: string, names: string[]): string {
  if (!names.length) return text;
  const one = `(?:${names.map(n => n.replace(/[^A-Za-z]/g, '')).join('|')})`;
  const group = `${one}(?:\\s*(?:&|,|and)\\s*${one})*`;
  const out = text
    // "Nathan and Dez: the shinkansen to Hiroshima" → "The shinkansen to Hiroshima"
    .replace(new RegExp(`\\b${group}\\s*:\\s*`, 'g'), '')
    .replace(new RegExp(`\\s+for\\s+${group}\\b`, 'g'), '')
    .replace(new RegExp(`\\b${group}(?:'s)?\\s+`, 'g'), '')
    .replace(new RegExp(`\\b${group}\\b`, 'g'), '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s,]+$/, '')
    .replace(/^[\s,:;]+/, '')
    .trim();
  // Untouched labels keep their own case ("teamLab Borderless").
  if (!out || out === text.trim()) return text;
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** The planner version: the itinerary as it ran, for someone else. No flights
 *  (numbers) and no who; options stay, marked as the dashed maybes they were,
 *  and an open dinner shortlist becomes one of them ("dinner ideas"). Days
 *  left empty at either end (the flights) go, so the count is the trip on the
 *  ground. Each day is "A Saturday - Stroud market…": the weekday, never the
 *  date. Photos: scenery only, up to three a stop. */
export function planShape(trip: Trip, days: Day[], stays: Stay[], photos: Map<number, StopPhoto[]> = new Map()): { trip: Trip; days: Day[]; stays: Stay[] } {
  const names = travellerNames(trip, days, stays);
  const shaped = days.map((day, i) => {
    const head = withoutNames(dayHeadline(day.label), names);
    const lead = trip.date_start ? `A ${weekdayName(dateOfDay(trip.date_start, i))}` : `Day ${i + 1}`;
    return {
      ...day,
      label: head && head !== day.label ? `${lead} - ${head}` : lead,
      stops: (day.stops ?? []).filter(plannerStop).map(stop => {
        const s: Stop = { ...stop, who: null, alert_md: null, title: withoutNames(stop.title, names) };
        if (isShortlist(stop) && !stop.is_optional) Object.assign(s, { is_optional: true, added: false, maybe_kind: 'extra', maybe_head: 'dinner ideas' });
        const scenery = (photos.get(stop.id) ?? []).filter(p => p.planner);
        if (scenery.length) s.photos = scenery.slice(0, FRAMES);
        return s;
      }),
    };
  });
  let first = 0, last = shaped.length - 1;
  while (first < last && !shaped[first].stops.length) first++;
  while (last > first && !shaped[last].stops.length) last--;
  const kept = shaped.slice(first, last + 1);
  const start = trip.date_start ? dateOfDay(trip.date_start, first) : null;
  return {
    trip: {
      ...trip,
      title: trip.plan_title || 'Untitled plan',
      subtitle: `${kept.length} days`,
      date_start: start,
      date_end: start ? dateOfDay(start, kept.length - 1) : trip.date_end,
    },
    days: kept,
    stays: stays.map(s => ({ ...s, who: null })),
  };
}
