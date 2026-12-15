'use client';

import { createContext, useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DeskCard, DeskRow } from '@/lib/stopPrep';
import { cjkFont } from '@/lib/dress';
import { cjkWordSpans, cjkWords, longestWordChars } from '@/lib/textFit';
import { isStationCard, isRailRow } from '@/lib/stationCard';
import { Placard, PlacardButton, PlacardRule } from './Placard';

// ── DESK CARDS ──────────────────────────────────────────────────────────────
// What to show a hotel front desk: sending the suitcases on, "our bags were
// sent here", a favour (phone a restaurant that takes no online bookings).
// The taxi card's problem with more facts, so the taxi card's placard, in
// Japanese with a small English line under each part so Nathan knows what he
// is showing. Mockup koji-prep-desk-deadlines-2026-12-10.html, 2a-2c.
//
// Private (koji_desk_cards carries the guest's name): the cards come only
// from /api/prep for the owner, cached on the phone (lib/stopPrep.ts), and
// reach the stop cards through this context. Everyone else gets an empty map,
// so no button renders and nothing moves.

const LANG = 'ja';
const FONT = cjkFont(LANG);

const DeskContext = createContext<Map<number, DeskCard[]>>(new Map());
export const DeskCardsProvider = DeskContext.Provider;

/** The stop's desk cards, in order; none for anyone but the owner. */
export function useDeskCards(stopId: number): DeskCard[] {
  return useContext(DeskContext).get(stopId) ?? [];
}

/** The seal character before a button's words, in the card's own font. */
function Seal({ c, size }: { c: string; size: number }) {
  return (
    <span aria-hidden lang={LANG} style={{ fontFamily: FONT, fontWeight: 700, fontSize: size, letterSpacing: 0, textTransform: 'none', lineHeight: 1 }}>
      {c}
    </span>
  );
}

/**
 * One button per card, styled like its card's other buttons:
 *  - `stop`: a plain stop card's row. The first card is the solid ink button
 *    (2a), any more are outlined in the stop's colour.
 *  - `chip`: the check-in card's facts row, beside "taxi card", in its chip.
 *  - `pill`: a journey ticket or a stub, beside its Say it / See the plane.
 * Renders nothing for a stop with no cards (or a viewer who isn't Nathan).
 */
export function DeskButtons({ stopId, variant, color }: {
  stopId: number; variant: 'stop' | 'chip' | 'pill';
  /** The stop's colour: the outline of a second `stop` button, the `pill`'s ink. */
  color?: string;
}) {
  const cards = useDeskCards(stopId);
  const [openId, setOpen] = useState<number | null>(null);
  const open = cards.find(c => c.id === openId);
  if (!cards.length) return null;
  const style = (i: number): React.CSSProperties => {
    const base: React.CSSProperties = { cursor: 'pointer', WebkitTapHighlightColor: 'transparent', display: 'inline-flex', alignItems: 'center', textAlign: 'left' };
    if (variant === 'chip') {
      return {
        ...base, gap: 5, fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '0.02em', lineHeight: 1.3, color: 'var(--ink-3)',
        border: '1px solid var(--border)', borderRadius: 6, padding: '1px 6px', background: 'transparent', whiteSpace: 'normal',
      };
    }
    if (variant === 'pill') {
      return {
        ...base, gap: 6, fontFamily: 'var(--font-mono)', fontSize: 11.5, letterSpacing: '0.04em', lineHeight: 1.3,
        color: color ?? 'var(--ink)', background: 'var(--surface)',
        border: `1px solid color-mix(in srgb, ${color ?? 'var(--ink-3)'} 45%, transparent)`, borderRadius: 999, padding: '5px 11px',
      };
    }
    const solid = i === 0;
    return {
      ...base, gap: 7, fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: 13.5, lineHeight: 1.3,
      borderRadius: 10, padding: '9px 12px', minHeight: 40,
      background: solid ? 'var(--ink)' : 'var(--surface)', color: solid ? 'var(--bg)' : 'var(--ink)',
      border: `1px solid ${solid ? 'var(--ink)' : `color-mix(in srgb, ${color ?? 'var(--ink-3)'} 45%, transparent)`}`,
    };
  };
  const buttons = cards.map((c, i) => (
    <button key={c.id} type="button" data-desk={c.id} onClick={() => setOpen(c.id)} style={style(i)}>
      <Seal c={c.seal} size={variant === 'stop' ? 14 : variant === 'pill' ? 12 : 11} />
      {c.button_label}
    </button>
  ));
  return (
    <>
      {variant === 'stop'
        ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>{buttons}</div>
        : buttons}
      {/* Portalled, like the taxi card: no card ancestor may capture its fixed positioning. */}
      {open && createPortal(<DeskPlacard card={open} onClose={() => setOpen(null)} />, document.body)}
    </>
  );
}

