// Time-aware folding on today's page (2026-12-13, mockup
// mockups/koji-time-aware-2026-12-13.html frames 2 and 3).
//
//   - Tomorrow at a glance: from 8pm in the day's zone, or once the day's last
//     planned stop has started, a card for the next day sits at the top of
//     today's section: alarm, out the door, the out_note, and a few key hard
//     times (the first departure, flights, the evening booking).
//   - The quiet morning: once the day's first departure has gone, the out-the-
//     door card folds to one line, and fixed times already behind fold under
//     "2 earlier". A fixed time on a journey still under way (its legs, first
//     departure to last arrival) still counts as ahead.
//
// Pure: no React, "now" is an argument. Screen-only: pushes, alarms and the
// alarms feed keep reading lib/deadlines.ts as they did.
import type { Day, Stop } from './supabase';
import { type FixedPoint, type OutTimes, chipLabel, fixedOfDay, outTimes, shortClock } from './deadlines';
import { legsOf } from './legs';
import { parseClock } from './tripAlerts';

/** Tomorrow takes the top of the page from this time (minutes after midnight). */
export const TOMORROW_FROM = 20 * 60;

const unadded = (s: Stop) => s.is_optional && !s.added;

const RIDE = /\b(shinkansen|train|ferry|shuttle|bus|flight|plane|tram|boat|taxi)\b/i;

/** "Local train from Kurashiki" → "train", "Ferry from Uno" → "ferry": the
 *  first ride word in a label, else null. */
export function rideWord(label: string): string | null {
  return label.match(RIDE)?.[1].toLowerCase() ?? null;
}

/** A fixed point that is a departure: on a Travel or Flight stop, or a label
 *  that names a ride. */
export function isRide(p: FixedPoint): boolean {
  return /^(travel|flight)$/i.test(p.stop.tag ?? '') || !!rideWord(p.f.label);
}

/** "7:32 train", "12:45 in line": a fixed point in a few words. */
export function shortPoint(p: FixedPoint): string {
  return `${shortClock(p.at)} ${rideWord(p.f.label) ?? chipLabel(p.f.label)}`;
}

/** The day's first scheduled departure: the first hard ride, else the out-the-
 *  door time shown. Null when the day has neither. */
export function firstDeparture(day: Day, points: FixedPoint[]): number | null {
  return points.find(p => p.hard && isRide(p))?.at ?? outTimes(day)?.shown ?? null;
}

/** Journeys with legs, first departure to last arrival, by stop id. */
function journeySpans(stops: Stop[]): Map<number, { start: number; end: number }> {
  const out = new Map<number, { start: number; end: number }>();
  for (const s of stops) {
    if (unadded(s)) continue;
    const legs = legsOf(s);
    if (legs) out.set(s.id, { start: legs[0].depMin, end: legs[legs.length - 1].arrMin });
  }
  return out;
}

/** Fixed points split into still ahead and already behind. A point at the
 *  current minute is still ahead (8:00pm dinner at 8:00pm), and so is every
 *  point on a journey that hasn't arrived yet. */
export function splitPoints(stops: Stop[], nowMin: number): { ahead: FixedPoint[]; past: FixedPoint[] } {
  const spans = journeySpans(stops);
  const ahead: FixedPoint[] = [], past: FixedPoint[] = [];
  for (const p of fixedOfDay(stops)) {
    const span = spans.get(p.stop.id);
    (p.at >= nowMin || (span && nowMin < span.end) ? ahead : past).push(p);
  }
  return { ahead, past };
}

/**
 * A fixed point whose journey is under way: it has legs, its own time has
 * gone, and the last leg hasn't arrived. "Still ahead today" keeps such a
 * row (splitPoints) and labels it "In progress" with the arrival, so a past
 * departure doesn't read as something still owed. Legs only: a single-ride
 * ticket's row has already folded under "N earlier" at its departure.
 */
export function underway(p: FixedPoint, nowMin: number): { arrives: number } | null {
  if (p.at >= nowMin || unadded(p.stop)) return null;
  const legs = legsOf(p.stop);
  if (!legs) return null;
  const start = legs[0].depMin, end = legs[legs.length - 1].arrMin;
  return nowMin >= start && nowMin < end ? { arrives: end } : null;
}

