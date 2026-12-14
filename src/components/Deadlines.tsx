'use client';

// Deadlines on the trip page (2026-12-10, mockup
// mockups/koji-prep-desk-deadlines-2026-12-10.html §3). One colour, cinnabar,
// means "fixed", and nothing else time-related on the page uses it. The logic
// is lib/deadlines.ts; this file only draws it:
//   - OutDoor: "Out the door" and the alarm under a day's header (out_by)
//   - FixedToday: the day's fixed points in one short list
//   - TomorrowCard and the quiet rows: today's page following the clock
//     (lib/dayFold.ts, 2026-12-13)
//   - FixedFoot / MissBox / TicketBand / StubDot: the marks on the stops
//   - DeadlineCard: the Now card turned cinnabar
// Nothing shows on a trip that is over, or on a finished trip's versions
// (DeadlinesProvider `on`).

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Day, Stop } from '@/lib/supabase';
import { renderMd } from '@/lib/markdown';
import { CINNABAR, CINNABAR_INK } from '@/lib/dress';
import {
  type DeadlineNow, type FixedPoint, alarmLines, clockParts, fixedOfDay, fullClock, outTimes, shortClock, shortcutHref, stopMarks,
} from '@/lib/deadlines';
import { type Tomorrow, firstDeparture, shortPoint, splitPoints, tomorrowDue, underway } from '@/lib/dayFold';
import { tieLabel } from '@/lib/textFit';

const LIGHT = '#FFF4EC';
const LIGHT_2 = '#FFE2D4';
const tint = (p: number) => `color-mix(in srgb, ${CINNABAR} ${p}%, var(--surface))`;

const Ctx = createContext<{ on: boolean; owner: boolean }>({ on: false, owner: false });

export function DeadlinesProvider({ on, owner, children }: { on: boolean; owner: boolean; children: React.ReactNode }) {
  return <Ctx.Provider value={{ on, owner }}>{children}</Ctx.Provider>;
}

export const useDeadlines = () => useContext(Ctx);

const lab: React.CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase' };

/** "working time": a time not ticketed yet (out_tentative / koji_fixed.tentative).
 *  Quiet: small sans, sentence case, never cinnabar. */
const WORKING = 'working time';
const workingNote: React.CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 12.5, fontWeight: 400, letterSpacing: 0, textTransform: 'none', whiteSpace: 'nowrap' };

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
          {out.tentative && <span style={{ ...workingNote, display: 'inline-block', marginLeft: 8, verticalAlign: '0.35em', color: faint }}>{WORKING}</span>}
        </div>
        {out.note && <p style={{ fontSize: 13.5, lineHeight: 1.4, marginTop: 5, color: hard ? LIGHT_2 : 'var(--ink-2)', textWrap: 'pretty' }}>{out.note}</p>}
      </div>
      <div style={{
        borderLeft: `1.5px dashed ${hard ? 'rgba(255,244,236,.45)' : 'var(--border-mid)'}`,
        padding: '12px 14px', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', gap: 2, minWidth: 104,
      }}>
        <div style={{ ...lab, color: faint }}>Alarm</div>
        <div className="num" style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 19 }}>{shortClock(out.alarm)}{clockParts(out.alarm)[1]}</div>
        {owner && !out.tentative && (
          <a href={shortcutHref(alarmLines(day, stops))} className="tap" style={{
            fontFamily: 'var(--font-mono)', fontSize: 11, marginTop: 4, color: hard ? LIGHT_2 : 'var(--ink-2)',
            textDecoration: 'underline', textUnderlineOffset: 3, whiteSpace: 'nowrap',
          }}>set it →</a>
        )}
      </div>
    </div>
  );
}

