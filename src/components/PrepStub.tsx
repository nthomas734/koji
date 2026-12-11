'use client';

// ── BEFORE YOU GO: THE STUB ─────────────────────────────────────────────────
// The owner's note on a stop card, in Plan mode only: a tear-off along the
// card's foot (a dashed tear line, a punched notch at each end, a faint tint
// of the note's kind). Closed, it is one line saying what the job is and, in
// mono, what kind and when. Tapped, it opens in place: the note, the buttons
// that do the job (the booking site, a call), "Booking details →" to the
// board, and Mark booked (or Done for a note with no booking).
//
// A note leaves the card once ticked or once its booking is booked or skipped
// (prepDone). An `ask` note also shows on its surface stop (usually that
// day's check-in), so the job is where and when it gets done.
//
// The list (PrepList) opens a stub by sending `koji:prep-open` with the
// note's stop id; the stub on that stop's own card opens and scrolls into
// view.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { renderMd } from '@/lib/markdown';
import { prepDone, type Prep } from '@/lib/stopPrep';
import { bookingHref } from '@/components/Reserved';
import { KIND, japanPhone, prepKind, prepTitle, prepWhen, siteName, type PrepKind } from '@/lib/prepItems';

export const PREP_OPEN_EVENT = 'koji:prep-open';

/** Open the stub for the note on `stopId`, on that stop's own card. */
export function openPrepStub(stopId: number) {
  window.dispatchEvent(new CustomEvent(PREP_OPEN_EVENT, { detail: { stop: stopId } }));
}

export function KindIcon({ kind }: { kind: PrepKind }) {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden
      style={{ fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }}>
      {kind === 'book' && <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>}
      {kind === 'check' && <path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v4h-4" />}
      {kind === 'ask' && <path d="M5 18h14M6 18a6 6 0 0 1 12 0M12 9V7M10 7h4" />}
    </svg>
  );
}

/** The notes for one card: its own, plus any surfaced here from another stop.
 *  Sits last in the card's footer and reaches the card's edges and foot. */
export function PrepStubs({ notes, host, onDone, onBooked }: {
  notes: Prep[];
  /** The stop whose card this is. */
  host: number;
  onDone: (stopId: number) => Promise<boolean>;
  onBooked: (stopId: number) => Promise<boolean>;
}) {
  const live = notes.filter(n => !prepDone(n));
  const ref = useRef<HTMLDivElement>(null);
  const [card, setCard] = useState<boolean | null>(null);
  // A stub hides while its booking saves, so a failure is kept here: the
  // stub comes back open, saying so.
  const [failedAt, setFailedAt] = useState<number | null>(null);
  const saving = (save: (stopId: number) => Promise<boolean>) => async (stopId: number) => {
    setFailedAt(null);
    const ok = await save(stopId);
    if (!ok) setFailedAt(stopId);
    return ok;
  };

  // Reach the card's edges whatever padding its kind of card has (a stop
  // card, a journey ticket, a check-in card): measure the gap to the
  // article's border box and take it back with negative margins.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !live.length) return;
    const art = el.closest('article');
    setCard(!!art);
    if (!art) return;
    let applied = { l: 0, r: 0, b: 0 };
    const fit = () => {
      const a = art.getBoundingClientRect(), r = el.getBoundingClientRect(), cs = getComputedStyle(art);
      const bl = parseFloat(cs.borderLeftWidth) || 0, br = parseFloat(cs.borderRightWidth) || 0, bb = parseFloat(cs.borderBottomWidth) || 0;
      const l = Math.max(0, r.left - a.left - bl + applied.l);
      const rt = Math.max(0, a.right - r.right - br + applied.r);
      const gap = a.bottom - r.bottom - bb + applied.b;
      // Only the foot: if something sits below (more than padding), leave it.
      const b = gap >= 0 && gap <= 28 ? gap : 0;
      applied = { l, r: rt, b };
      el.style.marginLeft = `${-l}px`;
      el.style.marginRight = `${-rt}px`;
      el.style.marginBottom = `${-b}px`;
      // The last stub's tint follows the card's rounded foot.
      el.style.setProperty('--prep-rl', b ? cs.borderBottomLeftRadius : '0px');
      el.style.setProperty('--prep-rr', b ? cs.borderBottomRightRadius : '0px');
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(art);
    return () => ro.disconnect();
  }, [live.length]);

  if (!live.length) return null;
  return (
    <div ref={ref} style={{
      marginTop: 12, position: 'relative',
      // Not inside a card (a maybe): a small card of its own.
      ...(card === false ? { borderRadius: 14, border: '1px solid var(--border)', marginTop: 8, overflow: 'hidden', ['--prep-rl' as string]: '13px', ['--prep-rr' as string]: '13px' } : null),
    }}>
      {live.map((n, i) => <Stub key={n.stop_id} note={n} host={host} last={i === live.length - 1} failed={failedAt === n.stop_id} onDone={saving(onDone)} onBooked={saving(onBooked)} />)}
    </div>
  );
}

