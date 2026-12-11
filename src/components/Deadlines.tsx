'use client';

// Deadlines on the trip page (2026-12-10, mockup
// mockups/koji-prep-desk-deadlines-2026-12-10.html §3). One colour, cinnabar,
// means "fixed", and nothing else time-related on the page uses it. The logic
// is lib/deadlines.ts; this file only draws it:
//   - OutDoor: "Out the door" and the alarm under a day's header (out_by)
//   - FixedToday: the day's fixed points in one short list
//   - FixedFoot / MissBox / TicketBand / StubDot: the marks on the stops
//   - DeadlineCard: the Now card turned cinnabar
// Nothing shows on a trip that is over, or on a finished trip's versions
// (DeadlinesProvider `on`).

import { createContext, useContext } from 'react';
import type { Day, Stop } from '@/lib/supabase';
import { renderMd } from '@/lib/markdown';
import { CINNABAR, CINNABAR_INK } from '@/lib/dress';
import {
  type DeadlineNow, alarmLines, clockParts, fixedOfDay, outTimes, shortClock, shortcutHref, stopMarks,
} from '@/lib/deadlines';

const LIGHT = '#FFF4EC';
const LIGHT_2 = '#FFE2D4';
const tint = (p: number) => `color-mix(in srgb, ${CINNABAR} ${p}%, var(--surface))`;

const Ctx = createContext<{ on: boolean; owner: boolean }>({ on: false, owner: false });

export function DeadlinesProvider({ on, owner, children }: { on: boolean; owner: boolean; children: React.ReactNode }) {
  return <Ctx.Provider value={{ on, owner }}>{children}</Ctx.Provider>;
}

export const useDeadlines = () => useContext(Ctx);

const lab: React.CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase' };

function Big({ min, small }: { min: number; small: number }) {
  const [t, ap] = clockParts(min);
  return <span className="num">{t}<small style={{ fontSize: small }}>{ap}</small></span>;
}

/** Out the door, and the alarm: under the day's header when the day has out_by. */
function OutDoor({ day, stops }: { day: Day; stops: Stop[] }) {
  const { owner } = useDeadlines();
  const out = outTimes(day);
  if (!out) return null;
  const hard = out.hard;
  const faint = hard ? LIGHT_2 : 'var(--ink-3)';
  return (
    <div style={{
      marginTop: 10, borderRadius: 16, position: 'relative', overflow: 'hidden',
      display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto',
      background: hard ? CINNABAR : 'var(--surface)',
      border: `1px solid ${hard ? CINNABAR_INK : 'var(--border)'}`,
      color: hard ? LIGHT : 'var(--ink)',
    }}>
      {!hard && <span aria-hidden style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, background: 'var(--ink-4)' }} />}
      <div style={{ padding: '12px 12px 12px 18px', minWidth: 0 }}>
        <div style={{ ...lab, color: faint }}>Out the door</div>
        <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, fontSize: 38, lineHeight: 1.05, marginTop: 2, letterSpacing: '-0.01em' }}>
          <Big min={out.shown} small={18} />
        </div>
        {out.note && <p style={{ fontSize: 13.5, lineHeight: 1.4, marginTop: 5, color: hard ? LIGHT_2 : 'var(--ink-2)', textWrap: 'pretty' }}>{out.note}</p>}
      </div>
      <div style={{
        borderLeft: `1.5px dashed ${hard ? 'rgba(255,244,236,.45)' : 'var(--border-mid)'}`,
        padding: '12px 14px', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', gap: 2, minWidth: 104,
      }}>
        <div style={{ ...lab, color: faint }}>Alarm</div>
        <div className="num" style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 19 }}>{shortClock(out.alarm)}{clockParts(out.alarm)[1]}</div>
        {owner && (
          <a href={shortcutHref(alarmLines(day, stops))} className="tap" style={{
            fontFamily: 'var(--font-mono)', fontSize: 11, marginTop: 4, color: hard ? LIGHT_2 : 'var(--ink-2)',
            textDecoration: 'underline', textUnderlineOffset: 3, whiteSpace: 'nowrap',
          }}>set it →</a>
        )}
      </div>
    </div>
  );
}

