'use client';

// "Before you go" notes for the owner's phone (koji_stop_prep via /api/prep).
// Same shape as komaData: a 401 means not Nathan, so nothing is shown or kept;
// a 200 is cached so the stubs still show with no signal.
//
// The same answer carries the ids of the bookings on the trip's stops, so the
// owner's reserved corners can link to the board, and the trip's bookings
// still to book that no note is about, for the list. Each is cached under its
// own key, leaving the notes' cache an array of notes as it always was.
//
// It also carries the trip's desk cards (koji_desk_cards: what to show a hotel
// front desk). They are used at the desk, maybe with no signal, so they are
// cached too, under koji:desk:<trip>; a 401 clears them with the rest.

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BookingStatus } from '@/lib/bookings';
import type { ReservedFlag } from '@/lib/supabase';
import type { TodoBooking } from '@/lib/prepItems';

export interface Prep {
  stop_id: number;
  prep_md: string;
  done_at: string | null;
  /** The booking this note is about. Absent in rows cached before 2026-12-10. */
  booking_id?: number | null;
  /** That booking's effective status, from the server. */
  booking_status?: BookingStatus | null;
  /** 'book' | 'check' | 'ask'; null or absent reads as 'check'. */
  kind?: string | null;
  /** The bold line; absent means the note's first sentence. */
  title?: string | null;
  /** YYYY-MM-DD the job comes due. */
  due_on?: string | null;
  /** The "when" words ("opens about Dec 15"); absent means due_on, formatted. */
  due_label?: string | null;
  /** A second stop whose card also shows the stub (an `ask` note's check-in). */
  surface_stop_id?: number | null;
  /** The booking's own name ("LAO LEE"): the list's title for a note about a booking. */
  booking_title?: string | null;
  booking_url?: string | null;
  booking_stop_id?: number | null;
  booking_opens_on?: string | null;
}

/** One row of a desk card: the Japanese key, the value (`\n` breaks a line)
 *  and the English line under it for Nathan. */
export interface DeskRow { k: string; v: string; gloss?: string | null; leg?: string; booking_id?: number; travel_date?: string }

/** A card to show a hotel front desk (koji_desk_cards). Private: it carries
 *  the guest's name, so it only ever comes from /api/prep. */
export interface DeskCard {
  id: number;
  stop_id: number;
  place: string;
  seal: string;
  button_label: string;
  ask_local: string;
  ask_gloss: string;
  big_local: string | null;
  big_gloss: string | null;
  address_local: string | null;
  phone: string | null;
  rows: DeskRow[];
  sort_order: number;
}

/** A booking on one of the trip's stops: what the owner's corner links to. */
export interface StopBooking { stop_id: number; id: number; status: BookingStatus }

/** Ticked, or about a booking that is booked or skipped: off the card. */
export function prepDone(p: Prep): boolean {
  return !!p.done_at || p.booking_status === 'booked' || p.booking_status === 'skipped';
}

const key = (tripId: number) => `koji:prep:${tripId}`;
const bookingsKey = (tripId: number) => `koji:prep-bookings:${tripId}`;
const todoKey = (tripId: number) => `koji:prep-todo:${tripId}`;
const deskKey = (tripId: number) => `koji:desk:${tripId}`;

