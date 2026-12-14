// Deadlines (2026-12-10): the times in a day that can't move, worked out from
// two kinds of data and nothing else.
//
//   koji_days.out_by   the REAL latest time to leave the hotel ("7:15am").
//                      The page never prints it in the out-the-door block: it
//                      shows 15 minutes earlier (CUSHION), and the real time
//                      only appears on the Now card once you're eating into
//                      the cushion. ready_min is alarm-to-door (null = 60).
//   koji_fixed         rows on a stop: a time ("5:35pm"), hard or soft, a
//                      label, and optionally when and where to leave for it,
//                      a footer chip, and what missing it costs.
//
// Pure: no React, no fetch, "now" is an argument. The Now card, the push plan
// (lib/tripAlerts), the alarms feed (/api/alarms) and the owner's "set it"
// link all read from here, so they can't disagree. Checked by
// scripts/check-deadlines.mjs against Japan 2027's Thu Feb 18.
import type { Day, Fixed, Stop } from './supabase';
import { parseClock } from './tripAlerts';

/** The out-the-door time shown is this much before the real one. */
export const CUSHION = 15;
/** Alerts, alarms and the red Now card start this long before a leave time. */
export const LEAD = 15;
/** "Next fixed" takes over the ink card this long before its leave time. */
const NEXT_FIXED_WITHIN = 120;
/** The leave chain on the red card reaches this far ahead. */
const CHAIN_WITHIN = 90;

/** Wraps past midnight, so a 12:30am out time's alarm is 11:30pm. */
const wrap = (m: number) => ((m % 1440) + 1440) % 1440;

/** "7:00", "12:58": the time alone, where the sentence says which half of the day. */
export function shortClock(min: number): string {
  const m = wrap(min), h = Math.floor(m / 60) % 12 || 12;
  return `${h}:${String(m % 60).padStart(2, '0')}`;
}

/** "7:00am" split for the big serif number: ["7:00", "am"]. */
export function clockParts(min: number): [string, string] {
  return [shortClock(min), wrap(min) < 720 ? 'am' : 'pm'];
}

/** "7:00am": always with its minutes, so "out the door 7:00am" reads like the block. */
export function fullClock(min: number): string {
  return clockParts(min).join('');
}

