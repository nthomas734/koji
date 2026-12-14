'use client';

import { useEffect, useId, useState } from 'react';
import type { Leg } from '@/lib/supabase';
import { changeLine, fmtSpan, legClock, legsSummary, legNowText, type LegNow, type TimedLeg } from '@/lib/legs';
import { tieLabel } from '@/lib/textFit';
import { JourneyGlyph } from './JourneyTicket';

// The legs dropdown (2026-12-13, mockup koji-multileg-ticket-2026-12-13.html,
// frames 2-5): the first thing in a journey ticket's body when the stop has two
// or more legs. The ticket's top is untouched; this says what comes first
// ("3 trains, then the ferry") and opens one row per leg with the change
// between each. Closed by default. While the clock is inside the journey its
// subline names the next leg, finished legs fade and the next one is tinted;
// it never opens or reopens itself. The one exception is a tap on the Now
// card's Ticket button (openLegs), which opens this journey's dropdown once;
// closing it afterwards sticks. Styles: `.legs-*` in globals.css.

const OPEN_EVENT = 'koji:legs-open';

/** Open the legs dropdown on stop `id`'s ticket (the Now card's Ticket tap). */
export function openLegs(id: number) {
  window.dispatchEvent(new CustomEvent<number>(OPEN_EVENT, { detail: id }));
}

/** A person walking, drawn in the ticket glyphs' 44x18 box. */
function WalkGlyph({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 44 18" width={size} height={size * 18 / 44} aria-hidden="true" style={{ display: 'block' }}>
      <circle cx="22.5" cy="2.6" r="2" fill="currentColor" />
      <path d="M22 5.6l-2.4 5.2M22 5.6l1.2 5.4 3 5.2M21.2 10.8l-2.6 5.4M22.4 7.4l3.4 2.2M21.6 7.2l-3.2 2.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** "Walk to Uno Station · in 7 min": a line breaks only between its parts,
 *  never inside a short one ("Uno / Station"), and the dot stays on the line
 *  before. A long part may still wrap at its spaces. */
function Parts({ text }: { text: string }) {
  const parts = text.split(' · ');
  if (parts.length < 2) return <>{tieLabel(text)}</>;
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          <span style={p.length <= 24 ? { whiteSpace: 'nowrap' } : undefined}>{p}{i < parts.length - 1 ? '\u00a0·' : ''}</span>
          {i < parts.length - 1 ? ' ' : ''}
        </span>
      ))}
    </>
  );
}

function LegGlyph({ mode, size }: { mode: Leg['mode']; size: number }) {
  if (mode === 'walk') return <WalkGlyph size={size} />;
  return <JourneyGlyph mode={mode === 'ferry' ? 'ferry' : mode === 'bus' ? 'car' : 'train'} size={size} />;
}

export function LegsFold({ stopId, legs, label, now }: {
  stopId: number;
  legs: TimedLeg[];
  label: string | null | undefined;
  /** Set while the clock is inside this journey. */
  now: LegNow | null;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  useEffect(() => {
    const onOpen = (e: Event) => { if ((e as CustomEvent<number>).detail === stopId) setOpen(true); };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, [stopId]);
  const live = now ? legNowText(now) : null;
  const lead = live ? live.lead : label?.trim() || `${legs.length} legs`;
  const sub = live ? live.sub : legsSummary(legs);
  return (
    <>
      <button type="button" className={`legs-fold${live ? ' now' : ''}`} aria-expanded={open} aria-controls={id}
        onClick={() => setOpen(o => !o)}>
        <span className="legs-pips">
          {legs.map((l, i) => <LegGlyph key={i} mode={l.mode} size={l.main ? 18 : 13} />)}
        </span>
        <span className="legs-lbl">
          {tieLabel(lead)}
          <small><Parts text={sub} /></small>
        </span>
        <svg className="legs-chev" viewBox="0 0 12 8" width="12" height="8" aria-hidden="true">
          <path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
      <div className="legs-list" id={id} hidden={!open}>
        {legs.map((l, i) => {
          const done = !!now && i < now.index;
          const next = !!now && i === now.index;
          const cls = ['legs-leg', l.main ? 'main' : '', done ? 'done' : '', next ? 'next' : ''].filter(Boolean).join(' ');
          const right = next && !now!.riding ? (now!.minutes < 1 ? 'now' : `in ${fmtSpan(now!.minutes)}`) : `→ ${legClock(l.arrMin)}`;
          return (
            <div key={i}>
              <div className={cls}>
                <span className="legs-d num">{legClock(l.depMin)}</span>
                <LegGlyph mode={l.mode} size={22} />
                <span className="legs-w">{tieLabel(l.label)}{l.sub?.trim() && <small>{tieLabel(l.sub)}</small>}</span>
                <span className="legs-r num">{right}</span>
              </div>
              {i < legs.length - 1 && (
                <div className={`legs-chg${done ? ' done' : ''}`}><Parts text={changeLine(legs, i)} /></div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