/** Per stop, its desk cards in order; rows that aren't cards are dropped. */
function deskMap(rows: DeskCard[]): Map<number, DeskCard[]> {
  const out = new Map<number, DeskCard[]>();
  for (const c of rows) {
    if (!c || typeof c.stop_id !== 'number' || typeof c.ask_local !== 'string') continue;
    if (!out.has(c.stop_id)) out.set(c.stop_id, []);
    out.get(c.stop_id)!.push({ ...c, rows: Array.isArray(c.rows) ? c.rows.filter(r => r && typeof r.k === 'string' && typeof r.v === 'string') : [] });
  }
  for (const list of out.values()) list.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  return out;
}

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
  const [stopBookings, setStopBookings] = useState<StopBooking[]>([]);
  const [todo, setTodo] = useState<TodoBooking[]>([]);
  const [desk, setDesk] = useState<Map<number, DeskCard[]>>(new Map());
  // Bookings marked booked on this phone since the page loaded: their stops'
  // corners read Reserved at once, before the server's flags catch up.
  const [marked, setMarked] = useState<Set<number>>(new Set());

  const store = useCallback((rows: Prep[]) => {
    setByStop(new Map(rows.map(r => [r.stop_id, r])));
    try { localStorage.setItem(key(tripId), JSON.stringify(rows)); } catch { /* private mode */ }
  }, [tripId]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key(tripId));
      if (raw) setByStop(new Map((JSON.parse(raw) as Prep[]).map(r => [r.stop_id, r])));
      const rawB = localStorage.getItem(bookingsKey(tripId));
      if (rawB) setStopBookings(JSON.parse(rawB) as StopBooking[]);
      const rawT = localStorage.getItem(todoKey(tripId));
      if (rawT) setTodo(JSON.parse(rawT) as TodoBooking[]);
      const rawD = localStorage.getItem(deskKey(tripId));
      if (rawD) setDesk(deskMap(JSON.parse(rawD) as DeskCard[]));
    } catch { /* corrupt or blocked */ }
    let cancelled = false;
    fetch(`/api/prep?trip=${tripId}`, { cache: 'no-store' })
      .then(async res => {
        if (cancelled) return;
        if (res.status === 401) {
          setByStop(new Map());
          setStopBookings([]);
          setTodo([]);
          setDesk(new Map());
          try { [key, bookingsKey, todoKey, deskKey].forEach(k => localStorage.removeItem(k(tripId))); } catch { /* */ }
          return;
        }
        if (!res.ok) return;
        const json = await res.json();
        if (cancelled) return;
        store((json.prep ?? []) as Prep[]);
        const bookings = Array.isArray(json.bookings) ? (json.bookings as StopBooking[]) : [];
        const later = Array.isArray(json.todo) ? (json.todo as TodoBooking[]) : [];
        setStopBookings(bookings);
        setTodo(later);
        setMarked(new Set());
        // No `desk` key means the server couldn't read them: keep the cache.
        const cards = Array.isArray(json.desk) ? (json.desk as DeskCard[]) : null;
        if (cards) setDesk(deskMap(cards));
        try {
          if (cards) localStorage.setItem(deskKey(tripId), JSON.stringify(cards));
          localStorage.setItem(bookingsKey(tripId), JSON.stringify(bookings));
          localStorage.setItem(todoKey(tripId), JSON.stringify(later));
        } catch { /* private mode */ }
      })
      .catch(() => { /* offline: keep the cache */ });
    return () => { cancelled = true; };
  }, [tripId, store]);

  const bookingByStop = useMemo(() => linkMap(stopBookings), [stopBookings]);

  /** Per card, the notes it shows: its own first, then any surfaced on it. */
  const notesAt = useMemo(() => {
    const out = new Map<number, Prep[]>();
    const add = (s: number, p: Prep) => { if (!out.has(s)) out.set(s, []); out.get(s)!.push(p); };
    for (const p of byStop.values()) add(p.stop_id, p);
    for (const p of byStop.values()) if (p.surface_stop_id != null && p.surface_stop_id !== p.stop_id) add(p.surface_stop_id, p);
    return out;
  }, [byStop]);

  /** Tick or untick a note; resolves true once saved. */
  const toggle = useCallback(async (stopId: number): Promise<boolean> => {
    const cur = byStop.get(stopId);
    if (!cur) return false;
    const done = !cur.done_at;
    const next = new Map(byStop);
    next.set(stopId, { ...cur, done_at: done ? new Date().toISOString() : null });
    setByStop(next);
    try {
      const res = await fetch('/api/prep', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stop_id: stopId, done }),
      });
      if (res.ok) { store([...next.values()]); return true; }
      setByStop(byStop); // put it back
      return false;
    } catch {
      setByStop(byStop);
      return false;
    }
  }, [byStop, store]);

  /** Mark a note's booking booked on the board (/api/admin/bookings). The
   *  stub goes and the corner turns to Reserved at once; both come back if the
   *  save fails. Resolves true once saved. */
  const markBooked = useCallback(async (stopId: number): Promise<boolean> => {
    const cur = byStop.get(stopId);
    const id = cur?.booking_id;
    if (!cur || id == null) return false;
    const prevPrep = byStop, prevBookings = stopBookings, prevMarked = marked;
    const next = new Map(byStop);
    for (const [s, p] of next) if (p.booking_id === id) next.set(s, { ...p, booking_status: 'booked' });
    const nextBookings = stopBookings.map(b => (b.id === id ? { ...b, status: 'booked' as const } : b));
    setByStop(next);
    setStopBookings(nextBookings);
    setMarked(new Set(marked).add(id));
    const undo = () => { setByStop(prevPrep); setStopBookings(prevBookings); setMarked(prevMarked); };
    try {
      const res = await fetch(`/api/admin/bookings?id=${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'booked' }),
      });
      if (!res.ok) { undo(); return false; }
      store([...next.values()]);
      const cards = [...desk.values()].flat().flatMap(card => {
        const rows = card.rows.filter(row => row.booking_id !== id);
        return rows.length === card.rows.length ? [card] : rows.length ? [{ ...card, rows }] : [];
      });
      setDesk(deskMap(cards));
      try { localStorage.setItem(deskKey(tripId), JSON.stringify(cards)); } catch { /* private mode */ }
      try { localStorage.setItem(bookingsKey(tripId), JSON.stringify(nextBookings)); } catch { /* private mode */ }
      return true;
    } catch {
      undo();
      return false;
    }
  }, [byStop, stopBookings, marked, store, tripId, desk]);

  /** The server's corner flags, with the stops of bookings marked booked here
   *  turned to Reserved once nothing on them is left to book. */
  const liveFlags = useCallback((flags: Record<number, ReservedFlag>): Record<number, ReservedFlag> => {
    if (!marked.size) return flags;
    const out = { ...flags };
    const stops = new Set(stopBookings.filter(b => marked.has(b.id)).map(b => b.stop_id));
    for (const s of stops) {
      if (out[s] && stopBookings.every(b => b.stop_id !== s || b.status === 'booked')) out[s] = 'booked';
    }
    return out;
  }, [marked, stopBookings]);

  return { byStop, notesAt, bookingByStop, todo, desk, toggle, markBooked, liveFlags };
}
