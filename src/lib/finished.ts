// ─────────────────────────────────────────────────────────────────────────────
// Finished trips: the family version ("what we did") and the planner version
// (the itinerary as it ran). See FinishedTrip.tsx and CLAUDE.md "Finished
// trips". Pure helpers, safe for server and client: no Supabase import.
// ─────────────────────────────────────────────────────────────────────────────

import type { Day, Stay, Stop, Trip } from './supabase';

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

/** What happened: no flights, no options nobody took, no open shortlists. */
export function tookPlace(stop: Stop): boolean {
  return !isFlight(stop) && !isSkipped(stop) && !isShortlist(stop);
}

/** The planner keeps options (marked), shortlists included; only flights go. */
export function plannerStop(stop: Stop): boolean {
  return !isFlight(stop);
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
