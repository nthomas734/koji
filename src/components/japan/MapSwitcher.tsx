'use client';

// The /japan/places title as a map switcher (option A of
// ~/Documents/Code/mockups/japan-map-other-maps/index.html): the title and a
// round chevron are one button; it opens a small card listing this map
// (checked) and the others from src/content/maps.ts. External maps open in a
// new tab with a ↗; internal paths ("/…") open here. Closes on Escape, a tap
// outside, or choosing a row.

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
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
        <div className="msw-card">
          <div id="msw-menu" role="menu" aria-label="Maps" ref={menu} onKeyDown={onKey}>
            <div role="menuitem" tabIndex={-1} aria-current="page" className="msw-row on" onClick={close}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); close(); btn.current?.focus(); } }}>
              {here}{' '}<span>{current}</span>
            </div>
            <div role="separator" className="msw-sep" />
            {maps.map(m => {
              const inside = m.href.startsWith('/');
              const body = <>{m.name}{' '}<span>{m.count}{inside ? null : <i aria-hidden="true">↗</i>}</span></>;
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
