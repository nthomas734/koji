'use client';

// Photos across the top of a stop card, finished trips only (lib/finished,
// koji_photos). One to three frames in a row, each at its own shape: the row
// shares one height and each frame takes the width its proportions need, so
// nothing is cropped. A lone portrait is the exception, cropped square at its
// focus point so one frame never runs a screen tall. Every frame reserves its
// space (aspect-ratio), loads lazily, and opens larger on a tap.

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StopPhoto } from '@/lib/supabase';

const PORTRAIT_CAP = 1;

export function StopPhotos({ photos, style }: { photos: StopPhoto[]; style?: React.CSSProperties }) {
  const [open, setOpen] = useState<StopPhoto | null>(null);
  if (!photos.length) return null;
  const solo = photos.length === 1;
  return (
    <div style={{ display: 'flex', gap: 2, ...style }}>
      {photos.map(p => {
        const natural = p.width / p.height;
        const aspect = solo ? Math.max(natural, PORTRAIT_CAP) : natural;
        return (
          <button
            key={p.src}
            type="button"
            onClick={() => setOpen(p)}
            aria-label={p.alt ? `Open the photo: ${p.alt}` : 'Open the photo'}
            // Grow by shape, scaled so the grow factors sum past 1 and fill the row.
            style={{ flex: `${aspect * 10} 1 0`, minWidth: 0, padding: 0, border: 'none', background: 'var(--border)', cursor: 'zoom-in', display: 'block' }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={p.src}
              srcSet={`${p.src} 900w, ${p.large} 2000w`}
              sizes={`(min-width: 760px) ${Math.round(720 / photos.length)}px, ${Math.round(100 / photos.length)}vw`}
              width={p.width}
              height={Math.round(p.width / aspect)}
              alt={p.alt}
              loading="lazy"
              decoding="async"
              style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: String(aspect), objectFit: 'cover', objectPosition: p.focus || '50% 50%' }}
            />
          </button>
        );
      })}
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
