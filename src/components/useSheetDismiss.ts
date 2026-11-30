'use client';

// ─────────────────────────────────────────────────────────────────────────────
// useSheetDismiss — makes a bottom sheet close the way an iOS sheet does.
//
// Every koji bottom sheet (the owner switcher, the verdict sheet, the dinner
// "Who's voting?" sheet) had a grab handle that did nothing: no drag, and no
// lock on the page behind, so on an iPhone a downward swipe on a sheet too
// short to scroll chained straight to the page and moved the itinerary instead
// (Nathan, 2026-11-29: "it grabs the background instead"). This hook gives
// them one behaviour:
//
// - The page behind is locked while the sheet is up (`position: fixed` on
//   <body> with the scroll position saved and put back on close; the only lock
//   iOS Safari and the home-screen PWA respect). Ref-counted, so two sheets
//   can't unlock each other.
// - Drag down on the handle or header (`data-sheet-handle`, touch-action none,
//   pointer events) and the sheet follows the finger; past 25% of its height or
//   a fast flick down closes it, anything less springs back.
// - Drag down on the content does the same, but only while the sheet's own
//   scroller is at the top; otherwise it scrolls as normal. This part uses
//   touch events, since iOS cancels pointer events once it starts a scroll.
//   A touch on a sheet that has nothing to scroll is never passed to the page.
// - Escape closes it. The handle is a real button ("Close"): tapping it closes.
// - Motion is a transform; prefers-reduced-motion closes and springs back
//   without animating.
//
// Usage: put `sheetRef` on the moving panel (the element that scrolls, if
// any), `backdropRef` on the dim layer (optional, it fades with the drag),
// spread `handleProps` on the handle/header zone, and call `dismiss()` instead
// of `onClose()` from a backdrop tap so it slides away.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef } from 'react';

const CLOSE_FRACTION = 0.25;   // of the sheet's height
const FLICK_VELOCITY = 0.5;    // px per ms, downward
const TAP_SLOP = 6;            // px of movement before a press counts as a drag
const DURATION = 240;          // ms, close and spring-back

let locks = 0;
let savedY = 0;
let savedStyle = '';

/** Also used by the full-screen map on /japan/places. */
export function lockPage() {
  if (locks++ > 0) return;
  const b = document.body;
  savedY = window.scrollY;
  savedStyle = b.getAttribute('style') ?? '';
  b.style.position = 'fixed';
  b.style.top = `-${savedY}px`;
  b.style.left = '0';
  b.style.right = '0';
  b.style.width = '100%';
  b.style.overflow = 'hidden';
}