const notch: CSSProperties = {
  position: 'absolute', top: -7, width: 12, height: 12, borderRadius: '50%', background: 'var(--bg)', border: '1px solid var(--border)',
};
const btn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', minHeight: 44, boxSizing: 'border-box',
  fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: 13.5, lineHeight: 1.2,
  borderRadius: 10, padding: '0 12px', textDecoration: 'none', WebkitTapHighlightColor: 'transparent',
};
/** A small button drawn ~30px tall inside a 44px tap area. */
const small = (k: string, solid = false): CSSProperties => ({
  display: 'inline-block', fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: 12.5, lineHeight: 1.4,
  borderRadius: 10, padding: '6px 10px', whiteSpace: 'nowrap',
  border: `1px solid ${solid ? 'var(--ink)' : `color-mix(in srgb, ${k} 45%, transparent)`}`,
  background: solid ? 'var(--ink)' : 'var(--surface)', color: solid ? 'var(--bg)' : 'var(--ink)',
});
const hit: CSSProperties = {
  all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'inline-flex', alignItems: 'center',
  minHeight: 44, margin: '-7px 0', WebkitTapHighlightColor: 'transparent',
};

function Stub({ note, host, last, failed, onDone, onBooked }: {
  note: Prep; host: number; last: boolean; failed: boolean; onDone: (stopId: number) => Promise<boolean>; onBooked: (stopId: number) => Promise<boolean>;
}) {
  const kind = prepKind(note.kind);
  const k = KIND[kind];
  const [open, setOpen] = useState(failed);
  const [confirm, setConfirm] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const title = prepTitle(note.title, note.prep_md);
  const when = prepWhen(note.due_label, note.due_on);
  const phone = japanPhone(note.prep_md);
  const hasBooking = note.booking_id != null;
  const panel = `prep-${host}-${note.stop_id}`;

  // The list opens the stub on the note's own card.
  useEffect(() => {
    if (host !== note.stop_id) return;
    const on = (e: Event) => {
      if ((e as CustomEvent<{ stop: number }>).detail?.stop !== note.stop_id) return;
      setOpen(true);
      requestAnimationFrame(() => requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'center' })));
    };
    window.addEventListener(PREP_OPEN_EVENT, on);
    return () => window.removeEventListener(PREP_OPEN_EVENT, on);
  }, [host, note.stop_id]);

  const book = () => { setConfirm(false); onBooked(note.stop_id); };

  return (
    <div ref={ref} style={{
      position: 'relative', borderTop: '1.5px dashed var(--border-mid)',
      background: `color-mix(in srgb, ${k.color} 7%, var(--surface))`,
      ...(last ? { borderBottomLeftRadius: 'var(--prep-rl, 0px)', borderBottomRightRadius: 'var(--prep-rr, 0px)' } : null),
    }}>
      {/* the punched notches, half outside the card */}
      {/* Clipped to the half inside the card, for cards that don't clip (tickets). */}
      <span aria-hidden style={{ ...notch, left: -7, clipPath: 'inset(0 0 0 50%)' }} />
      <span aria-hidden style={{ ...notch, right: -7, clipPath: 'inset(0 50% 0 0)' }} />
      <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => { setOpen(o => !o); setConfirm(false); }}
        style={{
          all: 'unset', boxSizing: 'border-box', cursor: 'pointer', width: '100%', minHeight: 44,
          display: 'flex', gap: 10, alignItems: 'center', padding: open ? '12px 14px 0 18px' : '10px 12px 10px 18px',
          WebkitTapHighlightColor: 'transparent',
        }}>
        <span style={{
          flex: '0 0 auto', width: 34, height: 34, borderRadius: 10, display: 'grid', placeItems: 'center',
          background: `color-mix(in srgb, ${k.color} 16%, var(--surface))`, color: k.color,
        }}>
          <KindIcon kind={kind} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 14.5, fontWeight: 600, lineHeight: 1.3, color: 'var(--ink)', overflowWrap: 'break-word' }}>{title}</b>
          <span style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: 11.5, lineHeight: 1.4, color: 'var(--ink-3)', marginTop: 2, overflowWrap: 'break-word' }}>
            <em style={{ fontStyle: 'normal', fontWeight: 700, color: k.text }}>{k.label}</em>
            {when && <> · {when}</>}
          </span>
        </span>
        <span aria-hidden style={{ color: 'var(--ink-4)', fontSize: 18, lineHeight: 1, transform: open ? 'rotate(90deg)' : undefined, transition: 'transform 0.15s var(--ease-out)' }}>›</span>
      </button>

      {open && (
        <div id={panel} style={{ padding: '0 14px 14px 18px' }}>
          {/* A bare address breaks rather than widening the page at 200% zoom. */}
          <div className="body-content" style={{ fontSize: 14.5, lineHeight: 1.5, color: 'var(--ink-2)', marginTop: 8, overflowWrap: 'break-word' }}
            dangerouslySetInnerHTML={{ __html: renderMd(note.prep_md) }} />
          {(note.booking_url || phone) && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 11 }}>
              {note.booking_url && (
                <a href={note.booking_url} target="_blank" rel="noopener noreferrer"
                  style={{ ...btn, background: 'var(--ink)', color: 'var(--bg)', border: '1px solid var(--ink)' }}>
                  {siteName(note.booking_url)} ↗
                </a>
              )}
              {phone && (
                <a href={phone.tel} style={{ ...btn, background: 'var(--surface)', color: 'var(--ink)', border: `1px solid color-mix(in srgb, ${k.color} 45%, transparent)` }}>
                  <span>Call <span style={{ whiteSpace: 'nowrap' }}>{phone.shown}</span></span>
                </a>
              )}
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '4px 12px', marginTop: 12, fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-3)' }}>
            {hasBooking ? (
              <a href={bookingHref(note.booking_id as number)}
                style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, margin: '-7px 0', color: 'var(--ink-2)', textDecoration: 'underline', textUnderlineOffset: 3, WebkitTapHighlightColor: 'transparent' }}>
                Booking details →
              </a>
            ) : <span />}
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
              {failed && <span role="status" style={{ color: '#8E231D' }}>Not saved</span>}
              {hasBooking ? (confirm ? (
                <>
                  <span>Booked?</span>
                  <button type="button" onClick={book} style={hit}><span style={small(k.color, true)}>Yes</span></button>
                  <button type="button" onClick={() => setConfirm(false)} style={hit}><span style={small(k.color)}>No</span></button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirm(true)} style={hit}>
                  <span style={small(k.color)}>Mark booked</span>
                </button>
              )) : (
                <button type="button" onClick={() => onDone(note.stop_id)} style={hit}>
                  <span style={small(k.color)}>Done</span>
                </button>
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
