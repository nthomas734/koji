'use client';

import { renderMd } from '@/lib/markdown';
import { prepDone, type Prep } from '@/lib/stopPrep';
import { bookingHref } from '@/components/Reserved';

// The owner's "before you go" note on a stop card, in Plan mode only. Amber
// so it reads as a to-do, not as part of the plan. A ticked note is gone from
// the card; the row stays in koji_stop_prep with done_at set. So is a note
// about a booking (booking_id) once that booking is booked or skipped; until
// then the strip links to the booking's row on the board.
const AMBER = '#B7791F';

export function PrepStrip({ prep, onToggle }: { prep: Prep; onToggle: () => void }) {
  const done = !!prep.done_at;
  if (prepDone(prep)) return null;
  return (
    <div style={{
      display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 10, padding: '8px 10px',
      borderRadius: 10, background: done ? 'transparent' : `color-mix(in srgb, ${AMBER} 12%, var(--surface))`,
      border: `1px ${done ? 'dashed' : 'solid'} color-mix(in srgb, ${AMBER} ${done ? 25 : 40}%, transparent)`,
    }}>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={done ? 'Mark not done' : 'Mark done'}
        onClick={onToggle}
        style={{
          flexShrink: 0, width: 22, height: 22, marginTop: 1, borderRadius: 6, cursor: 'pointer',
          border: `1.5px solid ${AMBER}`, background: done ? AMBER : 'transparent', color: '#fff',
          fontSize: 13, lineHeight: '19px', padding: 0,
        }}
      >
        {done ? '✓' : ''}
      </button>
      <div style={{ flex: 1, minWidth: 0, opacity: done ? 0.55 : 1 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12, fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', color: AMBER }}>
          <span>Before you go</span>
          {prep.booking_id != null && (
            // Padding with a matching negative margin: a finger-sized target, same line height.
            <a href={bookingHref(prep.booking_id)}
              style={{ padding: '8px 0 8px 8px', margin: '-8px 0 -8px auto', color: AMBER, textDecoration: 'none', whiteSpace: 'nowrap', WebkitTapHighlightColor: 'transparent' }}>
              Booking details →
            </a>
          )}
        </div>
        {/* A bare address ("sound.jp/avenue/schedule/…") breaks rather than
            widening the page at 200% zoom. */}
        <div className="body-content" style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--ink-2)', textDecoration: done ? 'line-through' : 'none', overflowWrap: 'break-word' }}
          dangerouslySetInnerHTML={{ __html: renderMd(prep.prep_md) }} />
      </div>
    </div>
  );
}
