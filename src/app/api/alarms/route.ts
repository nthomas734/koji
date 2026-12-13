// GET /api/alarms?k=<token>&trip=<slug>[&part=<key>][&day=tomorrow|today|YYYY-MM-DD]
//
// The iPhone alarms for one trip day, as text/plain, one per line:
// `HH:mm<TAB>label` (24-hour). The "koji alarms" Shortcut reads it and makes a
// Clock alarm per line; a 9pm personal automation fetches it with the default
// day=tomorrow (ALARMS.md has the steps). Lines come from lib/deadlines
// (alarmLines): the wake alarm, 15 minutes before the shown out time, and 15
// minutes before each hard fixed point's leave time. An empty body when the
// trip isn't on that day, or the day has none.
//
// "Tomorrow" is judged per day in its own zone, as the page's todayIndex is:
// the day whose date is the day after today on its own clock (the earliest if
// two match), so the night before the flight out it's the flight day, and in
// Japan it's the next Japan day. The token is the bookings feed's scheme
// (lib/bookingsFeed alarmsToken): an HMAC of ADMIN_PASSWORD, no new env var.
// Outside production, `now=2027-02-17T21:00` pins the clock (each day's zone).
import { getTripBySlug } from '@/lib/supabase';
import { findPart, slicePart } from '@/lib/parts';
import { alarmsTokenOk } from '@/lib/bookingsFeed';
import { alarmLines, alarmText } from '@/lib/deadlines';
import { zonedMs } from '@/lib/tripAlerts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const text = (body: string, status = 200) => new Response(body, {
  status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
});

function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const dateIn = (tz: string, at: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (!alarmsTokenOk(q.get('k'))) return text('Not found', 404);
  const slug = q.get('trip');
  const whole = slug ? await getTripBySlug(slug) : null;
  if (!whole) return text('Not found', 404);
  const partKey = q.get('part');
  const part = partKey ? findPart(whole.trip, partKey) : null;
  if (partKey && !part) return text('Not found', 404);
  const { trip, days } = part ? slicePart(whole, part) : whole;
  if (!trip.date_start) return text('');

  // day=YYYY-MM-DD names the day outright: for trying the automation before
  // the trip, when "tomorrow" is still empty.
  const dayQ = q.get('day');
  const named = dayQ && /^\d{4}-\d{2}-\d{2}$/.test(dayQ) ? dayQ : null;
  const ahead = dayQ === 'today' ? 0 : 1;
  const pinned = process.env.NODE_ENV !== 'production' ? q.get('now')?.match(/^(\d{4}-\d{2}-\d{2})T(\d{1,2}):(\d{2})$/) : null;
  const i = named ? days.findIndex((_, k) => addDays(trip.date_start!, k) === named) : days.findIndex((d, k) => {
    const tz = d.tz || trip.tz || 'UTC';
    const now = pinned ? zonedMs(pinned[1], Number(pinned[2]) * 60 + Number(pinned[3]), tz) : Date.now();
    return addDays(dateIn(tz, now), ahead) === addDays(trip.date_start!, k);
  });
  if (i < 0) return text('');
  const day = days[i];
  return text(alarmText(alarmLines(day, day.stops ?? [])));
}