/** One fixed row: filled dot = hard, ring = soft. Tap goes to the stop. */
function FixedRow({ p, line, faded, nowMin = null }: { p: FixedPoint; line: boolean; faded?: boolean; nowMin?: number | null }) {
  // A journey under way (legs, departure gone, not arrived): the time goes
  // to ink and the row says "In progress · arrives 9:42" (lib/dayFold underway).
  const going = nowMin != null && !faded ? underway(p, nowMin) : null;
  return (
    <a href={`#stop-${p.stop.id}`} className="tap" style={{
      display: 'grid', gridTemplateColumns: '62px 14px minmax(0, 1fr)', gap: 8, alignItems: 'start',
      padding: '6px 0', position: 'relative', color: 'inherit', textDecoration: 'none', opacity: faded ? 0.5 : undefined,
    }}>
      <span className="num" style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 13, color: going ? 'var(--ink-3)' : CINNABAR_INK, textAlign: 'right', paddingTop: 1, whiteSpace: 'nowrap' }}>{p.f.at}</span>
      <i aria-label={p.hard ? 'fixed' : 'should'} style={{
        width: 10, height: 10, borderRadius: '50%', margin: '5px 2px 0', position: 'relative', zIndex: 1, boxSizing: 'border-box',
        background: p.hard ? CINNABAR : 'var(--surface)', border: p.hard ? 'none' : `2px solid ${CINNABAR}`,
      }} />
      {line && <span aria-hidden style={{ position: 'absolute', left: 76, top: 16, bottom: -8, borderLeft: `2px solid color-mix(in srgb, ${CINNABAR} 30%, transparent)` }} />}
      <span style={{ fontSize: 14, lineHeight: 1.35, minWidth: 0 }}>
        {going && (
          <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
            In progress<span style={{ fontWeight: 400, color: 'var(--ink-2)' }}> · arrives {shortClock(going.arrives)}</span>
          </span>
        )}
        {tieLabel(p.f.label)}
        {p.f.tentative && <small style={{ ...workingNote, fontSize: 12, color: 'var(--ink-3)' }}> · {WORKING}</small>}
        {p.f.note && <small style={{ display: 'block', fontSize: 12, color: 'var(--ink-3)' }}>{tieLabel(p.f.note)}</small>}
      </span>
    </a>
  );
}

const fixedBox: React.CSSProperties = { marginTop: 10, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '12px 14px 10px' };

function FixedHead({ title, count }: { title: string; count: number }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
      <b style={{ fontSize: 15, fontWeight: 600 }}>{title}</b>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>{count} {count === 1 ? 'point' : 'points'}</span>
    </div>
  );
}

const canMove = (
  <div style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 300, fontSize: 14, color: 'var(--ink-3)', marginTop: 6 }}>
    Everything between these can move.
  </div>
);