/** The day's fixed points: filled dot = hard, ring = soft. Tap goes to the stop. */
function FixedToday({ stops }: { stops: Stop[] }) {
  const points = fixedOfDay(stops);
  if (!points.length) return null;
  return (
    <div style={{ marginTop: 10, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '12px 14px 10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <b style={{ fontSize: 15, fontWeight: 600 }}>Fixed today</b>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--ink-3)' }}>{points.length} {points.length === 1 ? 'point' : 'points'}</span>
      </div>
      {points.map((p, i) => (
        <a key={p.f.id} href={`#stop-${p.stop.id}`} className="tap" style={{
          display: 'grid', gridTemplateColumns: '62px 14px minmax(0, 1fr)', gap: 8, alignItems: 'start',
          padding: '6px 0', position: 'relative', color: 'inherit', textDecoration: 'none',
        }}>
          <span className="num" style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 13, color: CINNABAR_INK, textAlign: 'right', paddingTop: 1, whiteSpace: 'nowrap' }}>{p.f.at}</span>
          <i aria-label={p.hard ? 'fixed' : 'should'} style={{
            width: 10, height: 10, borderRadius: '50%', margin: '5px 2px 0', position: 'relative', zIndex: 1, boxSizing: 'border-box',
            background: p.hard ? CINNABAR : 'var(--surface)', border: p.hard ? 'none' : `2px solid ${CINNABAR}`,
          }} />
          {i < points.length - 1 && <span aria-hidden style={{ position: 'absolute', left: 76, top: 16, bottom: -8, borderLeft: `2px solid color-mix(in srgb, ${CINNABAR} 30%, transparent)` }} />}
          <span style={{ fontSize: 14, lineHeight: 1.35, minWidth: 0 }}>
            {p.f.label}
            {p.f.note && <small style={{ display: 'block', fontSize: 12, color: 'var(--ink-3)' }}>{p.f.note}</small>}
          </span>
        </a>
      ))}
      <div style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 300, fontSize: 14, color: 'var(--ink-3)', marginTop: 6 }}>
        Everything between these can move.
      </div>
    </div>
  );
}

/** Under a day's header: the out-the-door block and the fixed list. */
export function DayDeadlines({ day, stops }: { day: Day; stops: Stop[] }) {
  const { on } = useDeadlines();
  if (!on) return null;
  return <><OutDoor day={day} stops={stops} /><FixedToday stops={stops} /></>;
}

/** "If you miss it", from miss_md. Hollow (no wash) for a soft point. */
export function MissBox({ stop }: { stop: Stop }) {
  const { on } = useDeadlines();
  const f = on ? stopMarks(stop).miss : null;
  if (!f) return null;
  const hard = f.level === 'hard';
  return (
    <div style={{
      marginTop: 10, borderRadius: 10, border: `1.5px ${hard ? 'solid' : 'dashed'} ${CINNABAR}`,
      background: hard ? tint(7) : 'transparent', padding: '9px 11px', fontSize: 13.5, lineHeight: 1.45, color: 'var(--ink-2)',
    }}>
      <b style={{ ...lab, display: 'block', marginBottom: 2, fontWeight: 600, color: CINNABAR_INK }}>If you miss it</b>
      <span className="body-content" dangerouslySetInnerHTML={{ __html: renderMd(f.miss_md!) }} />
    </div>
  );
}

/** A plain card's foot: the chip ("Closes 4:30") and its line, then any miss box. */
export function FixedFoot({ stop }: { stop: Stop }) {
  const { on } = useDeadlines();
  if (!on || !stop.fixed?.length) return null;
  const { chip, miss } = stopMarks(stop);
  if (!chip && !miss) return null;
  const hard = chip?.level === 'hard';
  return (
    // Inside the card's text column. When nothing follows, the chip line runs
    // to the card's foot; when the owner's footer follows (a prep stub, a
    // shot note), it stops and they stack under it (.fixed-foot in globals.css).
    <div className="fixed-foot" style={{ marginTop: miss ? 2 : 6 }}>
      {miss && <MissBox stop={stop} />}
      {chip && (
        <div className="fixed-foot-line" style={{
          margin: '10px -14px -12px -18px', borderTop: `1.5px solid ${CINNABAR}`, background: hard ? tint(7) : 'transparent',
          padding: '8px 14px 9px 18px', display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, lineHeight: 1.4, color: 'var(--ink-2)',
        }}>
          <b className="num" style={{
            ...lab, fontWeight: 700, borderRadius: 6, padding: hard ? '2px 7px' : '1px 6px', whiteSpace: 'nowrap', flexShrink: 0,
            background: hard ? CINNABAR : 'transparent', color: hard ? LIGHT : CINNABAR_INK,
            border: hard ? 'none' : `1.5px solid ${CINNABAR}`,
          }}>{chip.chip}</b>
          {chip.line && <span style={{ minWidth: 0, textWrap: 'pretty' }}>{chip.line}</span>}
        </div>
      )}
    </div>
  );
}

