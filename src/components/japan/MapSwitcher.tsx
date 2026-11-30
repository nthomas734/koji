'use client';

// The /japan/places title as a map switcher (option A of
// ~/Documents/Code/mockups/japan-map-other-maps/index.html): the title and a
// round chevron are one button; it opens a small card listing this map
// (checked) and the others from src/content/maps.ts. External maps open in a
// new tab with a ↗; internal paths ("/…") open here. Closes on Escape, a tap
// outside, or choosing a row.

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import type { OtherMap } from '@/content/maps';

export function MapSwitcher({ title, here, current, maps, hint }: {
  title: string;
  here: string;
  current: string;
  maps: OtherMap[];
  hint: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);

  // Keep the card inside the screen: it opens under the title, slides left as
  // far as it must to clear the right edge (never past 10px from the left),
  // and is never taller than the room below it, scrolling inside instead. At
  // 320px or at 200% zoom the title already sits past the middle.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const c = card.current, w = wrap.current;
      if (!c || !w) return;
      c.style.left = '0px';
      c.style.maxHeight = '';
      const vw = document.documentElement.clientWidth, vh = window.innerHeight;
      const r = c.getBoundingClientRect(), wr = w.getBoundingClientRect();
      const right = Math.max(10, vw - r.width - 10);
      const left = Math.min(wr.left, right);
      c.style.left = `${Math.round(Math.max(10, left) - wr.left)}px`;
      c.style.maxHeight = `${Math.max(120, Math.floor(vh - r.top - 10))}px`;
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  // Arrow keys move between rows; Tab leaves and closes.
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') { setOpen(false); return; }
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    const to = e.key === 'ArrowDown' ? (i + 1) % items.length
      : e.key === 'ArrowUp' ? (i - 1 + items.length) % items.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? items.length - 1
      : -1;
    if (to < 0) return;
    e.preventDefault();
    items[to]?.focus();
  };

  const close = () => setOpen(false);

  return (
    <div className="msw" ref={wrap}>
      <h1><button
        ref={btn}
        type="button"
        className="msw-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? 'msw-menu' : undefined}
        onClick={() => setOpen(o => !o)}
      >
        {title}
        <span className="msw-chev" aria-hidden="true">
          <svg viewBox="0 0 12 12" width="10" height="10"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      </button></h1>
      {open && (
        <div className="msw-card" ref={card}>
          <div id="msw-menu" role="menu" aria-label="Maps" ref={menu} onKeyDown={onKey}>
            <div role="menuitem" tabIndex={-1} aria-current="page" className="msw-row on" onClick={close}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); close(); btn.current?.focus(); } }}>
              <span className="nm">{here}</span>{' '}<span className="ct">{current}</span>
            </div>
            {maps.length > 0 && <div role="separator" className="msw-sep" />}
            {maps.map(m => {
              const inside = m.href.startsWith('/');
              const body = <><span className="nm">{m.name}</span>{' '}<span className="ct">{m.count.toLocaleString('en-US')}{inside ? null : <i aria-hidden="true">↗</i>}</span></>;
              return inside
                ? <Link key={m.name} role="menuitem" tabIndex={-1} className="msw-row" href={m.href} onClick={close}>{body}</Link>
                : <a key={m.name} role="menuitem" tabIndex={-1} className="msw-row" href={m.href} target="_blank" rel="noopener" onClick={close}>{body}</a>;
            })}
          </div>
          {maps.some(m => !m.href.startsWith('/')) && <span className="msw-hint">{hint}</span>}
        </div>
      )}
    </div>
  );
}
