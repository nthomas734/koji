// ── TRAIN LIVERY ────────────────────────────────────────────────────────────
// Small touches that tell named Japanese trains apart on a journey ticket:
// a coloured dot beside the train's name in the tag row, and a route line.
// The Tokaido shinkansen all run the same white-and-blue N700s, so the
// difference is borrowed from the station departure boards, which colour the
// name: Nozomi yellow, Hikari red, Kodama blue. Each also gets its own route
// line, from what the name means or what the train does:
//   Every bullet train trails speed streaks off the back of the glyph.
//   Nozomi  dashes that stretch toward the arrival: the fast one, picking up speed.
//   Hikari  a beam of light that brightens toward the arrival (ひかり, "light").
//   Kodama  a tick at every station along the line: the all-stops one.
//   Kamome  a gull over the line (かもめ, "seagull"), JR Kyushu's red on white.
//   Romancecar  a double stripe in Odakyu's rose vermilion.
//   Midori  JR Kyushu green (みどり, "green").
// A "Kodama + Nozomi" label splits the line: ticks, then dashes.
//
// China's labels are train numbers, and the letter in front is the type:
//   G  the fastest class: the Nozomi's dashes that lengthen toward the arrival,
//      and a dot in China Railway red (#E60012, the fill of the CR logo on
//      Wikimedia Commons, File:China_Railways.svg; no official brand value).
//   D  a slower class: steady, even dashes, and the dot in the day's colour,
//      since no source gives a colour for it (the Hexie trains' blue band has
//      no published value).
// Both trail speed streaks. C (intercity) and anything else keep the plain
// dotted line. China renumbers its trains in late December 2026 (new letters
// T, K and X; D narrows to 200 km/h or less): add them here once a 2027
// ticket carries one.
//
// Italy (2026-11-24): Italo, the private high-speed operator. Its trains are
// red with a gold band, so the dot is Italo red and the route line is a thin
// red line with a gold pinstripe under it. It trails the speed streaks like
// China's G and D trains: an AGV / EVO at up to 300 km/h is the same class
// of train, and every high-speed livery here wears them.
//   Red  #A6160A: Italo's own. The fill of the Italo logo (icon-logos-italo)
//        in the SVG sprite italotreno.com serves at /api/getSvgSprite, and the
//        `primary` colour of the site's stylesheet
//        (/Content/NewItaloTreno/css/tailwind.css, rgb(166,22,10)); read
//        2026-11-24. The trains' paint is this red, not a burgundy.
//   Gold #BA953A: no published value. Italo's site gives none (the 2026 gold
//        band, "un'onda dorata", is described on italotreno.com/it/il-treno/
//        italo-evo but has no colour in its CSS or sprite), so this is the
//        mean of three medians sampled from the gold band in Italo's own
//        livery photos on that page (flotta/nuova_livrea_500x500_2 and _3):
//        #B4943E, #BB9C42, #C39232. Approximate; swap it if Italo publishes one.
// Anything not listed keeps the plain dotted line.

import { tieLabel } from '@/lib/textFit';
import { glossOf } from '@/lib/glossary';
import type { Dress } from '@/lib/maps';

export type LineKind = 'dots' | 'speedup' | 'beam' | 'ticks' | 'gull' | 'stripe' | 'steady' | 'italo';

type Livery = { re: RegExp; line: LineKind; bg: string; fg: string; glow?: boolean; bullet?: boolean;
  /** The note's dot takes the day's colour instead (no sourced colour of its own). */
  accentDot?: boolean };