/** Is it time for tomorrow's card? From 8pm, or once the day's last planned
 *  timed stop has started. */
export function tomorrowDue(stops: Stop[], nowMin: number): boolean {
  if (nowMin >= TOMORROW_FROM) return true;
  let last: number | null = null;
  for (const s of stops) {
    if (unadded(s)) continue;
    const t = parseClock(s.time_label);
    if (t != null && (last == null || t > last)) last = t;
  }
  return last != null && nowMin >= last;
}

/**
 * Is a day's out_by someone else's? `kept` are the stops this viewer sees,
 * `dropped` the other traveller's own. It is theirs when the fixed row whose
 * leave time is out_by sits only on their stops, or when the day's first
 * planned timed stop is theirs (the morning starts with their journey).
 */
export function outIsOthers(day: Day, kept: Stop[], dropped: Stop[]): boolean {
  const real = parseClock(day.out_by ?? null);
  if (real == null || !dropped.length) return false;
  const leavesAt = (ss: Stop[]) => ss.some(s => !unadded(s) && (s.fixed ?? []).some(f => parseClock(f.leave_by) === real));
  if (leavesAt(dropped) && !leavesAt(kept)) return true;
  const first = (ss: Stop[]) => Math.min(...ss.filter(s => !unadded(s)).map(s => parseClock(s.time_label) ?? Infinity));
  return first(dropped) < first(kept);
}

export interface KeyTime { at: number; text: string; stopId: number }

/**
 * Tomorrow's key hard times, at most three: the first departure (with the
 * next hard time on the same journey, "…, then the 9:22 ferry"), any flight,
 * the viewer's own departure on a split day, and the evening booking (a dinner, drinks or a show, or anything hard from
 * 5pm that isn't a ride).
 */
export function keyTimes(stops: Stop[]): KeyTime[] {
  const hard = fixedOfDay(stops).filter(p => p.hard);
  const picked: KeyTime[] = [];
  const first = hard.find(isRide);
  if (first) {
    const then = hard.find(p => p !== first && p.stop.id === first.stop.id && p.at > first.at);
    picked.push({
      at: first.at, stopId: first.stop.id,
      text: then ? `${first.f.label}, then the ${shortClock(then.at)} ${rideWord(then.f.label) ?? chipLabel(then.f.label)}` : first.f.label,
    });
  }
  for (const p of hard) {
    if (p === first || p.stop.id === first?.stop.id) continue;
    const flight = /^flight$/i.test(p.stop.tag ?? '');
    // A traveller's own departure on a day the trip splits (Nathan's Hikari).
    const solo = !!p.stop.who && isRide(p) && !picked.some(k => k.stopId === p.stop.id);
    const evening = !isRide(p) && (/^(dinner|drinks|bar|show|nightlife)$/i.test(p.stop.tag ?? '') || /\b(dinner|show|concert)\b/i.test(p.f.label) || p.at >= 17 * 60);
    if (flight || evening || solo) picked.push({ at: p.at, text: p.f.label, stopId: p.stop.id });
  }
  return picked.sort((a, b) => a.at - b.at).slice(0, 3);
}

export interface Tomorrow {
  day: Day;
  /** The next day's index on this page, for "See tomorrow". */
  index: number;
  /** Null when the day has no out_by, or when it belongs to the other traveller. */
  out: OutTimes | null;
  keys: KeyTime[];
  accent: string;
}

/** The viewer's stops: shared ones, plus `who` stops only when `mine` says so. */
export function viewerStops(stops: Stop[], mine: (who: string) => boolean): { kept: Stop[]; dropped: Stop[] } {
  const kept: Stop[] = [], dropped: Stop[] = [];
  for (const s of stops) (!s.who || mine(s.who) ? kept : dropped).push(s);
  return { kept, dropped };
}

/** Tomorrow's card data, or null when it has nothing to say (no out time and
 *  no key time: a China or Italy day with no deadlines). */
export function tomorrowOf(day: Day, index: number, stops: Stop[], mine: (who: string) => boolean, accent: string): Tomorrow | null {
  const { kept, dropped } = viewerStops(stops, mine);
  const out = outIsOthers(day, kept, dropped) ? null : outTimes(day);
  const keys = keyTimes(kept);
  if (!out && !keys.length) return null;
  return { day, index, out, keys, accent };
}
