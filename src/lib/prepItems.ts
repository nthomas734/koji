// "Before you go": the words, colours and buttons a note gets, and the one
// list (PrepList) built from the notes and the trip's unbooked bookings.
// Pure functions; shared by the stub on the card (PrepStub) and the sheet.

import type { BookingKind, BookingStatus, WindowType } from './bookings';

export type PrepKind = 'book' | 'check' | 'ask';

/** The colour of each kind, as drawn (mockup 2026-12-10). `text` is the same
 *  hue deepened where the raw colour reads under 4.5:1 as small text on the
 *  stub's tint (amber is 3.3:1 there; blue and violet already pass). */
export const KIND: Record<PrepKind, { color: string; text: string; label: string; word: string }> = {
  book:  { color: '#B7791F', text: '#8A5A12', label: 'To book',     word: 'to book' },
  check: { color: '#3E5F99', text: '#3E5F99', label: 'To recheck',  word: 'to recheck' },
  ask:   { color: '#6A548F', text: '#6A548F', label: 'On the trip', word: 'ask' },
};

/** Due now: the notes' amber (the To book colour). Not cinnabar, which since
 *  2026-12-10 means a fixed deadline and nothing else (Deadlines). `NOW_INK`
 *  is the deeper amber for small text (the "when" column, the Now heading). */
export const NOW_DOT = KIND.book.color;
export const NOW_INK = KIND.book.text;

/** Old rows have no kind: they were all "check this" notes. */
export function prepKind(k: string | null | undefined): PrepKind {
  return k === 'book' || k === 'ask' ? k : 'check';
}

/** The bold line: the note's title, else its first sentence (links unwrapped). */
export function prepTitle(title: string | null | undefined, md: string): string {
  if (title && title.trim()) return title.trim();
  const plain = md.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').trim();
  const m = plain.match(/^(.+?[.!?])(\s|$)/);
  return (m ? m[1] : plain).replace(/[.]$/, '');
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const parts = (iso: string) => iso.split('-').map(Number);
const weekday = (iso: string) => { const [y, m, d] = parts(iso); return WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
/** "Dec 15" */
export const monthDay = (iso: string) => { const [, m, d] = parts(iso); return `${MO[m - 1]} ${d}`; };
/** "Sun 14" */
export const weekdayDay = (iso: string) => `${weekday(iso)} ${parts(iso)[2]}`;
/** "Sat Feb 13" */
export const longDay = (iso: string) => `${weekday(iso)} ${monthDay(iso)}`;

/** The "when" words on the stub's second line. */
export function prepWhen(label: string | null | undefined, due: string | null | undefined): string | null {
  if (label && label.trim()) return label.trim();
  return due ? longDay(due) : null;
}

/** A Japanese phone number in the note ("03-6908-5178", "086-424-5494",
 *  "0460-83-6618", "090-1234-5678"): the number as written and a tel: link. */
export function japanPhone(md: string): { shown: string; tel: string } | null {
  const m = md.match(/(?<![\d-])0\d{1,4}-\d{1,4}-\d{3,4}(?![\d-])/);
  if (!m) return null;
  const digits = m[0].replace(/-/g, '');
  if (digits.length < 10 || digits.length > 11) return null;
  return { shown: m[0], tel: `tel:+81${digits.slice(1)}` };
}

/** The booking site's short name for the button ("TableCheck ↗"). */
const SITES: [RegExp, string][] = [
  [/(^|\.)tablecheck\.com$/, 'TableCheck'],
  [/(^|\.)tabelog\.com$/, 'Tabelog'],
  [/(^|\.)omakase\.in$/, 'Omakase'],
  [/(^|\.)opentable\./, 'OpenTable'],
  [/(^|\.)resy\.com$/, 'Resy'],
  [/(^|\.)tock\.?/, 'Tock'],
  [/(^|\.)ikyu\.com$/, 'Ikyu'],
  [/(^|\.)hotpepper\.jp$/, 'Hot Pepper'],
  [/(^|\.)web-odakyu\.com$/, 'Odakyu'],
  [/(^|\.)smart-ex\.jp$/, 'smartEX'],
  [/(^|\.)jr-odekake\.net$|(^|\.)e5489\./, 'e5489'],
  [/(^|\.)eki-net\.com$/, 'Eki-net'],
  [/(^|\.)jrkyushu\.co\.jp$/, 'JR Kyushu'],
  [/(^|\.)benesse-artsite\.jp$/, 'Benesse'],
  [/(^|\.)klook\.com$/, 'Klook'],
  [/(^|\.)united\.com$/, 'United'],
];
export function siteName(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    for (const [re, name] of SITES) if (re.test(host)) return name;
  } catch { /* not a URL */ }
  return 'Book online';
}

// ── the list ───────────────────────────────────────────────────────────────

export interface PrepItem {
  key: string;
  kind: PrepKind;
  title: string;
  /** YYYY-MM-DD the job comes due, if known. */
  due: string | null;
  /** Its booking can be booked now. */
  open: boolean;
  /** Where tapping goes: the note's stop (its stub opens), else the booking's stop. */
  stopId: number | null;
  /** A note: its stub opens on the card. */
  note: boolean;
  bookingId: number | null;
  /** The small line: kind word, then the day of the stop (or the booking). */
  word: string;
  day: string | null;
}

/** A booking of the trip that no open note points at (from /api/prep). */
export interface TodoBooking {
  id: number;
  title: string;
  kind: BookingKind;
  stop_id: number | null;
  for_date: string | null;
  opens_on: string | null;
  window_type: WindowType;
  status: BookingStatus;
}

export interface PrepGroup { key: string; label: string; now?: boolean; trip?: boolean; items: PrepItem[] }

/** Now, then a month at a time, then On the trip, then No date yet. */
export function groupPrep(items: PrepItem[], today: string, tripStart: string | null, tripEnd: string | null): PrepGroup[] {
  const now: PrepItem[] = [], trip: PrepItem[] = [], none: PrepItem[] = [];
  const months = new Map<string, PrepItem[]>();
  for (const it of items) {
    if (it.open || (it.due && it.due <= today)) now.push(it);
    else if (it.kind === 'ask' || (it.due && tripStart && it.due >= tripStart && it.due <= (tripEnd ?? tripStart))) trip.push(it);
    else if (it.due) {
      const k = it.due.slice(0, 7);
      if (!months.has(k)) months.set(k, []);
      months.get(k)!.push(it);
    } else none.push(it);
  }
  const byDue = (a: PrepItem, b: PrepItem) =>
    (a.due ?? a.day ?? '9999').localeCompare(b.due ?? b.day ?? '9999') || (a.day ?? '').localeCompare(b.day ?? '') || a.title.localeCompare(b.title);
  const out: PrepGroup[] = [];
  if (now.length) out.push({ key: 'now', label: 'Now', now: true, items: now.sort(byDue) });
  for (const k of [...months.keys()].sort()) {
    out.push({ key: k, label: MONTHS[Number(k.slice(5, 7)) - 1], items: months.get(k)!.sort(byDue) });
  }
  if (trip.length) out.push({ key: 'trip', label: 'On the trip', trip: true, items: trip.sort(byDue) });
  if (none.length) out.push({ key: 'none', label: 'No date yet', items: none.sort(byDue) });
  return out;
}