/** The chevron on the quiet rows; turns with aria-expanded (.quiet-chev in globals.css). */
const Chev = () => (
  <svg className="quiet-chev" width="12" height="8" viewBox="0 0 12 8" aria-hidden style={{ flex: 'none' }}>
    <path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

/**
 * A fold the reader can override: null while it follows the clock, then
 * whatever they last chose, kept for the session so it never reopens (or
 * closes) by itself after a tap.
 */
function useManualFold(key: string): [boolean | null, (v: boolean) => void] {
  const k = `koji:fold:${key}`;
  const [v, setV] = useState<boolean | null>(null);
  useEffect(() => {
    try { const s = sessionStorage.getItem(k); setV(s == null ? null : s === '1'); } catch { /* private mode */ }
  }, [k]);
  const set = useCallback((nv: boolean) => {
    setV(nv);
    try { sessionStorage.setItem(k, nv ? '1' : '0'); } catch { /* private mode */ }
  }, [k]);
  return [v, set];
}

/**
 * The day's fixed points. Off today, or before anything has passed, the list
 * as it always was. Once some are behind, those fold under one row at the
 * foot ("2 earlier: 7:32 train, 9:22 ferry", expands in place) and the
 * heading says "Still ahead today". `only` = 'ahead' draws just the ones
 * still ahead (the evening, above tomorrow's card); 'past' just the finished
 * ones (inside "Today · all done").
 */
function FixedToday({ points, past = [], only, dayId, nowMin = null }: { points: FixedPoint[]; past?: FixedPoint[]; only?: 'ahead' | 'past'; dayId: number; nowMin?: number | null }) {
  const [open, setOpen] = useManualFold(`earlier:${dayId}`);
  if (only === 'ahead') {
    if (!points.length) return null;
    return (
      <div style={fixedBox}>
        <FixedHead title="Still ahead today" count={points.length} />
        {points.map((p, i) => <FixedRow key={p.f.id} p={p} line={i < points.length - 1} nowMin={nowMin} />)}
      </div>
    );
  }
  if (only === 'past') {
    if (!past.length) return null;
    return (
      <div style={fixedBox}>
        <FixedHead title="Earlier today" count={past.length} />
        {past.map((p, i) => <FixedRow key={p.f.id} p={p} line={i < past.length - 1} faded />)}
      </div>
    );
  }
  const all = [...past, ...points].sort((a, b) => a.at - b.at || a.f.sort_order - b.f.sort_order);
  if (!all.length) return null;
  if (!past.length) {
    // Nothing behind yet: the list as it always was.
    return (
      <div style={fixedBox}>
        <FixedHead title="Fixed today" count={all.length} />
        {all.map((p, i) => <FixedRow key={p.f.id} p={p} line={i < all.length - 1} nowMin={nowMin} />)}
        {canMove}
      </div>
    );
  }
  const expanded = open === true;
  const names = past.slice(0, 3).map(shortPoint).join(', ') + (past.length > 3 ? ', …' : '');
  // With everything behind, the heading stays "Fixed today" over the fold.
  const still = points.length > 0 && !expanded;
  return (
    <div style={fixedBox}>
      <FixedHead title={still ? 'Still ahead today' : 'Fixed today'} count={still ? points.length : all.length} />
      {points.map((p, i) => <FixedRow key={p.f.id} p={p} line={i < points.length - 1} nowMin={nowMin} />)}
      {points.length > 0 && canMove}
      {expanded && (
        <div id={`earlier-${dayId}`} style={{ borderTop: '1px solid var(--border)', marginTop: 8, paddingTop: 2 }}>
          {past.map((p, i) => <FixedRow key={p.f.id} p={p} line={i < past.length - 1} faded />)}
        </div>
      )}
      <button type="button" className="quiet-earlier" aria-expanded={expanded} aria-controls={`earlier-${dayId}`} onClick={() => setOpen(!expanded)}>
        <span style={{ minWidth: 0, textWrap: 'pretty' }}>{tieLabel(`${past.length} earlier: ${names}`)}</span>
        <Chev />
      </button>
    </div>
  );
}

/** A one-line row that folds what's under it: "Morning  Out at 7:00 · alarm 6:00". */
function QuietRow({ expanded, onToggle, controls, children }: { expanded: boolean; onToggle: () => void; controls: string; children: React.ReactNode }) {
  return (
    <button type="button" className="quiet-row" aria-expanded={expanded} aria-controls={controls} onClick={onToggle}>
      {children}
      <Chev />
    </button>
  );
}

const big2 = (min: number) => { const [t, ap] = clockParts(min); return <span className="num">{t}<small style={{ fontSize: 16 }}>{ap}</small></span>; };

/** "Sat, Feb 13 - Nathan's birthday…" → headline + subtitle (as parseDayLabel in TripView). */
function splitLabel(label: string): { headline: string; subtitle: string | null } {
  const [h, ...rest] = label.split(/\s+[-–—]\s+/);
  return { headline: h.trim(), subtitle: rest.join(' · ').trim() || null };
}

/** Tomorrow at a glance: in the next day's colour, at the top of today's section. */
function TomorrowCard({ t, onSee }: { t: Tomorrow; onSee: () => void }) {
  const { headline, subtitle } = splitLabel(t.day.label);
  const c = t.accent;
  const dash = `color-mix(in srgb, ${c} 35%, var(--border-mid))`;
  const bigNum: React.CSSProperties = { fontFamily: 'var(--font-serif)', fontWeight: 400, fontSize: 32, lineHeight: 1.05, marginTop: 2, letterSpacing: '-0.01em' };
  return (
    <section aria-label="Tomorrow" style={{
      marginTop: 10, position: 'relative', overflow: 'hidden', borderRadius: 16, padding: '12px 14px 0 19px',
      background: `color-mix(in srgb, ${c} 10%, var(--surface))`, border: `1px solid color-mix(in srgb, ${c} 30%, var(--border))`,
    }}>
      <span aria-hidden style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, background: c }} />
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: c }}>Tomorrow</div>
      <h3 style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, fontSize: 20, lineHeight: 1.15, margin: '3px 0 2px', color: 'var(--ink)' }}>{headline}</h3>
      {subtitle && (
        <div style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 300, fontSize: 14.5, lineHeight: 1.35, color: 'var(--ink-2)', textWrap: 'balance' }}>{tieLabel(subtitle)}</div>
      )}
      {t.out && (
        <div className="tmr-pair" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', margin: '12px 0 4px', borderTop: `1px dashed ${dash}`, borderBottom: `1px dashed ${dash}` }}>
          <div style={{ padding: '9px 0' }}>
            <div style={{ ...lab, color: 'var(--ink-3)' }}>Alarm</div>
            <div style={bigNum}>{big2(t.out.alarm)}</div>
          </div>
          <div className="tmr-pair-r" style={{ padding: '9px 0 9px 14px', borderLeft: `1.5px dashed ${dash}` }}>
            <div style={{ ...lab, color: 'var(--ink-3)' }}>Out the door</div>
            <div style={bigNum}>{big2(t.out.shown)}</div>
            {t.out.tentative && <div style={{ ...workingNote, fontSize: 12, color: 'var(--ink-3)', marginTop: 1 }}>{WORKING}</div>}
          </div>
        </div>
      )}
      {t.out?.note && <p style={{ fontSize: 13.5, lineHeight: 1.4, color: 'var(--ink-2)', margin: '8px 0 6px', textWrap: 'pretty' }}>{tieLabel(t.out.note, 24)}</p>}
      {t.keys.length > 0 && (
        <ul style={{ listStyle: 'none', margin: t.out ? 0 : '10px 0 0', padding: 0 }}>
          {t.keys.map(k => (
            <li key={`${k.stopId}-${k.at}`} style={{ display: 'grid', gridTemplateColumns: '62px minmax(0, 1fr)', gap: '0 10px', padding: '5px 0', fontSize: 14, lineHeight: 1.35 }}>
              <b className="num" style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 13, whiteSpace: 'nowrap', paddingTop: 1 }}>{fullClock(k.at)}</b>
              <span style={{ minWidth: 0, textWrap: 'pretty' }}>{tieLabel(k.text)}</span>
            </li>
          ))}
        </ul>
      )}
      <a href={`#day-${t.index}`} className="tap" onClick={e => { e.preventDefault(); onSee(); }} style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, marginTop: 4,
        borderTop: `1px solid color-mix(in srgb, ${c} 22%, transparent)`,
        fontSize: 14, fontWeight: 600, color: `color-mix(in srgb, ${c} 75%, var(--ink))`, textDecoration: 'none',
      }}>
        See tomorrow <span aria-hidden>→</span>
      </a>
    </section>
  );
}

