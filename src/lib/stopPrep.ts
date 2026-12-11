'use client';

// "Before you go" notes for the owner's phone (koji_stop_prep via /api/prep).
// Same shape as komaData: a 401 means not Nathan, so nothing is shown or kept;
// a 200 is cached so the strip still shows with no signal.
//
// The same answer carries the ids of the bookings on the trip's stops, so the
// owner's reserved corners can link to the board. They are cached under their
// own key, leaving the notes' cache an array of notes as it always was.

import { useCallback, useEffect, useState } from 'react';
import type { BookingStatus } from '@/lib/bookings';

export interface Prep {
  stop_id: number;
  prep_md: string;
  done_at: string | null;
  /** The booking this note is about. Absent in rows cached before 2026-12-10. */
  booking_id?: number | null;
  /** That booking's effective status, from the server. */
  booking_status?: BookingStatus | null;
}

/** A booking on one of the trip's stops: what the owner's corner links to. */
export interface StopBooking { stop_id: number; id: number; status: BookingStatus }

/** Ticked, or about a booking that is booked or skipped: off the card. */
export function prepDone(p: Prep): boolean {
  return !!p.done_at || p.booking_status === 'booked' || p.booking_status === 'skipped';
}

const key = (tripId: number) => `koji:prep:${tripId}`;
const bookingsKey = (tripId: number) => `koji:prep-bookings:${tripId}`;

/** Per stop, the booking its corner opens: the first one still to book (the
 *  corner reads Book ahead while any is), else the first. */
function linkMap(rows: StopBooking[]): Map<number, number> {
  const out = new Map<number, number>();
  const pending = new Set<number>();
  for (const b of rows) {
    if (!b || typeof b.stop_id !== 'number' || typeof b.id !== 'number') continue;
    const open = b.status !== 'booked';
    if (!out.has(b.stop_id) || (open && !pending.has(b.stop_id))) {
      out.set(b.stop_id, b.id);
      if (open) pending.add(b.stop_id);
    }
  }
  return out;
}

export function useStopPrep(tripId: number) {
  const [byStop, setByStop] = useState<Map<number, Prep>>(new Map());
  const [bookingByStop, setBookingByStop] = useState<Map<number, number>>(new Map());

  const store = useCallback((rows: Prep[]) => {
    setByStop(new Map(rows.map(r => [r.stop_id, r])));
    try { localStorage.setItem(key(tripId), JSON.stringify(rows)); } catch { /* private mode */ }
  }, [tripId]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key(tripId));
      if (raw) setByStop(new Map((JSON.parse(raw) as Prep[]).map(r => [r.stop_id, r])));
      const rawB = localStorage.getItem(bookingsKey(tripId));
      if (rawB) setBookingByStop(linkMap(JSON.parse(rawB) as StopBooking[]));
    } catch { /* corrupt or blocked */ }
    let cancelled = false;
    fetch(`/api/prep?trip=${tripId}`, { cache: 'no-store' })
      .then(async res => {
        if (cancelled) return;
        if (res.status === 401) {
          setByStop(new Map());
          setBookingByStop(new Map());
          try { localStorage.removeItem(key(tripId)); localStorage.removeItem(bookingsKey(tripId)); } catch { /* */ }
          return;
        }
        if (!res.ok) return;
        const json = await res.json();
        if (cancelled) return;
        store((json.prep ?? []) as Prep[]);
        const bookings = Array.isArray(json.bookings) ? (json.bookings as StopBooking[]) : [];
        setBookingByStop(linkMap(bookings));
        try { localStorage.setItem(bookingsKey(tripId), JSON.stringify(bookings)); } catch { /* private mode */ }
      })
      .catch(() => { /* offline: keep the cache */ });
    return () => { cancelled = true; };
  }, [tripId, store]);

  const toggle = useCallback(async (stopId: number) => {
    const cur = byStop.get(stopId);
    if (!cur) return;
    const done = !cur.done_at;
    const next = new Map(byStop);
    next.set(stopId, { ...cur, done_at: done ? new Date().toISOString() : null });
    setByStop(next);
    try {
      const res = await fetch('/api/prep', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stop_id: stopId, done }),
      });
      if (res.ok) store([...next.values()]);
      else setByStop(byStop); // put it back
    } catch {
      setByStop(byStop);
    }
  }, [byStop, store]);

  return { byStop, bookingByStop, toggle };
}
