'use client';

import { createContext, useContext, type CSSProperties } from 'react';
import type { ReservedFlag } from '@/lib/supabase';

// ── RESERVED CORNER ─────────────────────────────────────────────────────────
// A stop with a booking linked to it gets a torn corner at the card's top
// right, in the ticket's dashed line: "Reserved" once booked, "Book ahead"
// until then. The flags come from the server (getReservedFlags), keyed by stop
// id and nothing else; koji_bookings itself never reaches the page.

const ReservedContext = createContext<Record<number, ReservedFlag>>({});
export const ReservedProvider = ReservedContext.Provider;
export function useReserved(stopId: number): ReservedFlag | null {
  return useContext(ReservedContext)[stopId] ?? null;
}

// For the owner only, the corner is also a way to the booking's row on the
// board. The ids come from /api/prep (owner cookie), after the page has drawn,
// never from the page's props; for everyone else this map stays empty and the
// corner stays a plain mark.
const BookingLinkContext = createContext<Map<number, number>>(new Map());
export const BookingLinkProvider = BookingLinkContext.Provider;
export const bookingHref = (bookingId: number) => `/admin/bookings#b-${bookingId}`;
export function useBookingHref(stopId: number): string | null {
  const id = useContext(BookingLinkContext).get(stopId);
  return id == null ? null : bookingHref(id);
}

/** A bigger tap area than the small mark shows, inside whatever clips it. */
function HitArea({ inset }: { inset: string }) {
  return <span aria-hidden style={{ position: 'absolute', inset }} />;
}

/** Brass deepened to 4.7:1 on the card; --brass itself is 2.7:1, decoration only. */
const BRASS_INK = '#8C6B2E';

export const label = (flag: ReservedFlag) => (flag === 'booked' ? 'Reserved' : 'Book ahead');

/** Room the card's top row leaves for the corner (its width less the card's 14px padding, plus a gap), so the tag pill never runs under it.
 *  The owner's linked corner carries an arrow too, about 12px more. */
export const CORNER_ROOM = 88;
export const CORNER_ROOM_LINKED = 100;

export function ReservedCorner({ flag, href }: { flag: ReservedFlag; href?: string | null }) {
  const needed = flag === 'needed';
  const edge = `1.5px dashed ${needed ? 'var(--brass)' : 'var(--border-mid)'}`;
  const style: CSSProperties = {
    position: 'absolute', right: -1, top: -1, zIndex: 1,
    background: 'var(--surface)', borderLeft: edge, borderBottom: edge, borderBottomLeftRadius: 10,
    padding: '4px 10px 5px', fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.16em',
    textTransform: 'uppercase', lineHeight: 1.3, whiteSpace: 'nowrap', color: needed ? BRASS_INK : 'var(--ink-3)',
  };
  if (!href) return <span style={style}>{label(flag)}</span>;
  // The card clips above and to the right, so the extra reach goes left and down.
  return (
    <a href={href} aria-label={`${label(flag)}: booking details`}
      style={{ ...style, textDecoration: 'none', WebkitTapHighlightColor: 'transparent' }}>
      <HitArea inset="0 0 -12px -14px" />
      {label(flag)}<span aria-hidden style={{ marginLeft: 4 }}>→</span>
    </a>
  );
}

/** The same mark as a chip, for the check-in card, whose top is the night band. */
export function ReservedChip({ flag, href }: { flag: ReservedFlag; href?: string | null }) {
  const needed = flag === 'needed';
  const style: CSSProperties = {
    fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '0.1em', textTransform: 'uppercase', lineHeight: 1.3,
    border: `1.5px dashed ${needed ? 'var(--brass)' : 'var(--border-mid)'}`, borderRadius: 6, padding: '0 6px',
    whiteSpace: 'nowrap', color: needed ? BRASS_INK : 'var(--ink-3)',
  };
  if (!href) return <span style={style}>{label(flag)}</span>;
  return (
    <a href={href} aria-label={`${label(flag)}: booking details`}
      style={{ ...style, position: 'relative', textDecoration: 'none', WebkitTapHighlightColor: 'transparent' }}>
      <HitArea inset="-10px -4px" />
      {label(flag)}
    </a>
  );
}