/** "06:00" for the alarm feed (24-hour, for Shortcuts' Create Alarm). */
export function hhmm(min: number): string {
  const m = wrap(min);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export interface OutTimes {
  /** out_by: the real cut-off. */
  real: number;
  /** What the page shows: real minus the cushion. */
  shown: number;
  alarm: number;
  hard: boolean;
  note: string | null;
  /** A working time (out_tentative): shown with "working time", no push, no alarm. */
  tentative: boolean;
}

export function outTimes(day: Day): OutTimes | null {
  const real = parseClock(day.out_by ?? null);
  if (real == null) return null;
  const shown = real - CUSHION;
  return { real, shown, alarm: wrap(shown - (day.ready_min ?? 60)), hard: !!day.out_hard, note: day.out_note?.trim() || null, tentative: !!day.out_tentative };
}

export interface FixedPoint {
  f: Fixed;
  stop: Stop;
  at: number;
  leave: number | null;
  hard: boolean;
}

const unadded = (s: Stop) => s.is_optional && !s.added;

/** A day's fixed points in time order. They follow their stops: pass the stops
 *  this viewer sees (a part page has already dropped the other traveller's),
 *  and an un-added maybe's points don't count. Unreadable times are left out. */
export function fixedOfDay(stops: Stop[]): FixedPoint[] {
  const out: FixedPoint[] = [];
  for (const stop of stops) {
    if (unadded(stop)) continue;
    for (const f of stop.fixed ?? []) {
      const at = parseClock(f.at);
      if (at == null) continue;
      out.push({ f, stop, at, leave: parseClock(f.leave_by), hard: f.level === 'hard' });
    }
  }
  return out.sort((a, b) => a.at - b.at || a.f.sort_order - b.f.sort_order);
}

/** What a stop's own card wears: the first hard row (the ticket band and the
 *  stub dot), else the first soft one; the first row with a chip (the footer);
 *  the first row with miss_md (the "If you miss it" box). */
export function stopMarks(stop: Stop): { lead: Fixed | null; chip: Fixed | null; miss: Fixed | null } {
  const rows = stop.fixed ?? [];
  return {
    lead: rows.find(f => f.level === 'hard') ?? rows[0] ?? null,
    chip: rows.find(f => f.chip?.trim()) ?? null,
    miss: rows.find(f => f.miss_md?.trim()) ?? null,
  };
}

/** "E-bikes back at the port" → "e-bikes back", "Ferry home" → "ferry home":
 *  the label up to its first place word, for the chips on the red card. */
export function chipLabel(label: string): string {
  const cut = label.split(/\s+(?:at|from|to|for|in)\s+|,\s*/i)[0].trim() || label;
  return cut.charAt(0).toLowerCase() + cut.slice(1);
}

const sentence = (s: string) => {
  const t = s.trim();
  if (!t) return '';
  const c = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(c) ? c : `${c}.`;
};

export type DeadlineNow =
  /** Before the shown out time: the ink card's leave line says "Out the door 7:00am". */
  | { kind: 'out-before'; shown: number }
  /** In the cushion: red, "N min left" to the real out_by. */
  | { kind: 'out-late'; shown: number; real: number; left: number; line: string }
  /** Past out_by: red, "Go now". */
  | { kind: 'out-go'; shown: number; real: number; behind: number }
  /** Within LEAD of a fixed leave time: red, "Leave in N min" and the chain. */
  | { kind: 'leave-soon'; p: FixedPoint; minutes: number; chain: string[] }
  /** Past the leave time, before the fixed time: red, "Go now". */
  | { kind: 'leave-go'; p: FixedPoint; behind: number }
  /** A fixed leave time later today, within two hours: the ink card shows it. */
  | { kind: 'next-fixed'; p: FixedPoint; minutes: number };

/** Is the Now card cinnabar in this state? */
export const isRed = (d: DeadlineNow | null) => !!d && d.kind !== 'out-before' && d.kind !== 'next-fixed';

/** The "Latest you can leave…" line, from data: the fixed point whose leave
 *  time is out_by names the place and the train, and its note says what's next. */
function latestLine(out: OutTimes, points: FixedPoint[]): string {
  const p = points.find(x => x.leave === out.real);
  if (!p) return `Latest you can leave is ${shortClock(out.real)}.`;
  const from = p.f.leave_from?.trim();
  const head = `Latest you can leave${from ? ` ${from}` : ''} is ${shortClock(out.real)} for the ${shortClock(p.at)}.`;
  return p.f.note ? `${head} ${sentence(p.f.note)}` : head;
}

/**
 * What the Now card should say about deadlines at `nowMin` (minutes after
 * midnight in the day's zone), or null to leave the card as it is. Order:
 * the morning cushion and past it, then a fixed leave time inside LEAD or
 * past, then the morning before the out time, then the next fixed leave time.
 */
export function deadlineNow(day: Day, stops: Stop[], nowMin: number): DeadlineNow | null {
  const out = outTimes(day);
  const points = fixedOfDay(stops);
  const leaving = points.filter((p): p is FixedPoint & { leave: number } => p.leave != null);

  if (out) {
    if (nowMin >= out.shown && nowMin < out.real) {
      return { kind: 'out-late', shown: out.shown, real: out.real, left: out.real - nowMin, line: latestLine(out, points) };
    }
    // "Go now" until the first fixed point after the cut-off, else for 30 min.
    const end = points.find(p => p.at > out.real)?.at ?? out.real + 30;
    // It also ends once the day's first ride has started (2026-12-13): the
    // page can't know you left, and "45 minutes behind" an hour into the car
    // to the station is wrong. A ride that starts inside the cushion (the
    // 10:00 car on a 10:15 out_by) means there is no "Go now" at all.
    const ride = stops
      .filter(s => !unadded(s) && /^(travel|flight)$/i.test(s.tag ?? ''))
      .map(s => parseClock(s.time_label))
      .filter((t): t is number => t != null && t >= out.shown)
      .sort((a, b) => a - b)[0] ?? Infinity;
    if (nowMin >= out.real && nowMin < Math.min(end, out.real + 60, ride)) {
      return { kind: 'out-go', shown: out.shown, real: out.real, behind: nowMin - out.real };
    }
  }

  const soon = leaving.find(p => nowMin >= p.leave - LEAD && nowMin < p.leave);
  if (soon) {
    const chain = [`${shortClock(soon.leave)} leave`, ...points
      .filter(p => p !== soon && p.at > soon.leave && p.at < soon.at && p.at <= nowMin + CHAIN_WITHIN)
      .map(p => `${shortClock(p.at)} ${chipLabel(p.f.label)}`),
      `${shortClock(soon.at)} ${chipLabel(soon.f.label)}`];
    return { kind: 'leave-soon', p: soon, minutes: soon.leave - nowMin, chain };
  }
  const late = leaving.find(p => nowMin >= p.leave && nowMin < p.at);
  if (late) return { kind: 'leave-go', p: late, behind: nowMin - late.leave };

  if (out && nowMin < out.shown) return { kind: 'out-before', shown: out.shown };

  const next = leaving.find(p => p.leave > nowMin && p.leave - nowMin <= NEXT_FIXED_WITHIN);
  if (next) return { kind: 'next-fixed', p: next, minutes: next.leave - nowMin };
  return null;
}

export interface AlarmLine { min: number; label: string }

/**
 * The iPhone alarm for a day (the /api/alarms feed and the owner's "set it"
 * link): one, the wake-up. Nathan, 2026-12-10: an alarm is for waking up;
 * out-the-door and leave-by moments are pushes, not alarms. (The first build
 * sent four a day.) Still a list, so the text format and the Shortcut stand.
 */
export function alarmLines(day: Day, _stops: Stop[]): AlarmLine[] {
  const out = outTimes(day);
  // A working time (out_tentative) makes no alarm: nothing unconfirmed rings.
  return out && !out.tentative ? [{ min: out.alarm, label: `Wake up · out the door ${shortClock(out.shown)}` }] : [];
}

/** Plain ASCII, so nothing is lost on the way into Shortcuts: `HH:mm label`.
 *  The first version sent a tab and a middle dot, and the phone's Shortcut
 *  ran and set nothing (2026-12-10). */
// Every label ends " - koji": the Shortcut clears the alarms it set earlier by
// finding that word before it sets new ones, and leaves his own alone.
const alarmLine = (l: AlarmLine) =>
  `${hhmm(l.min)} ${l.label.replace(/\u00b7/g, '-').replace(/[;\t\r\n]+/g, ' ').replace(/[^\x20-\x7e]/g, '')} - koji`;

/** `HH:mm label`, one per line: what the alarms feed serves. */
export function alarmText(lines: AlarmLine[]): string {
  return lines.map(alarmLine).join('\n');
}

/** The owner's "set it →" link: runs the Shortcut with that day's lines, on
 *  one line with `;` between them (a link can lose its line breaks). */
export function shortcutHref(lines: AlarmLine[]): string {
  return `shortcuts://run-shortcut?name=${encodeURIComponent('koji alarms')}&input=text&text=${encodeURIComponent(lines.map(alarmLine).join(';'))}`;
}

/** The push-alert copy for one fixed leave time (tripAlerts). */
export function leaveCopy(p: FixedPoint): { soonTitle: string; soonBody: string; nowTitle: string; nowBody: string } {
  const from = p.f.leave_from?.trim();
  const leave = shortClock(p.leave!);
  const head = from ? `By ${leave}, leave ${from}.` : `Leave by ${leave}.`;
  const note = p.f.note ? ` ${sentence(p.f.note)}` : '';
  return {
    soonTitle: `Leave in 15: ${p.f.label}`,
    soonBody: `${head} ${p.f.label} ${fullClock(p.at)}.${note}`,
    nowTitle: `Leave now: ${p.f.label}`,
    nowBody: `${p.f.label} at ${fullClock(p.at)}.${from ? ` From ${from}.` : ''}${note}`,
  };
}

export interface DeadlineAlert { key: string; at: { date: string; min: number; tz: string }; title: string; body: string; stopId: number | null }

/**
 * The pushes deadlines add to a day (lib/tripAlerts turns them into instants):
 *   - the night before at 9pm, in the zone you sleep in that night (the
 *     previous day's), "Tomorrow: out the door 7:00am" with the alarm time.
 *     Not when the previous day is a "fly out" day in another zone: you're on
 *     a plane, or still at home on its clock (Japan's landing day).
 *   - 15 minutes before the shown out time
 *   - for each fixed point with a leave time, hard or soft: 15 minutes before
 *     it and at it.
 * Working times send nothing: no out-the-door pushes for a day with
 * out_tentative, none for a fixed row with tentative (2026-12-13). The stop
 * still drops its regex "Leave by" alert (lib/tripAlerts), so nothing
 * unconfirmed pings a phone.
 */
export function deadlineAlerts(day: Day, stops: Stop[], date: string, prevDate: string, prev: Day | null, tz: string, prevTz: string): DeadlineAlert[] {
  const out = outTimes(day);
  const alerts: DeadlineAlert[] = [];
  if (out && !out.tentative) {
    const flewIn = !!prev && /\bfly(ing)? out\b/i.test(prev.label) && prevTz !== tz;
    if (!flewIn) {
      alerts.push({
        key: `out-eve-${date}`, at: { date: prevDate, min: 21 * 60, tz: prev ? prevTz : tz },
        title: `Tomorrow: out the door ${fullClock(out.shown)}`,
        body: `Set an alarm for ${shortClock(out.alarm)}.${out.note ? ` ${sentence(out.note)}` : ''}`,
        stopId: null,
      });
    }
    alerts.push({
      key: `out-${date}`, at: { date, min: out.shown - LEAD, tz },
      title: 'Out the door in 15',
      body: `${shortClock(out.shown)}.${out.note ? ` ${sentence(out.note)}` : ''}`,
      stopId: null,
    });
  }
  for (const p of fixedOfDay(stops)) {
    if (p.leave == null || p.f.tentative) continue;
    const c = leaveCopy(p);
    alerts.push({ key: `fixed-${p.f.id}-15`, at: { date, min: p.leave - LEAD, tz }, title: c.soonTitle, body: c.soonBody, stopId: p.stop.id });
    alerts.push({ key: `fixed-${p.f.id}-0`, at: { date, min: p.leave, tz }, title: c.nowTitle, body: c.nowBody, stopId: p.stop.id });
  }
  return alerts;
}
