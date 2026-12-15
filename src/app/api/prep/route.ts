import { availableCards } from '@/lib/stationCard';
import type { DeskCard } from '@/lib/stopPrep';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { isOwner } from '@/lib/owner';
import { type Booking, effectiveStatus } from '@/lib/bookings';

export const dynamic = 'force-dynamic';

// "Before you go" notes: what Nathan has to book or check before a stop's day.
// They live in koji_stop_prep (RLS on, no policies), never in body_md, so the
// page Dez reads carries none of them. Every verb needs the koji_admin cookie.
//
//   GET   ?trip=<id>                 { prep: the trip's notes, each with its
//                                      kind, title, due date and booking
//                                      (id, status, url, stop, opening),
//                                      bookings: [{ stop_id, id, status }],
//                                      todo: the trip's unbooked bookings no
//                                      open note points at,
//                                      desk: the trip's desk cards (koji_desk_cards,
//                                      private: they carry the guest's name) }
//   PATCH { stop_id, done: bool }    tick or untick
//   PUT   { stop_id, prep_md }       write a note ('' removes it)

const BOOKING_COLS = 'id, trip_id, stop_id, title, kind, status, window_type, for_date, opens_on, opens_time, opens_tz, booking_url';
type BookingRow = Pick<Booking, 'id' | 'trip_id' | 'title' | 'kind' | 'status' | 'window_type' | 'for_date' | 'opens_on' | 'opens_time' | 'opens_tz' | 'booking_url'> & { stop_id: number | null };
const CORNERLESS = new Set(['train', 'flight', 'hotel']);
const PREP_COLS = 'stop_id, prep_md, done_at, booking_id, kind, title, due_on, due_label, surface_stop_id';
const DESK_COLS = 'id, stop_id, place, seal, button_label, ask_local, ask_gloss, big_local, big_gloss, address_local, phone, rows, sort_order';

export async function GET(req: Request) {
  if (!(await isOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const trip = Number(new URL(req.url).searchParams.get('trip'));
  if (!trip) return NextResponse.json({ error: 'trip required' }, { status: 400 });
  const db = supabaseAdmin();
  const { data: days, error: e1 } = await db.from('koji_days').select('id').eq('trip_id', trip);
  if (e1) return NextResponse.json({ error: e1.message }, { status: 500 });
  const { data: stops, error: e2 } = await db.from('koji_stops').select('id').in('day_id', (days ?? []).map(d => d.id));
  if (e2) return NextResponse.json({ error: e2.message }, { status: 500 });
  const stopIds = (stops ?? []).map(s => s.id);
  const [{ data, error }, { data: onStops, error: e3 }, { data: onTrip, error: e4 }, { data: deskRows, error: e5 }] = await Promise.all([
    db.from('koji_stop_prep').select(PREP_COLS).in('stop_id', stopIds),
    db.from('koji_bookings').select(BOOKING_COLS).in('stop_id', stopIds).order('id'),
    db.from('koji_bookings').select(BOOKING_COLS).eq('trip_id', trip).order('opens_on', { nullsFirst: false }).order('sort_order').order('id'),
    db.from('koji_desk_cards').select(DESK_COLS).in('stop_id', stopIds).order('stop_id').order('sort_order').order('id'),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // A failed bookings read costs the links, the hiding and the bookings in
  // the list, not the notes: a note with no booking state shows, as before.
  // A note can be about a booking on another stop, so any not already here
  // are fetched by id.
  const linked = e3 ? [] : ((onStops ?? []) as BookingRow[]);
  const tripRows = e4 ? [] : ((onTrip ?? []) as BookingRow[]);
  const byId = new Map<number, BookingRow>([...linked, ...tripRows].map(b => [b.id, b]));
  const missing = [...new Set((data ?? []).map(p => p.booking_id).filter((id): id is number => id != null && !byId.has(id)))];
  if (missing.length) {
    const { data: more } = await db.from('koji_bookings').select(BOOKING_COLS).in('id', missing);
    for (const b of (more ?? []) as BookingRow[]) byId.set(b.id, b);
  }
  const now = new Date();
  const state = (b: BookingRow) => effectiveStatus(b, now);

  // A note whose booking is booked or skipped is hidden on the card, the same
  // as a ticked one (PrepStub), so each note carries its booking's state, and
  // what the stub's buttons and the list need from it.
  const prep = (data ?? []).map(p => {
    const b = p.booking_id != null ? byId.get(p.booking_id) : undefined;
    return {
      ...p,
      booking_status: b ? state(b) : null,
      booking_title: b?.title ?? null,
      booking_url: b?.booking_url ?? null,
      booking_stop_id: b?.stop_id ?? null,
      booking_opens_on: b?.opens_on ?? null,
    };
  });
  // The reserved corners' links: the same bookings getReservedFlags counts
  // (not trains, flights or hotels, not skipped). Ids and states only.
  const bookings = linked
    .filter(b => b.stop_id != null && !CORNERLESS.has(b.kind) && b.status !== 'skipped')
    .map(b => ({ stop_id: b.stop_id as number, id: b.id, status: state(b) }));
  // The list's other rows: every booking of the trip still to book that no
  // open note is about (a ticked note's booking still needs booking).
  const covered = new Set(prep.filter(p => !p.done_at && p.booking_id != null).map(p => p.booking_id as number));
  const todo = tripRows
    .filter(b => !covered.has(b.id))
    .map(b => ({ b, s: state(b) }))
    .filter(({ s }) => s === 'not_open' || s === 'open')
    .map(({ b, s }) => ({
      id: b.id, title: b.title, kind: b.kind, stop_id: b.stop_id, for_date: b.for_date,
      opens_on: b.opens_on, window_type: b.window_type, status: s,
    }));
  // Desk cards ride along (one owner request, one 401 to clear them). A failed
  // read sends no `desk` key, so the phone keeps the cards it has cached.
  const today = now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
  const desk = availableCards((deskRows ?? []) as DeskCard[], byId, today);
  return NextResponse.json(e5 ? { prep, bookings, todo } : { prep, bookings, todo, desk });
}

export async function PATCH(req: Request) {
  if (!(await isOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const stopId = Number(body.stop_id);
  if (!stopId || typeof body.done !== 'boolean') {
    return NextResponse.json({ error: 'stop_id and done required' }, { status: 400 });
  }
  const { data, error } = await supabaseAdmin().from('koji_stop_prep')
    .update({ done_at: body.done ? new Date().toISOString() : null, updated_at: new Date().toISOString() })
    .eq('stop_id', stopId).select('stop_id, prep_md, done_at').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ prep: data });
}

export async function PUT(req: Request) {
  if (!(await isOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const stopId = Number(body.stop_id);
  const md = typeof body.prep_md === 'string' ? body.prep_md.trim() : null;
  if (!stopId || md == null) return NextResponse.json({ error: 'stop_id and prep_md required' }, { status: 400 });
  const db = supabaseAdmin();
  if (!md) {
    const { error } = await db.from('koji_stop_prep').delete().eq('stop_id', stopId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ prep: null });
  }
  const { data, error } = await db.from('koji_stop_prep')
    .upsert({ stop_id: stopId, prep_md: md, updated_at: new Date().toISOString() })
    .select('stop_id, prep_md, done_at').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ prep: data });
}