const BOARD = '#17140F';
const CR_RED = '#E60012';
const ITALO_RED = '#A6160A';
const ITALO_GOLD = '#BA953A';
const LIVERIES: Livery[] = [
  { re: /nozomi|のぞみ/i, line: 'speedup', bg: BOARD, fg: '#F6C744', glow: true, bullet: true },
  { re: /hikari|ひかり/i, line: 'beam', bg: BOARD, fg: '#FF5A4E', glow: true, bullet: true },
  { re: /kodama|こだま/i, line: 'ticks', bg: BOARD, fg: '#5AB1FF', glow: true, bullet: true },
  { re: /relay kamome|リレーかもめ/i, line: 'dots', bg: '#FFFFFF', fg: '#C8102E' },
  { re: /kamome|かもめ/i, line: 'gull', bg: '#FFFFFF', fg: '#C8102E', bullet: true },
  { re: /romancecar|ロマンスカー/i, line: 'stripe', bg: '#D9512C', fg: '#FFFFFF' },
  { re: /midori|みどり/i, line: 'dots', bg: '#2E8B57', fg: '#FFFFFF' },
  { re: /huis ten bosch|ハウステンボス/i, line: 'dots', bg: '#E8761B', fg: '#FFFFFF' },
  // China: the number's letter. Anchored, so a Japanese name never matches.
  { re: /^G\d{1,4}\b/, line: 'speedup', bg: CR_RED, fg: '#FFFFFF', bullet: true },
  { re: /^D\d{1,4}\b/, line: 'steady', bg: '', fg: '', bullet: true, accentDot: true },
  // Italy: the operator's name ("Italo 8906"). Whole word, so no Japanese or
  // Chinese label can match.
  { re: /\bitalo\b/i, line: 'italo', bg: ITALO_RED, fg: '#FFFFFF', bullet: true },
];

export type LiveryPart = { text: string; livery: Livery | null };

/** The label's parts ("こだま Kodama + のぞみ Nozomi" is two), each with its livery. */
export function liveryParts(service: string): LiveryPart[] {
  if (!service) return [];
  return service.split(/\s*\+\s*/).map(text => ({ text, livery: LIVERIES.find(l => l.re.test(text)) ?? null }));
}

/** True when the ticket should wear any of these touches. */
export function hasLivery(parts: LiveryPart[]): boolean {
  return parts.some(p => p.livery);
}

/** The train's colour on the departure board, for the small dot beside its name. */
function dotColor(l: Livery, accent?: string): string {
  if (l.accentDot && accent) return accent;
  return l.bg === BOARD || l.bg === '#FFFFFF' ? l.fg : l.bg;
}

/**
 * Which train this is, as a quiet note beside the ticket's tag: a dot in the
 * board's colour, the name in romaji, and what kind of train it is
 * ("● Hikari · semi-fast bullet train"). The kana are dropped here.
 */
export function TrainNote({ parts, kind, color, accent, dress = null, kindColor }: {
  parts: LiveryPart[]; kind: string; color: string;
  /** The night ticket: the kind at full strength in the tag's colour, so it
   *  doesn't fade into the dawn end. */
  kindColor?: string;
  /** The day's colour, for a dot with none of its own (China's D trains). */
  accent?: string;
  /** Dressed trips: the train's name (or, in China, its number) taps
   *  open its glossary line, like the body text. */
  dress?: Dress;
}) {
  const romaji = (t: string) => t.replace(/^[\p{Script=Hiragana}\p{Script=Katakana}ー・]+\s+/u, '');
  // Plain inline text, not flex, so it sits on the tag's baseline.
  return (
    <span style={{
      minWidth: 0, fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 500, lineHeight: 1.3,
      letterSpacing: 0, textTransform: 'none', color, overflowWrap: 'anywhere',
    }}>
      {parts.map((p, i) => {
        const name = romaji(p.text);
        const def = dress ? glossOf(name.replace(/\s+\d+$/, ''), dress) : undefined;
        // A short name ("Nozomi 21") holds whole with its dot; a long one
        // ("G1307 复兴号 CR400AF-Z 智能动车组 Shanghai Hongqiao to …") holds
        // only its first word, and the rest wraps instead of running off the ticket.
        const [, first, rest] = name.length <= 24 ? [name, name, ''] : /^(\S*)([\s\S]*)$/.exec(name)!;
        const gl = (t: string) => def ? <span className="gl" role="button" tabIndex={0} data-gl={def}>{t}</span> : t;
        return (
          // A line may break after an arrow, never inside a dot + first word.
          <span key={i}>
            {i > 0 && <><span style={{ opacity: 0.5, margin: '0 6px' }}>→</span><wbr /></>}
            <span style={{ whiteSpace: 'nowrap' }}>
              {p.livery && <span aria-hidden style={{
                display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: dotColor(p.livery, accent),
                boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.12)', marginRight: 5, verticalAlign: '0.05em',
              }} />}
              {gl(first)}
            </span>
            {rest && gl(rest)}
          </span>
        );
      })}
      {/* The kind wraps with the note ("· fastest / bullet train"); the dot
          stays with its first word. */}
      {kind && <><wbr /><span style={{ opacity: kindColor ? 1 : 0.65, color: kindColor, fontWeight: 400, marginLeft: 6 }}>·{'\u00a0'}{tieLabel(kind)}</span></>}
    </span>
  );
}

