// The owner's private warnings (mockup koji-time-aware-2026-12-13.html, frame
// 4): places where the plan contradicts itself, worked out from the data each
// time the page loads. Pure: the rows go in, the warnings come out. Only
// /api/plan-warnings (owner cookie) calls it, so nothing here ever reaches the
// prerendered page, a part page or Dez's phone.
//
//   leave     red    a day's out_by is later than its first departure
//   booked    brass  the stop's words and its booking's status disagree
//   unfixed   brass  a booked ride with no koji_fixed row
//   reminder  brass  a booking reminder that lands after its own deadline
//
// Each check was tuned against Japan 2027 and China 2027 (2026-12-13): both
// produced no warnings, and a seeded copy of each mistake produced one each.
import type { Day, Stop } from './supabase';
import type { BookingStatus, WindowType } from './bookings';
import { outTimes, shortClock } from './deadlines';
import { parseClock } from './tripAlerts';
import { monthDay } from './prepItems';

export type WarningLevel = 'red' | 'brass';

export interface PlanWarning {
  key: string;
  level: WarningLevel;
  /** The plain sentence, naming the date and the thing. */
  text: string;
  /** Why it matters, the muted second line. */
  why: string;
  /** Where the fix is: "#day-3", "#stop-612" or the booking on the board. */
  href: string;
  /** The link's words: "Open Sat, Feb 20 →", "Open the booking →". */
  link: string;
}

