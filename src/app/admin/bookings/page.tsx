import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { supabaseAdmin } from '@/lib/supabase';
import type { Booking } from '@/lib/bookings';
import { alarmsToken, feedToken } from '@/lib/bookingsFeed';
import BookingsBoard, { type BoardTrip } from './BookingsBoard';
import { AlarmsFeed } from './AlarmsFeed';

export const dynamic = 'force-dynamic';

export default async function BookingsPage() {
  const store = await cookies();
  if (store.get('koji_admin')?.value !== process.env.ADMIN_PASSWORD) redirect('/admin/login');

  const db = supabaseAdmin();
  const [{ data: trips }, { data: rows }, { data: outDays }] = await Promise.all([
    db.from('koji_trips').select('id, slug, title, subtitle, date_start, date_end, header_theme, tz').order('date_start', { nullsFirst: false }),
    db.from('koji_bookings').select('*').order('opens_on', { nullsFirst: false }).order('sort_order'),
    // Working times (out_tentative) make no alarms, so they don't count.
    db.from('koji_days').select('trip_id').not('out_by', 'is', null).eq('out_tentative', false),
  ]);

  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'koji-iota.vercel.app';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  const feedPath = `${host}/api/bookings/ics?k=${feedToken()}`;
  // Alarms links: trips not yet over that have out-the-door times (lib/deadlines).
  const withOut = new Set((outDays ?? []).map(d => d.trip_id));
  const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const alarmLinks = ((trips ?? []) as BoardTrip[])
    .filter(t => withOut.has(t.id) && (t.date_end || t.date_start || '') >= yesterday)
    .map(t => ({ title: t.title, url: `${proto}://${host}/api/alarms?k=${alarmsToken()}&trip=${t.slug}` }));

  return (
    <BookingsBoard
      initial={(rows ?? []) as Booking[]}
      trips={(trips ?? []) as BoardTrip[]}
      feedHttp={`${proto}://${feedPath}`}
      feedWebcal={`webcal://${feedPath}`}
      extra={<AlarmsFeed links={alarmLinks} />}
    />
  );
}
