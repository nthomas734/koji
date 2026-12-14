import { NextResponse } from 'next/server';
import { supabaseAdmin, type Day } from '@/lib/supabase';
import { isOwner } from '@/lib/owner';
import { planWarnings, type WarnBooking } from '@/lib/planWarnings';

export const dynamic = 'force-dynamic';

// The owner's private warnings for one trip (lib/planWarnings.ts), drawn at the
// top of Before you go. Worked out here, per request, behind the koji_admin
// cookie: the prerendered page, part pages and signed-out phones never see them.
//
//   GET ?slug=<trip slug>   { warnings: PlanWarning[] }   (401 without the cookie)

export async function GET(req: Request) {
  if (!(await isOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const slug = new URL(req.url).searchParams.get('slug');
  if (!slug) return NextResponse.json({ error: 'slug required' }, { status: 400 });
  const db = supabaseAdmin();
  const { data: trip, error } = await db.from('koji_trips').select('id, date_start').eq('slug', slug).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!trip) return NextResponse.json({ warnings: [] });
  const [{ data: days, error: e1 }, { data: bookings, error: e2 }] = await Promise.all([
    db.from('koji_days')
      .select('*, stops:koji_stops(*, fixed:koji_fixed(*))')
      .eq('trip_id', trip.id)
      .order('sort_order')
      .order('sort_order', { referencedTable: 'koji_stops' }),
    db.from('koji_bookings')
      .select('id, title, kind, status, window_type, opens_on, stop_id')
      .eq('trip_id', trip.id)
      .order('sort_order')
      .order('id'),
  ]);
  if (e1 || e2) return NextResponse.json({ error: (e1 ?? e2)!.message }, { status: 500 });
  for (const d of (days ?? []) as Day[]) for (const s of d.stops ?? []) {
    s.fixed?.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  }
  const warnings = planWarnings(trip, (days ?? []) as Day[], (bookings ?? []) as WarnBooking[]);
  return NextResponse.json({ warnings }, { headers: { 'Cache-Control': 'no-store' } });
}
