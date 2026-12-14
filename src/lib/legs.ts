// Multi-leg journeys (2026-12-13): koji_stops.legs, an ordered list of the
// rides inside one journey ticket (three local trains, then the ferry). The
// ticket's top stays the main ride; a dropdown in its body lists the legs, and
// while the trip's clock is inside the journey the Now card and the dropdown
// point at the next leg instead of the next stop.
//
// Pure: no React, no fetch, "now" is an argument. Legs never make deadlines,
// alarms or pushes: those stay on out_by and koji_fixed (lib/deadlines.ts).
import type { Leg, Stop } from './supabase';
import { shortClock } from './deadlines';

const HHMM = /^(\d{1,2}):(\d{2})$/;

/** "07:32" → 452 minutes after midnight, in the day's zone. */
export function legMin(t: string | null | undefined): number | null {
  const m = t?.trim().match(HHMM);
  if (!m) return null;
  const h = Number(m[1]), mm = Number(m[2]);
  return h < 24 && mm < 60 ? h * 60 + mm : null;
}

export interface TimedLeg extends Leg { depMin: number; arrMin: number }

/** A stop's legs when there are two or more readable ones, else null (the
 *  ticket renders exactly as it did before legs existed). */
export function legsOf(stop: Stop): TimedLeg[] | null {
  const raw = Array.isArray(stop.legs) ? stop.legs : null;
  if (!raw || raw.length < 2) return null;
  const out: TimedLeg[] = [];
  for (const l of raw) {
    const depMin = legMin(l?.dep), arrMin = legMin(l?.arr);
    if (depMin == null || arrMin == null || !l.label?.trim()) return null;
    // A leg that runs past midnight ends the next day.
    out.push({ ...l, depMin, arrMin: arrMin < depMin ? arrMin + 1440 : arrMin });
  }
  return out;
}

/** "2 hr 10 min", "4 hr 38 min", "3 hr", "45 min". */
export function fmtSpan(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

/** "3 changes · 2 hr 10 min", "1 change · 4 hr 38 min". */
export function legsSummary(legs: TimedLeg[]): string {
  const n = legs.length - 1;
  return `${n} ${n === 1 ? 'change' : 'changes'} · ${fmtSpan(legs[legs.length - 1].arrMin - legs[0].depMin)}`;
}

/** "7:32": 12-hour, no am/pm (the sentence around it says which half). */
export const legClock = (min: number) => shortClock(min);

const RIDE: Record<Leg['mode'], string> = { train: 'train', ferry: 'ferry', bus: 'bus', walk: 'walk' };

/**
 * The line between leg i and leg i+1, composed from data:
 * "Walk to Uno Port · 14 min to board" (a transfer note, then a ferry),
 * "19 min to change · platform 8".
 */
export function changeLine(legs: TimedLeg[], i: number): string {
  const a = legs[i], b = legs[i + 1];
  const gap = Math.max(0, b.depMin - a.arrMin);
  const note = a.transfer_note?.trim();
  if (note) return `${note} · ${gap} min to ${b.mode === 'ferry' ? 'board' : 'change'}`;
  const p = b.platform?.toString().trim();
  return `${gap} min to change${p ? ` · platform ${p}` : ''}`;
}

export interface LegNow {
  stop: Stop;
  legs: TimedLeg[];
  /** The leg the traveller acts on next: the next to depart, or the last one
   *  while riding it. Legs before it are done. */
  index: number;
  /** Riding the last leg: nothing left to catch, only the arrival. */
  riding: boolean;
  /** Minutes until that leg departs (or, riding, until it arrives). */
  minutes: number;
  /** "Walk to Uno Port for the 9:22 ferry", when the leg before it says how
   *  to get there. */
  transfer: string | null;
}

/**
 * Is `nowMin` inside a journey with legs (from the first departure up to, not
 * including, the last arrival)? Then which leg is next. Un-added maybes are
 * not the plan and never count.
 */
export function legNow(list: Stop[], nowMin: number): LegNow | null {
  for (const stop of list) {
    if (stop.is_optional && !stop.added) continue;
    const legs = legsOf(stop);
    if (!legs) continue;
    const start = legs[0].depMin, end = legs[legs.length - 1].arrMin;
    if (nowMin < start || nowMin >= end) continue;
    let index = legs.findIndex(l => l.depMin >= nowMin);
    const riding = index < 0;
    if (riding) index = legs.length - 1;
    const leg = legs[index];
    const prev = index > 0 ? legs[index - 1] : null;
    const note = !riding && prev?.transfer_note?.trim();
    return {
      stop, legs, index, riding,
      minutes: (riding ? leg.arrMin : leg.depMin) - nowMin,
      transfer: note ? `${note} for the ${legClock(leg.depMin)} ${RIDE[leg.mode]}` : null,
    };
  }
  return null;
}

/** What the dropdown and the Now card say about the next leg. */
export function legNowText(n: LegNow): { lead: string; sub: string } {
  const leg = n.legs[n.index];
  const count = n.minutes < 1 ? 'now' : `in ${fmtSpan(n.minutes)}`;
  if (n.riding) return { lead: `Now: ${leg.label}`, sub: `Arrives ${legClock(leg.arrMin)} · ${count}` };
  const p = leg.platform?.toString().trim();
  const prev = n.index > 0 ? n.legs[n.index - 1] : null;
  const walk = prev?.transfer_note?.trim();
  const parts = [walk || null, p ? `Platform ${p}` : null, count].filter(Boolean);
  const sub = parts.join(' · ');
  return { lead: `Next: ${legClock(leg.depMin)} to ${leg.to || leg.label}`, sub: sub.charAt(0).toUpperCase() + sub.slice(1) };
}