// The English line under each part: for Nathan, small and quiet.
const gloss: React.CSSProperties = {
  fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '0.04em', lineHeight: 1.4, opacity: 0.5, marginTop: 3,
};
const strict: React.CSSProperties = { lineBreak: 'strict', overflowWrap: 'anywhere' };

/** Japanese broken only between words (cjkWords), numbers whole. Without
 *  the segmenter, block numbers and postcodes still never split. */
function Words({ text }: { text: string }) {
  const words = cjkWords(text, LANG);
  if (words) return <>{cjkWordSpans(text, words)}</>;
  return <>{text.split(/(〒?[0-9０-９]+(?:[-－‐ー][0-9０-９]+)+)/).map((part, i) =>
    i % 2 ? <span key={i} style={{ whiteSpace: 'nowrap' }}>{part}</span> : part)}</>;
}

/** The card, full screen on the shared placard (2b, 2c). */
export function DeskPlacard({ card, onClose }: { card: DeskCard; onClose: () => void }) {
  if (isStationCard(card)) return <StationCard card={card} onClose={onClose} />;
  const big = card.big_local?.trim() || null;
  const ask = card.ask_local.trim();
  // The postcode on a line of its own, as the desk writes it on the slip.
  const addr = card.address_local?.trim() || null;
  const post = addr ? /^(〒\s*[0-9０-９]+[-－‐][0-9０-９]+)\s*(.*)$/.exec(addr) : null;
  const rows = card.rows ?? [];
  // The hotel's name, sized like the driver card's: its longest word fits the
  // card (76px of frame), never under 24px; past that it wraps between words.
  const bigWords = big ? cjkWords(big, LANG) : null;
  const longest = big ? longestWordChars(bigWords, big) : 1;
  return (
    <Placard
      label={`Show to the desk · ${card.place}`}
      seal={card.seal} sealLang={LANG} sealFont={FONT}
      onClose={onClose} align="start"
    >
      <div>
        {big ? (
          <>
            <div lang={LANG} style={{ fontFamily: FONT, fontSize: 17, lineHeight: 1.6, opacity: 0.78, ...strict }}><Words text={ask} /></div>
            <div style={gloss}>{card.ask_gloss}</div>
            <div lang={LANG} style={{
              fontFamily: FONT, fontWeight: 700, lineHeight: 1.28, marginTop: 12, ...strict,
              ...(bigWords ? {} : { wordBreak: 'keep-all' }),
              fontSize: `max(24px, min(clamp(28px, 8vw, 44px), calc((100vw - 76px) / ${longest})))`,
            }}>{cjkWordSpans(big, bigWords)}</div>
            {card.big_gloss && <div style={gloss}>{card.big_gloss}</div>}
          </>
        ) : (
          <>
            <div lang={LANG} style={{ fontFamily: FONT, fontWeight: 600, fontSize: 21, lineHeight: 1.6, ...strict }}><Words text={ask} /></div>
            <div style={gloss}>{card.ask_gloss}</div>
          </>
        )}

        {(addr || card.phone) && (
          <>
            <div style={{ margin: '18px 0' }}><PlacardRule /></div>
            {addr && (
              <div lang={LANG} style={{ fontFamily: FONT, fontSize: 20, lineHeight: 1.5, ...strict }}>
                {post
                  ? <><span style={{ display: 'block', whiteSpace: 'nowrap' }}>{post[1]}</span><Words text={post[2]} /></>
                  : <Words text={addr} />}
              </div>
            )}
            {card.phone && (
              // The number stays whole, so under 260px (200% zoom) it steps
              // down to fit the card (76px of frame; a mono digit is 0.6em).
              <div style={{
                fontFamily: 'var(--font-mono)', lineHeight: 1.5, marginTop: addr ? 6 : 0, overflowWrap: 'anywhere',
                fontSize: `min(18px, calc((100vw - 76px) / ${([...card.phone].length * 0.62).toFixed(2)}))`,
              }}>
                TEL <span style={{ whiteSpace: 'nowrap' }}>{card.phone}</span>
              </div>
            )}
          </>
        )}

        {rows.length > 0 && (
          <>
            <div style={{ margin: '18px 0 6px' }}><PlacardRule /></div>
            {rows.map((r, i) => <Row key={i} row={r} />)}
          </>
        )}
      </div>
    </Placard>
  );
}

/** Key at the left, the value (its `\n`s kept) and its English under it.
 *  Under 260px (200% zoom) the key sits above the value (globals.css). */
