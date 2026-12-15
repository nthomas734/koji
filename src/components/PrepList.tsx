'use client';

// ── BEFORE YOU GO: THE LIST ─────────────────────────────────────────────────
// For the owner, in Plan mode, on a trip still to come: a pill at the top of
// the itinerary ("Before you go", "1 now · 14 later ›"; the dot is amber
// while anything is due now) that raises one list of every open note and
// every booking of the trip still to book that no note is about. Grouped Now
// (due today or earlier, or its booking open), a month at a time by due date,
// On the trip (`ask` notes, or due inside the trip), No date yet.
//
// A row with a note closes the sheet and opens that note's stub on its card;
// a booking on a stop goes to the stop's card; a booking with no stop (a
// train not linked to one) goes to its row on the board.
//
// On the whole trip's page, the owner's private warnings (PlanWarnings) sit at
// the top of the sheet, and the pill counts them ("1 to fix · …"). With none,
// neither shows anything.

import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSheetDismiss, GRAB_BUTTON_STYLE } from '@/components/useSheetDismiss';
import { StationButtons } from './DeskCard';
import { openPrepStub } from '@/components/PrepStub';
import { PlanWarnings, usePlanWarnings } from '@/components/PlanWarnings';
import { bookingHref } from '@/components/Reserved';
import { prepDone, type Prep } from '@/lib/stopPrep';
import {
  KIND, NOW_DOT, NOW_INK, groupPrep, longDay, monthDay, prepKind, prepTitle, weekdayDay,
  type PrepGroup, type PrepItem, type TodoBooking,
} from '@/lib/prepItems';

/** The phone's date, YYYY-MM-DD. */
function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

export function PrepList({ notes, todo, days, dateStart, dateEnd }: {
  notes: Map<number, Prep>;
  todo: TodoBooking[];
  /** The trip's days in order, with their stops' ids. */
  days: { stops?: { id: number }[] | null }[];
  dateStart: string | null;
  dateEnd: string | null;
}) {
  const [open, setOpen] = useState(false);
  // Where to go once the sheet has closed (a ref: a reduced-motion close is immediate).
  const go = useRef<PrepItem | null>(null);
  // Or, from a warning, an in-page anchor ("day-3", "stop-612").
  const jump = useRef<string | null>(null);
  const warnings = usePlanWarnings();

  const items = useMemo(() => {
    // Each stop's date, from its day (date_start + index).
    const dayOf = new Map<number, string>();
    if (dateStart) days.forEach((d, i) => (d.stops ?? []).forEach(s => dayOf.set(s.id, addDays(dateStart, i))));
    const out: PrepItem[] = [];
    for (const n of notes.values()) {
      if (prepDone(n)) continue;
      const kind = prepKind(n.kind);
      out.push({
        // In a list, a note about a booking goes by the booking's name: two
        // stubs both read "Ask the Fukuoka concierge to book it".
        key: `n${n.stop_id}`, kind, title: n.booking_title?.trim() || prepTitle(n.title, n.prep_md),
        due: n.due_on ?? n.booking_opens_on ?? null,
        open: n.booking_status === 'open',
        stopId: n.stop_id, note: true, bookingId: n.booking_id ?? null,
        word: KIND[kind].word, day: dayOf.get(n.stop_id) ?? null,
      });
    }
    for (const b of todo) {
      out.push({
        key: `b${b.id}`, kind: 'book', title: b.title, due: b.opens_on, open: b.status === 'open',
        stopId: b.stop_id != null && dayOf.has(b.stop_id) ? b.stop_id : null, note: false, bookingId: b.id,
        word: b.window_type === 'deadline' ? 'to do' : KIND.book.word,
        day: (b.stop_id != null ? dayOf.get(b.stop_id) : null) ?? b.for_date,
      });
    }
    return out;
  }, [notes, todo, days, dateStart]);

  const today = localToday();
  const groups = useMemo(() => groupPrep(items, today, dateStart, dateEnd), [items, today, dateStart, dateEnd]);
  const nowCount = groups.find(g => g.now)?.items.length ?? 0;
  const later = items.length - nowCount;

  // The jump waits for the sheet to go: closing puts the page back where it
  // was (unlockPage), which would undo a scroll made any earlier.
  const sheet = useSheetDismiss({
    open,
    onClose: () => {
      setOpen(false);
      const target = go.current;
      go.current = null;
      const anchor = jump.current;
      jump.current = null;
      if (anchor) {
        // Instant: html's smooth scroll stalls partway down a long trip.
        window.setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior }), 30);
        return;
      }
      if (!target) return;
      window.setTimeout(() => {
        if (target.note && target.stopId != null) openPrepStub(target.stopId);
        else if (target.stopId != null) document.getElementById(`stop-${target.stopId}`)?.scrollIntoView({ block: 'start' });
      }, 30);
    },
  });

  if (!items.length && !warnings.length) return null;
  const count = [
    warnings.length ? `${warnings.length} to fix` : null,
    items.length ? `${nowCount} now · ${later} later` : null,
  ].filter(Boolean).join(' · ');

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} className="pressable"
        style={{
          all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8,
          width: 'calc(100% - 24px)', margin: '14px 12px 0', minHeight: 44, padding: '8px 14px',
          background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 999,
          fontFamily: 'var(--font-sans)', fontSize: 14, fontWeight: 600, color: 'var(--ink)', flexWrap: 'wrap',
          WebkitTapHighlightColor: 'transparent',
        }}>
        <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', flex: '0 0 auto', background: nowCount ? NOW_DOT : 'var(--ink-4)' }} />
        Before you go
        <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 400, color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>
          {count} ›
        </span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div className="owner-layer" role="dialog" aria-label="Before you go" aria-modal="true">
          <div className="owner-scrim" ref={sheet.backdropRef} onClick={sheet.dismiss} />
          <div className="owner-sheet" ref={sheet.sheetRef} style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 22px)' }}>
            <div {...sheet.handleProps}>
              <button type="button" aria-label="Close" onClick={sheet.onHandleClick} style={{ ...GRAB_BUTTON_STYLE, margin: '-10px 0 0', padding: '10px 0 12px' }}>
                <div className="owner-grab" style={{ margin: '0 auto' }} />
              </button>
              <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, fontSize: 22, lineHeight: 1.25, color: 'var(--ink)', margin: '0 2px' }}>Before you go</h2>
            </div>
            <StationButtons />
            <PlanWarnings warnings={warnings} onJump={id => { jump.current = id; sheet.dismiss(); }} />
            {groups.map(g => <Group key={g.key} group={g} onPick={it => { go.current = it; sheet.dismiss(); }} />)}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