/** The booking columns the checks read. */
export interface WarnBooking {
  id: number;
  title: string;
  kind: string;
  status: BookingStatus;
  window_type: WindowType;
  opens_on: string | null;
  stop_id: number | null;
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
/** "Sat, Feb 20", as the day pills write it. */
function dayName(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${monthDay(iso)}`;
}

const bookingHref = (id: number) => `/admin/bookings#b-${id}`;

/** An un-added maybe isn't in the plan, so it can't contradict it. */
const inPlan = (s: Stop) => !(s.is_optional && !s.added);

// ── Naming a ride ────────────────────────────────────────────────────────────
// A transport name always says its type. The words come from the stop's own
// label or title; the type is only added when they lack one.

const TYPE_WORD = /\b(train|trains|shinkansen|express|local|bus|buses|shuttle|ferry|boat|flight|plane|taxi|car|ropeway|cable car|tram|metro|subway|limited express)\b/i;
/** First words that are plain nouns, lowercased mid-sentence ("the 7:32 local train"). */
const COMMON_FIRST = new Set(['train', 'trains', 'local', 'shinkansen', 'bus', 'shuttle', 'hotel', 'ferry', 'boat', 'flight', 'taxi', 'car', 'limited', 'express', 'rapid', 'last', 'night', 'overnight', 'airport']);

function lowerFirst(name: string): string {
  const first = name.split(/\s+/)[0] ?? '';
  return COMMON_FIRST.has(first.toLowerCase()) ? name.charAt(0).toLowerCase() + name.slice(1) : name;
}

/** "the 8:10 Nohi bus to Shirakawa-go", "the 11:30 flight UA 39 to Haneda". */
function rideName(min: number, words: string, tag: string): string {
  const name = words.trim();
  const clock = shortClock(min);
  if (TYPE_WORD.test(name)) return `the ${clock} ${lowerFirst(name)}`;
  if (tag === 'Flight') return `the ${clock} flight, ${name}`;
  return `the ${clock} departure, ${name}`;
}

// ── 1. Leave time after the first departure ──────────────────────────────────

/** A Travel stop that isn't a departure: checking out, leaving bags, picking
 *  up or handing back bikes. Feb 17's 10:30 check-out sits before a 12:10
 *  out time on purpose (the shuttle is at 12:15). */
const NOT_A_DEPARTURE = /\b(check[- ]?out|check[- ]?in|bags?|luggage|pick up|return|drop off|walk)\b/i;
/** "about 11:00am" is a plan, not a timetable: it can't be a hard contradiction. */
const APPROX = /^\s*(about|around|~|approx)/i;

interface Departure { min: number; name: string; stop: Stop }

function firstDeparture(stops: Stop[]): Departure | null {
  const found: Departure[] = [];
  for (const s of stops) {
    if (!inPlan(s)) continue;
    const hard = (s.fixed ?? []).filter(f => f.level === 'hard');
    const travel = s.tag === 'Travel' || s.tag === 'Flight';
    if (travel && hard.length) {
      // A ride with fixed times leaves at its earliest hard one.
      for (const f of hard) {
        const at = parseClock(f.at);
        if (at != null) found.push({ min: at, name: rideName(at, f.label, s.tag), stop: s });
      }
      continue;
    }
    if (travel) {
      if (NOT_A_DEPARTURE.test(s.title) || APPROX.test(s.time_label ?? '')) continue;
      const at = parseClock(s.time_label);
      if (at != null) found.push({ min: at, name: rideName(at, s.title, s.tag), stop: s });
      continue;
    }
    // A hard fixed ride on another stop ("Last bus down from the teahouse").
    for (const f of hard) {
      if (!TYPE_WORD.test(f.label)) continue;
      const at = parseClock(f.at);
      if (at != null) found.push({ min: at, name: rideName(at, f.label, s.tag), stop: s });
    }
  }
  found.sort((a, b) => a.min - b.min);
  return found[0] ?? null;
}

// ── 2. The stop's words and the booking disagree ─────────────────────────────

/** "not booked yet", "isn't booked", "unbooked", "still to book". */
const SAYS_NOT_BOOKED = /\b(not\s+(?:yet\s+)?booked|isn['’]t\s+booked|unbooked|still\s+to\s+book|yet\s+to\s+(?:be\s+)?book(?:ed)?)\b/i;
/** Words before "booked" that don't make it a statement that it is:
 *  "not booked", "to be booked", "gets booked up", "once booked". */
const NOT_A_CLAIM_BEFORE = /\b(not|never|yet|be|been|get|gets|getting|fully|often|usually|easily|quickly|if|once|until|unless|when|before|after|isn['’]t|wasn['’]t)\s*$/i;
const NOT_A_CLAIM_AFTER = /^\s*(up|out|solid|full)\b/i;

function plain(md: string): string {
  return md.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#>]/g, '');
}

/** True when the text says, in so many words, that it is booked. */
function saysBooked(text: string): boolean {
  const re = /\bbooked\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 24), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 8);
    if (!NOT_A_CLAIM_BEFORE.test(before) && !NOT_A_CLAIM_AFTER.test(after)) return true;
  }
  return false;
}

// ── 3. A booked ride missing from Fixed today ────────────────────────────────

const RIDE_WORDS = /\b(shuttle|transfer)\b/i;
const isRide = (s: Stop, b: WarnBooking) =>
  s.tag === 'Travel' || s.tag === 'Flight' || RIDE_WORDS.test(s.title) || RIDE_WORDS.test(b.title);

// ── 4. A reminder after its deadline ─────────────────────────────────────────

/** "HOTEL WOOD: free cancellation ends" → "hotel wood". */
const stem = (title: string) => title.split(':')[0].trim().toLowerCase();
const done = (b: WarnBooking) => b.status === 'booked' || b.status === 'skipped';

// ── All four ─────────────────────────────────────────────────────────────────

export function planWarnings(trip: { date_start: string | null }, days: Day[], bookings: WarnBooking[]): PlanWarning[] {
  const out: PlanWarning[] = [];
  const dateOf = (i: number) => (trip.date_start ? addDays(trip.date_start, i) : null);
  const stopAt = new Map<number, { stop: Stop; i: number }>();
  days.forEach((d, i) => (d.stops ?? []).forEach(s => stopAt.set(s.id, { stop: s, i })));
  /** "Feb 20: " where the date is known. */
  const lead = (i: number) => { const iso = dateOf(i); return iso ? `${monthDay(iso)}: ` : ''; };
  const openDay = (i: number) => { const iso = dateOf(i); return iso ? `Open ${dayName(iso)} →` : 'Open the day →'; };

  // 1. Leave time after the first departure (red).
  days.forEach((day, i) => {
    const out_ = outTimes(day);
    if (!out_) return;
    const first = firstDeparture(day.stops ?? []);
    if (!first || out_.real <= first.min) return;
    out.push({
      key: `leave-${day.id}`, level: 'red',
      text: `${lead(i)}latest out the door ${shortClock(out_.real)}, but ${first.name} leaves first`,
      why: 'Leave time is after the first departure.',
      href: `#day-${i}`, link: openDay(i),
    });
  });

  // 2. Booked in words, not on the list (and the reverse).
  const byStop = new Map<number, WarnBooking[]>();
  for (const b of bookings) {
    if (b.stop_id == null || b.status === 'skipped' || b.window_type !== 'opens') continue;
    if (!byStop.has(b.stop_id)) byStop.set(b.stop_id, []);
    byStop.get(b.stop_id)!.push(b);
  }
  for (const [stopId, list] of byStop) {
    const at = stopAt.get(stopId);
    if (!at || !inPlan(at.stop)) continue;
    const text = [at.stop.body_md ?? '', ...(at.stop.fixed ?? []).map(f => f.note ?? '')].map(plain).join('\n');
    const yes = saysBooked(text), no = SAYS_NOT_BOOKED.test(text);
    // Both at once is a stop with two things on it: not a contradiction we can call.
    if (yes === no) continue;
    const booked = list.filter(b => b.status === 'booked');
    if (yes && booked.length === 0) {
      const b = list[0];
      out.push({
        key: `booked-${b.id}`, level: 'brass',
        text: `${lead(at.i)}the stop says “Booked” for ${b.title}, the booking list says not booked`,
        why: 'One of them is out of date.',
        href: bookingHref(b.id), link: 'Open the booking →',
      });
    } else if (no && booked.length === list.length) {
      const b = list[0];
      out.push({
        key: `unbooked-${b.id}`, level: 'brass',
        text: `${lead(at.i)}the stop says “not booked yet” for ${b.title}, the booking list says booked`,
        why: 'One of them is out of date.',
        href: bookingHref(b.id), link: 'Open the booking →',
      });
    }
  }

  // 3. A booked ride with no fixed time.
  const seen = new Set<number>();
  for (const b of bookings) {
    if (b.status !== 'booked' || b.stop_id == null || b.kind === 'hotel' || seen.has(b.stop_id)) continue;
    const at = stopAt.get(b.stop_id);
    if (!at || !inPlan(at.stop) || !isRide(at.stop, b) || (at.stop.fixed ?? []).length) continue;
    seen.add(b.stop_id);
    // The booking's title names the thing booked ("Hotel shuttle to Odawara");
    // the stop's ("Shuttle down together") is the fallback.
    const words = TYPE_WORD.test(b.title) ? b.title : at.stop.title;
    const min = parseClock(at.stop.time_label);
    const name = min != null ? rideName(min, words, at.stop.tag) : `the ${lowerFirst(words)}`;
    out.push({
      key: `unfixed-${b.stop_id}`, level: 'brass',
      text: `${lead(at.i)}${name} is booked but not in Fixed today`,
      why: 'Add it so the leave time counts it.',
      href: `#stop-${b.stop_id}`, link: openDay(at.i),
    });
  }

  // 4. A reminder that lands after its deadline. Pairs share a stop, or (for
  // the hotel rows, which have none) the deadline is named for the booking
  // ("HOTEL WOOD: free cancellation ends" and "Hotel Wood").
  const deadlines = bookings.filter(b => b.window_type === 'deadline' && b.opens_on && !done(b));
  const reminders = bookings.filter(b => b.window_type === 'opens' && b.opens_on && !done(b));
  for (const d of deadlines) {
    for (const r of reminders) {
      const same = (d.stop_id != null && d.stop_id === r.stop_id)
        || (d.stop_id == null && r.stop_id == null && stem(d.title) === stem(r.title));
      if (!same || !(r.opens_on! > d.opens_on!)) continue;
      out.push({
        key: `reminder-${r.id}-${d.id}`, level: 'brass',
        text: `${r.title.split(':')[0].trim()}: booking reminder ${monthDay(r.opens_on!)}, ${d.title.includes(':') ? d.title.split(':').slice(1).join(':').trim() : 'deadline'} ${monthDay(d.opens_on!)}`,
        why: 'The reminder lands after the deadline.',
        href: bookingHref(r.id), link: 'Open the booking →',
      });
    }
  }

  // Red first, then in the order found (day order within each check).
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'red' ? -1 : 1));
}