const SEG_H = 8;

// The Nozomi's dashes, in a 0–100 run: each a little longer than the last,
// the gaps steady, so the line reads as a train gathering speed. Drawn in an
// SVG that stretches to the segment, with the stroke kept at a fixed width.
const SPEEDUP_PATH = (() => {
  let d = '';
  for (let x = 0, len = 1; x < 100; x += len + 3.4, len += 1.3) d += `M${x.toFixed(1)} 4h${Math.min(len, 100 - x).toFixed(1)}`;
  return d;
})();

/** One stretch of route line in a given style, vertically centred on its box. */
function Segment({ kind, accent }: { kind: LineKind; accent: string }) {
  const base: React.CSSProperties = { flex: 1, height: SEG_H, position: 'relative', minWidth: 0 };
  const mid = (extra: React.CSSProperties): React.CSSProperties => ({ position: 'absolute', left: 0, right: 0, top: '50%', transform: 'translateY(-50%)', ...extra });
  switch (kind) {
    case 'speedup':
      return (
        <div style={base}>
          <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}>
            <path d={SPEEDUP_PATH} stroke={accent} strokeWidth={1.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" fill="none" />
          </svg>
        </div>
      );
    case 'beam':
      return <div style={base}><div style={mid({ height: 2, borderRadius: 2, background: `linear-gradient(90deg, transparent, ${accent} 70%, ${accent})`, boxShadow: `0 0 6px color-mix(in srgb, ${accent} 45%, transparent)` })} /></div>;
    case 'ticks':
      return (
        <div style={base}>
          <div style={mid({ height: 1.5, background: accent })} />
          <div style={mid({ height: 7, background: `repeating-linear-gradient(90deg, transparent 0 5px, ${accent} 5px 6.5px, transparent 6.5px 12px)` })} />
        </div>
      );
    case 'steady':
      // The D train: even dashes, no gathering speed.
      return <div style={base}><div style={mid({ height: 1.5, background: `repeating-linear-gradient(90deg, ${accent} 0 5px, transparent 5px 9px)` })} /></div>;
    case 'italo':
      // Italo's red, with the gold band as a pinstripe under it.
      return <div style={base}><div style={mid({ height: 4, background: `linear-gradient(to bottom, ${ITALO_RED} 0 2px, transparent 2px 3px, ${ITALO_GOLD} 3px 4px)` })} /></div>;
    case 'stripe':
      return <div style={base}><div style={mid({ height: 5, borderTop: `1.5px solid ${accent}`, borderBottom: `1.5px solid ${accent}` })} /></div>;
    default:
      return <div style={base}><div style={mid({ borderTop: `1.5px dotted ${accent}` })} /></div>;
  }
}

/** The route line for a liveried ticket: one segment per part of the label. */
export function LiveryLine({ parts, accent, top }: { parts: LiveryPart[]; accent: string; top: number }) {
  const kinds = parts.map(p => p.livery?.line ?? 'dots');
  // The Romancecar's stripe is its own rose vermilion; the rest take the day's colour.
  const colorOf = (i: number) => kinds[i] === 'stripe' ? parts[i].livery!.bg : accent;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: top - SEG_H / 2, display: 'flex', opacity: 0.75 }}>
      {kinds.map((k, i) => <Segment key={i} kind={k === 'gull' ? 'dots' : k} accent={colorOf(i)} />)}
      {kinds.includes('gull') && <Gull />}
    </div>
  );
}

/** Two gulls riding the air over the first stretch of the line. */
function Gull() {
  const bird = (left: string, top: number, w: number, o: number) => (
    <svg viewBox="0 0 20 8" width={w} height={w * 0.4} aria-hidden="true" style={{ position: 'absolute', left, top, opacity: o }}>
      <path d="M1 3.2 Q5.5 0.2 10 6.6 Q14.5 0.2 19 3.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  return <>{bird('10%', -12, 17, 0.9)}{bird('24%', -7, 11, 0.6)}</>;
}

/** Three streaks off the back of the train, for every bullet train. */
export function SpeedStreaks() {
  return (
    <svg viewBox="0 0 18 10" width="18" height="10" aria-hidden="true" style={{ position: 'absolute', right: '100%', top: 3, marginRight: -4, opacity: 0.6 }}>
      <path d="M17 2h-9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M17 5h-15" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M17 8h-7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