export function unlockPage() {
  if (--locks > 0) return;
  locks = 0;
  const b = document.body;
  if (savedStyle) b.setAttribute('style', savedStyle); else b.removeAttribute('style');
  // html has scroll-behavior: smooth; put the page back where it was at once.
  window.scrollTo({ top: savedY, left: 0, behavior: 'instant' as ScrollBehavior });
}

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function useSheetDismiss({ open = true, onClose }: { open?: boolean; onClose: () => void }) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const closing = useRef(false);
  const moved = useRef(false);   // the current handle press has turned into a drag
  const draggedAt = useRef(0);    // when the last handle drag ended

  // Offset the panel by y px (0 = resting). `animate` eases there.
  const place = useCallback((y: number, animate: boolean) => {
    const el = sheetRef.current;
    if (!el) return;
    const h = el.offsetHeight || 1;
    const ease = animate && !reducedMotion() ? `${DURATION}ms cubic-bezier(0.32, 0.72, 0, 1)` : '';
    el.style.animation = 'none'; // an opening keyframe would override the inline transform
    el.style.transition = ease ? `transform ${ease}` : 'none';
    el.style.transform = y > 0 ? `translate3d(0, ${y}px, 0)` : '';
    const bd = backdropRef.current;
    if (bd) {
      bd.style.animation = 'none';
      bd.style.transition = ease ? `opacity ${ease}` : 'none';
      bd.style.opacity = String(Math.max(0, 1 - y / h));
    }
  }, []);

  const dismiss = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const el = sheetRef.current;
    if (!el || reducedMotion()) { closeRef.current(); return; }
    place(el.offsetHeight, true);
    window.setTimeout(() => closeRef.current(), DURATION);
  }, [place]);

  // Let go after a drag of dy px at v px/ms: close or spring back.
  const release = useCallback((dy: number, v: number) => {
    const h = sheetRef.current?.offsetHeight ?? 1;
    if (dy > h * CLOSE_FRACTION || (v > FLICK_VELOCITY && dy > TAP_SLOP)) dismiss();
    else place(0, true);
  }, [dismiss, place]);

  useEffect(() => {
    if (!open) return;
    closing.current = false;
    lockPage();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') dismiss(); };
    window.addEventListener('keydown', esc);

    // Content drags, by touch. Starts in the handle zone are left to the
    // pointer handlers below.
    const el = sheetRef.current;
    const bd = backdropRef.current;
    let startY = 0, lastY = 0, lastT = 0, v = 0;
    let mode: 'idle' | 'drag' | 'scroll' = 'idle';
    let tracking = false;
    const onStart = (e: TouchEvent) => {
      // Text fields keep their own gestures (caret, selection).
      const t = e.target as Element;
      if (e.touches.length !== 1 || t.closest?.('[data-sheet-handle], input, textarea, select, [contenteditable]')) { tracking = false; return; }
      tracking = true;
      startY = lastY = e.touches[0].clientY;
      lastT = e.timeStamp; v = 0;
      mode = 'idle';
    };
    const onMove = (e: TouchEvent) => {
      if (!tracking || !el) return;
      const y = e.touches[0].clientY;
      const dy = y - startY;
      if (mode === 'idle') {
        if (Math.abs(dy) < 2) return;
        const scrollable = el.scrollHeight > el.clientHeight + 1;
        if (dy > 0 && el.scrollTop <= 0) mode = 'drag';
        else if (scrollable) mode = 'scroll';
        else { e.preventDefault(); return; } // nothing to scroll: never chain to the page
        if (mode === 'drag') startY = y; // follow from here, no jump
      }
      if (mode === 'scroll') return;
      e.preventDefault();
      const dt = e.timeStamp - lastT;
      if (dt > 0) v = 0.8 * ((y - lastY) / dt) + 0.2 * v;
      lastY = y; lastT = e.timeStamp;
      place(Math.max(0, y - startY), false);
    };
    const onEnd = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      // A finger that stopped before lifting isn't a flick.
      if (mode === 'drag') release(lastY - startY, e.timeStamp - lastT > 100 ? 0 : v);
      mode = 'idle';
    };
    // The dim layer never scrolls the page either.
    const block = (e: TouchEvent) => e.preventDefault();
    el?.addEventListener('touchstart', onStart, { passive: true });
    el?.addEventListener('touchmove', onMove, { passive: false });
    el?.addEventListener('touchend', onEnd);
    el?.addEventListener('touchcancel', onEnd);
    bd?.addEventListener('touchmove', block, { passive: false });
    return () => {
      window.removeEventListener('keydown', esc);
      el?.removeEventListener('touchstart', onStart);
      el?.removeEventListener('touchmove', onMove);
      el?.removeEventListener('touchend', onEnd);
      el?.removeEventListener('touchcancel', onEnd);
      bd?.removeEventListener('touchmove', block);
      unlockPage();
    };
  }, [open, dismiss, place, release]);

  // Handle/header drags, by pointer (mouse, pen and touch alike; the zone has
  // touch-action: none, so iOS hands the whole gesture to us).
  const drag = useRef<{ id: number; y0: number; y: number; t: number; v: number } | null>(null);
  const handleProps = {
    'data-sheet-handle': '',
    style: { touchAction: 'none' as const, cursor: 'grab' },
    onPointerDown(e: React.PointerEvent<HTMLElement>) {
      if (e.button !== 0 || closing.current) return;
      moved.current = false;
      drag.current = { id: e.pointerId, y0: e.clientY, y: e.clientY, t: e.timeStamp, v: 0 };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    },
    onPointerMove(e: React.PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const dt = e.timeStamp - d.t;
      if (dt > 0) d.v = 0.8 * ((e.clientY - d.y) / dt) + 0.2 * d.v;
      d.y = e.clientY; d.t = e.timeStamp;
      const dy = e.clientY - d.y0;
      if (Math.abs(dy) > TAP_SLOP) moved.current = true;
      if (moved.current) place(Math.max(0, dy), false);
    },
    onPointerUp(e: React.PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      if (moved.current) { draggedAt.current = e.timeStamp; release(e.clientY - d.y0, e.timeStamp - d.t > 100 ? 0 : d.v); }
    },
    onPointerCancel(e: React.PointerEvent<HTMLElement>) {
      if (drag.current?.id !== e.pointerId) return;
      drag.current = null;
      place(0, true);
    },
  };

  // For the grab button's onClick: a tap (or Enter) closes; the click a
  // browser may send right after a drag ends doesn't (the drag already decided).
  const onHandleClick = useCallback((e: React.MouseEvent) => {
    if (draggedAt.current && e.timeStamp - draggedAt.current < 400) { draggedAt.current = 0; return; }
    dismiss();
  }, [dismiss]);

  return { sheetRef, backdropRef, handleProps, onHandleClick, dismiss };
}

/** The grab bar as a button: same 36×4 bar, with a full-width 24px hit area. */
export const GRAB_BUTTON_STYLE: React.CSSProperties = {
  all: 'unset', boxSizing: 'border-box', display: 'block', width: '100%',
  padding: '10px 0', cursor: 'grab', WebkitTapHighlightColor: 'transparent',
};