/**
 * Under a day's header: the out-the-door block and the fixed list. Today,
 * they follow the clock (lib/dayFold.ts):
 *   - after the first departure, out the door folds to "Morning  Out at 7:00 ·
 *     alarm 6:00", and fixed times behind fold under "N earlier";
 *   - once tomorrow is due, anything still ahead tonight stays on top, then
 *     tomorrow's card, then "Today, Fri, Feb 12 · all done" holding the rest.
 * A tap on either fold is kept for the session (useManualFold).
 */
export function DayDeadlines({ day, stops, nowMin = null, tomorrow = null, onSeeTomorrow }: {
  day: Day; stops: Stop[]; nowMin?: number | null; tomorrow?: Tomorrow | null; onSeeTomorrow?: () => void;
}) {
  const { on } = useDeadlines();
  const [morningOpen, setMorningOpen] = useManualFold(`morning:${day.id}`);
  const [todayOpen, setTodayOpen] = useManualFold(`today:${day.id}`);
  if (!on) return null;
  if (nowMin == null) return <><OutDoor day={day} stops={stops} /><FixedToday points={fixedOfDay(stops)} dayId={day.id} /></>;

  const out = outTimes(day);
  const { ahead, past } = splitPoints(stops, nowMin);
  const dep = firstDeparture(day, fixedOfDay(stops));
  const morningGone = !!out && dep != null && nowMin > dep;

  if (tomorrow && tomorrowDue(stops, nowMin)) {
    const open = todayOpen === true;
    const { headline } = splitLabel(day.label);
    const state = ahead.length ? (past.length ? `${past.length} done` : 'earlier') : 'all done';
    return (
      <>
        <FixedToday points={ahead} only="ahead" dayId={day.id} nowMin={nowMin} />
        <TomorrowCard t={tomorrow} onSee={onSeeTomorrow ?? (() => {})} />
        {(!!out || past.length > 0) && (
          <div style={{ marginTop: 10 }}>
            <QuietRow expanded={open} onToggle={() => setTodayOpen(!open)} controls={`today-${day.id}`}>
              <span style={{ minWidth: 0 }}>Today, <b className="quiet-b">{headline}</b></span>
              <span style={{ flex: 1 }} />
              <span style={{ whiteSpace: 'nowrap' }}>{state}</span>
            </QuietRow>
            {open && (
              <div id={`today-${day.id}`}>
                <OutDoor day={day} stops={stops} />
                <FixedToday points={ahead} past={past} only="past" dayId={day.id} />
              </div>
            )}
          </div>
        )}
      </>
    );
  }

  const morningShown = morningOpen ?? !morningGone;
  return (
    <>
      {out && (morningGone || morningOpen != null) ? (
        <div style={{ marginTop: 10 }}>
          <QuietRow expanded={morningShown} onToggle={() => setMorningOpen(!morningShown)} controls={`morning-${day.id}`}>
            <span style={{ ...lab, color: 'var(--ink-3)', flex: 'none' }}>Morning</span>
            <span style={{ minWidth: 0 }}>Out at <b className="quiet-b">{shortClock(out.shown)}</b> · alarm <b className="quiet-b">{shortClock(out.alarm)}</b></span>
            <span style={{ flex: 1 }} />
          </QuietRow>
          {morningShown && <div id={`morning-${day.id}`}><OutDoor day={day} stops={stops} /></div>}
        </div>
      ) : <OutDoor day={day} stops={stops} />}
      <FixedToday points={ahead} past={past} dayId={day.id} nowMin={nowMin} />
    </>
  );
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

const LEAVE_ROOM = 20;

/** Across the top of a journey ticket with a fixed point: "Don't miss" and the leave time. */
export function TicketBand({ stop }: { stop: Stop }) {
  const { on } = useDeadlines();
  const f = on ? stopMarks(stop).lead : null;
  if (!f) return null;
  const hard = f.level === 'hard';
  const leave = f.leave_by && f.leave_from ? `leave ${f.leave_from} ${f.leave_by.replace(/(am|pm)$/i, '')}` : f.leave_by ? `leave by ${f.leave_by.replace(/(am|pm)$/i, '')}` : '';
  // "working time" only where it fits on one line at 393px beside a short
  // leave line (the mono caps run ~8px a character); otherwise the "Fixed
  // today" row carries it alone.
  const roomy = !!f.tentative && leave.length <= LEAVE_ROOM;
  return (
    <div style={{
      ...lab, fontSize: 11.5, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '2px 12px', flexWrap: 'wrap',
      padding: '7px 16px', borderRadius: '16px 16px 0 0',
      background: hard ? CINNABAR : tint(7), color: hard ? LIGHT : CINNABAR_INK,
      border: hard ? 'none' : `1.5px solid ${CINNABAR}`, borderBottom: hard ? 'none' : undefined,
    }}>
      <b style={{ fontWeight: 700 }}>Don’t miss{roomy && <span style={{ ...workingNote, fontSize: 12, marginLeft: 8, opacity: 0.85 }}>{WORKING}</span>}</b>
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