function Row({ row }: { row: DeskRow }) {
  return (
    <div className="desk-row" style={{
      display: 'grid', gridTemplateColumns: '86px minmax(0, 1fr)', gap: 10, padding: '10px 0',
      borderTop: '1px solid rgba(243, 238, 228, 0.12)',
    }}>
      <span lang={LANG} style={{ fontFamily: FONT, fontSize: 14, opacity: 0.65, paddingTop: 3, ...strict }}><Words text={row.k} /></span>
      <div style={{ minWidth: 0 }}>
        <div lang={LANG} style={{ fontFamily: FONT, fontSize: 19, fontWeight: 600, lineHeight: 1.4, ...strict }}>
          {row.v.split('\n').map((line, i) => <div key={i}><Words text={line} /></div>)}
        </div>
        {row.gloss && <div style={gloss}>{row.gloss}</div>}
      </div>
    </div>
  );
}

// The same private card is reachable before departure and beside the taxi chip.
export function StationButtons() {
  const cards = [...useContext(DeskContext).values()].flat().filter(isStationCard);
  const [id, setId] = useState<number | null>(null);
  const current = cards.find(c => c.id === id);
  if (!cards.length) return null;
  return (
    <>
      {cards.map(c => <button type="button" key={c.id} aria-haspopup="dialog" onClick={() => setId(c.id)}
        style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 14px', marginTop: 12,
          background: 'var(--ink)', color: 'var(--bg)', border: 0, borderRadius: 12, cursor: 'pointer', fontSize: 14 }}>
        <Seal c={c.seal} size={16} />{c.button_label}
      </button>)}
      {current && createPortal(<StationCard card={current} onClose={() => setId(null)} />, document.body)}
    </>
  );
}

function StationCard({ card, onClose }: { card: DeskCard; onClose: () => void }) {
  const key = 'koji:station:hidden:' + card.id;
  const [hidden, setHidden] = useState<string[]>(() => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(value) ? value : [];
    } catch { return []; }
  });
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(true);
  const rows = card.rows.filter(isRailRow);
  const visible = rows.filter(r => !hidden.includes(r.leg));
  function toggle(leg: string) {
    const next = hidden.includes(leg) ? hidden.filter(l => l !== leg) : [...hidden, leg];
    setHidden(next);
    try { localStorage.setItem(key, JSON.stringify(next)); setSaved(true); }
    catch { setSaved(false); }
  }
  return (
    <Placard key={String(editing)} label={editing ? 'Choose trains' : card.place}
      seal={card.seal} sealLang={LANG} sealFont={FONT} onClose={onClose} align="start">
      <div style={{ maxWidth: 580, width: '100%', margin: '0 auto' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 18 }}>
          <PlacardButton onClick={() => setEditing(!editing)} primary={editing}>
            {editing ? (visible.length ? 'Show station staff' : 'Done') : 'Choose trains'}
          </PlacardButton>
          <PlacardButton onClick={onClose}>Close</PlacardButton>
        </div>
        {editing ? <p>Keep the rides you still need checked. This only changes this card on this device.</p>
          : visible.length ? <>
            <div lang="ja" style={{ fontFamily: FONT, fontSize: 18, lineHeight: 1.55, ...strict }}>{card.ask_local}</div>
            <div style={gloss}>{card.ask_gloss}</div>
          </> : <p>All rides are hidden. Choose trains to bring one back.</p>}
        {!saved && <p role="status">Selections will reset when you close this card.</p>}
        {(editing ? rows : visible).map(r => {
          const details = <>
            <div style={{ ...gloss, opacity: 0.8, fontSize: 13 }} lang="ja">{r.k}</div>
            <div lang="ja" style={{ fontFamily: FONT, fontWeight: 600, fontSize: 20, lineHeight: 1.45, whiteSpace: 'pre-line', ...strict }}>{r.v}</div>
            <div style={{ ...gloss, fontSize: 12, opacity: 0.7 }}>{r.gloss}</div>
          </>;
          return <div key={r.leg} style={{ marginTop: 14 }}>
            <PlacardRule />
            {editing ? <label onClick={e => e.stopPropagation()} style={{ display: 'flex', gap: 12, alignItems: 'center', paddingTop: 10 }}>
              <input type="checkbox" checked={!hidden.includes(r.leg)} onChange={() => toggle(r.leg)}
                style={{ width: 22, height: 22, flexShrink: 0 }} />
              <div style={{ minWidth: 0, opacity: hidden.includes(r.leg) ? 0.55 : 1 }}>{details}</div>
            </label> : <div style={{ paddingTop: 8 }}>{details}</div>}
          </div>;
        })}
      </div>
    </Placard>
  );
}