/** Across the top of a journey ticket with a fixed point: "Don't miss" and the leave time. */
export function TicketBand({ stop }: { stop: Stop }) {
  const { on } = useDeadlines();
  const f = on ? stopMarks(stop).lead : null;
  if (!f) return null;
  const hard = f.level === 'hard';
  const leave = f.leave_by && f.leave_from ? `leave ${f.leave_from} ${f.leave_by.replace(/(am|pm)$/i, '')}` : f.leave_by ? `leave by ${f.leave_by.replace(/(am|pm)$/i, '')}` : '';
  return (
    <div style={{
      ...lab, fontSize: 11.5, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '2px 12px', flexWrap: 'wrap',
      padding: '7px 16px', borderRadius: '16px 16px 0 0',
      background: hard ? CINNABAR : tint(7), color: hard ? LIGHT : CINNABAR_INK,
      border: hard ? 'none' : `1.5px solid ${CINNABAR}`, borderBottom: hard ? 'none' : undefined,
    }}>
      <b style={{ fontWeight: 700 }}>Don’t miss</b>
      {leave && <span style={{ textAlign: 'right', marginLeft: 'auto' }}>{leave}</span>}
    </div>
  );
}

/** A stub's time with a fixed point: a small dot before it (ring when soft). */
export function StubDot({ stop }: { stop: Stop }) {
  const { on } = useDeadlines();
  const f = on ? stopMarks(stop).lead : null;
  if (!f) return null;
  const hard = f.level === 'hard';
  return <span aria-label={hard ? 'fixed' : undefined} style={{
    display: 'inline-block', width: 7, height: 7, borderRadius: '50%', marginRight: 6, verticalAlign: '1px', boxSizing: 'border-box',
    background: hard ? CINNABAR : 'transparent', border: hard ? 'none' : `1.5px solid ${CINNABAR}`,
  }} />;
}

/** The Now card in cinnabar: inside the last 15 minutes, and past them. */
export function DeadlineCard({ state }: { state: DeadlineNow }) {
  let head = '', big: React.ReactNode = null, line = '', chips: string[] = [], href: string | null = null;
  switch (state.kind) {
    case 'out-late':
      head = `Out the door was ${shortClock(state.shown)}`;
      big = <>{state.left}<small style={{ fontSize: 19 }}> min left</small></>;
      line = state.line;
      break;
    case 'out-go':
      head = `Out the door was ${shortClock(state.shown)}`;
      big = 'Go now';
      line = `${state.behind} ${state.behind === 1 ? 'minute' : 'minutes'} behind.`;
      break;
    case 'leave-soon':
      head = `${state.p.f.label} · ${state.p.f.at}`;
      big = <>Leave in {state.minutes}<small style={{ fontSize: 19 }}> min</small></>;
      chips = state.chain;
      href = `#stop-${state.p.stop.id}`;
      break;
    case 'leave-go':
      head = `${state.p.f.label} · ${state.p.f.at}`;
      big = 'Go now';
      line = `${state.behind} ${state.behind === 1 ? 'minute' : 'minutes'} behind.`;
      href = `#stop-${state.p.stop.id}`;
      break;
    default:
      return null;
  }
  const body = (
    <>
      <div style={{ ...lab, color: '#FFD9C9' }}>{head}</div>
      <div className="num" style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, fontSize: 40, lineHeight: 1.05, marginTop: 4 }}>{big}</div>
      {line && <p style={{ fontSize: 14, lineHeight: 1.5, marginTop: 4, color: '#FFE9DF', textWrap: 'pretty' }}>{line}</p>}
      {chips.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 9 }}>
          {chips.map(c => (
            <span key={c} className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, border: '1px solid rgba(255,244,236,.5)', borderRadius: 99, padding: '3px 9px' }}>{c}</span>
          ))}
        </div>
      )}
    </>
  );
  const box: React.CSSProperties = { display: 'block', marginTop: 10, padding: '12px 14px', borderRadius: 14, background: CINNABAR, color: LIGHT, textDecoration: 'none' };
  return href ? <a href={href} className="tap now-red" style={box}>{body}</a> : <div role="status" className="now-red" style={box}>{body}</div>;
}
