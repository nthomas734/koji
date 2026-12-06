'use client';

// Photos at the top of a stop card, finished trips only (lib/finished,
// koji_photos). One row, every frame whole at its own shape: a justified row.
// The frames grow by their proportions (flex-grow = width/height, basis 0),
// so they share one height and fill the row; the row's width is capped at
// what CAP high would need, so a row that would stand taller than CAP stops
// short instead, left-aligned with the text. A lone portrait is CAP high and
// as wide as its shape, never stretched across the card. Nothing is cropped
// beyond rounding, so `focus` is not used here. The row sits inside the
// card's padding (a part-width row flush in the card's corner looked
// unfinished), reserves its height from the frames' shapes, loads lazily, and
// opens the whole photo on a tap. Nathan turned down tall photos and then
// hard crops: keep CAP where it is and keep the frames whole.
//
// On a phone a row of wide frames comes out short (three landscapes are
// about 75px tall at 393px). Where one row would be under SPLIT_UNDER high,
// the frames go over two short rows instead (each at most SPLIT_CAP), whole
// and justified, at the split that leaves neither row stranded (splitAt).
// Nathan chose this gentler split: an earlier 130px / 240px version turned a
// 115px strip into about 470px of photos. Each instance writes its own container
// query for the width at which that happens, so the server render is already
// right and nothing shifts. Phones only: at 820px and up it is one row.

import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StopPhoto } from '@/lib/supabase';

const GAP = 3;
/** Row height at most: 240px on any phone (to 430px wide), rising to 320px at 820px wide and up. */
const CAP = 'clamp(240px, calc(240px + (100vw - 430px) * 0.20513), 320px)';
const sumOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** A phone row shorter than this goes over two rows. */
const SPLIT_UNDER = 100;
/** Each of the two rows is at most this high, so a split stop stays near 300px of photos. */
const SPLIT_CAP = 150;
/** A phone card's photo width (393px screen), for judging how full each split row comes out. */
const PHONE_ROW = 335;

/** Where to break the frames into two rows. Each row, at most SPLIT_CAP high,
 *  fills some share of the card; take the split whose emptier row is fullest
 *  (so no lone frame is left stranded beside an empty card when a better
 *  split exists), and on a tie the one with the fuller first row. */
export function splitAt(shapes: number[]): number {
  const fill = (xs: number[]) => Math.min(1, (SPLIT_CAP * sumOf(xs) + GAP * (xs.length - 1)) / PHONE_ROW);
  let best = 1, score = -1, lead = -1;
  for (let k = 1; k < shapes.length; k++) {
    const a = fill(shapes.slice(0, k)), b = fill(shapes.slice(k));
    const m = Math.min(a, b);
    if (m > score + 1e-6 || (Math.abs(m - score) <= 1e-6 && a > lead + 1e-6)) { best = k; score = m; lead = a; }
  }
  return best;
}

const capWidth = (cap: string, shapes: number[]) => `calc(${cap} * ${sumOf(shapes).toFixed(4)} + ${GAP * (shapes.length - 1)}px)`;

export function StopPhotos({ photos, style }: { photos: StopPhoto[]; style?: React.CSSProperties }) {
  const [open, setOpen] = useState<StopPhoto | null>(null);
  const cls = 'sp' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!photos.length) return null;
  const shapes = photos.map(p => p.width / p.height);
  const k = photos.length > 1 ? splitAt(shapes) : photos.length;
  // One row is under SPLIT_UNDER high while the card is narrower than this.
  const splitBelow = Math.ceil(SPLIT_UNDER * sumOf(shapes) + GAP * (photos.length - 1));
  const css = `
.${cls}{container:${cls}/inline-size}
.${cls}>div{display:flex;flex-direction:column;align-items:flex-start;gap:${GAP}px}
.${cls}>div>div{display:flex;align-items:flex-start;gap:${GAP}px;width:100%;border-radius:8px;overflow:hidden}
.${cls}>div>div:first-child{max-width:${capWidth(`${SPLIT_CAP}px`, shapes.slice(0, k))}}
.${cls}>div>div:last-child{max-width:${capWidth(`${SPLIT_CAP}px`, shapes.slice(k))}}
`;
  const oneRow = `
.${cls}>div{flex-direction:row;width:100%;max-width:${capWidth(CAP, shapes)};border-radius:8px;overflow:hidden}
.${cls}>div>div{display:contents}
`;
  const rules = k < photos.length
    // Two rows only on a phone-width page whose card is too narrow for one tall enough.
    ? `${css}@media (min-width:820px){${oneRow}}@container ${cls} (width >= ${splitBelow}px){${oneRow}}`
    : `${css}${oneRow}`;
  const frame = (p: StopPhoto, i: number) => (
    <button
      key={p.src}
      type="button"
      onClick={() => setOpen(p)}
      aria-label={p.alt ? `Open the photo: ${p.alt}` : 'Open the photo'}
      style={{
        // Grow by shape, x100 so the factors sum past 1 and a lone frame fills its row.
        flex: `${(shapes[i] * 100).toFixed(2)} ${(shapes[i] * 100).toFixed(2)} 0`, minWidth: 0, aspectRatio: `${p.width} / ${p.height}`,
        padding: 0, border: 'none', background: 'var(--border)', cursor: 'zoom-in', display: 'block',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={p.src}
        srcSet={`${p.src} 900w, ${p.large} 2000w`}
        sizes={`(min-width: 820px) ${Math.round(320 * shapes[i])}px, ${Math.round(240 * shapes[i])}px`}
        width={p.width}
        height={p.height}
        alt={p.alt}
        loading="lazy"
        decoding="async"
        style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }}
      />
    </button>
  );
  return (
    <div className={cls} style={style}>
      <style>{rules}</style>
      <div>
        <div>{photos.slice(0, k).map((p, i) => frame(p, i))}</div>
        {k < photos.length && <div>{photos.slice(k).map((p, i) => frame(p, k + i))}</div>}
      </div>
      {open && createPortal(<PhotoView photo={open} onClose={() => setOpen(null)} />, document.body)}
    </div>
  );
}

function PhotoView({ photo, onClose }: { photo: StopPhoto; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = was; };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={photo.alt || 'Photo'} onClick={onClose} style={{
      position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(12,10,8,0.94)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 'calc(env(safe-area-inset-top, 0px) + 56px) 12px calc(env(safe-area-inset-bottom, 0px) + 24px)',
      cursor: 'zoom-out',
    }}>
      <button type="button" onClick={onClose} autoFocus style={{
        position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 8px)', right: 8, minWidth: 44, minHeight: 44, padding: '0 14px',
        border: 'none', borderRadius: 999, background: 'rgba(255,255,255,0.12)', color: '#F5F0E8',
        fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '0.06em', cursor: 'pointer',
      }}>
        Close
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.large} alt={photo.alt} width={photo.width} height={photo.height}
        style={{ display: 'block', maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto', objectFit: 'contain', borderRadius: 4 }} />
    </div>
  );
}
