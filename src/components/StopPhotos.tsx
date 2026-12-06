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

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StopPhoto } from '@/lib/supabase';

const GAP = 3;
/** Row height at most: 240px on a phone, rising to 320px at 820px wide and up. */
const CAP = 'clamp(240px, calc(240px + (100vw - 393px) * 0.1874), 320px)';

export function StopPhotos({ photos, style }: { photos: StopPhoto[]; style?: React.CSSProperties }) {
  const [open, setOpen] = useState<StopPhoto | null>(null);
  if (!photos.length) return null;
  const shapes = photos.map(p => p.width / p.height);
  const sum = shapes.reduce((a, b) => a + b, 0);
  return (
    <div style={style}>
      <div style={{
        display: 'flex', alignItems: 'flex-start', gap: GAP,
        width: '100%', maxWidth: `calc(${CAP} * ${sum.toFixed(4)} + ${GAP * (photos.length - 1)}px)`,
        borderRadius: 8, overflow: 'hidden',
      }}>
        {photos.map((p, i) => (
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
        ))}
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