function Group({ group, onPick }: { group: PrepGroup; onPick: (it: PrepItem) => void }) {
  return (
    <section>
      <h3 style={{
        display: 'flex', alignItems: 'center', gap: 8, margin: '16px 0 4px',
        fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 400, letterSpacing: '0.12em', textTransform: 'uppercase',
        color: group.now ? NOW_INK : 'var(--ink-3)',
      }}>
        {group.label}
        <span aria-hidden style={{ flex: 1, borderTop: '1px solid var(--border)' }} />
      </h3>
      {group.items.map((it, i) => <Row key={it.key} it={it} group={group} last={i === group.items.length - 1} onPick={onPick} />)}
    </section>
  );
}

function Row({ it, group, last, onPick }: { it: PrepItem; group: PrepGroup; last: boolean; onPick: (it: PrepItem) => void }) {
  // Due now reads in the deep amber; otherwise the kind's colour.
  const color = group.now ? NOW_INK : KIND[it.kind].text;
  const when = group.now
    ? (it.open ? 'open' : it.due ? monthDay(it.due) : '')
    : group.trip
      ? (it.due ? weekdayDay(it.due) : it.day ? weekdayDay(it.day) : '')
      : it.due ? monthDay(it.due) : '—';
  const small = [it.word, it.day ? longDay(it.day) : null].filter(Boolean).join(' · ');
  const style: React.CSSProperties = {
    all: 'unset', boxSizing: 'border-box', cursor: 'pointer', width: '100%', minHeight: 44,
    display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 0',
    borderBottom: last ? 'none' : '1px solid var(--border)', WebkitTapHighlightColor: 'transparent',
  };
  const inner = (
    <>
      <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, fontWeight: 700, width: 50, flex: '0 0 50px', paddingTop: 2, color }}>{when}</span>
      <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.4, color: 'var(--ink)', overflowWrap: 'break-word' }}>
        {it.title}
        <small style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-3)', marginTop: 1 }}>{small}</small>
      </span>
    </>
  );
  if (it.stopId == null) {
    return it.bookingId != null
      ? <a href={bookingHref(it.bookingId)} style={style}>{inner}</a>
      : <div style={{ ...style, cursor: 'default' }}>{inner}</div>;
  }
  return <button type="button" onClick={() => onPick(it)} style={style}>{inner}</button>;
}
