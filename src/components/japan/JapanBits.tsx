'use client';

// The few interactive pieces of the Japan pages. Everything else is server
// HTML; nothing here imports the content file (it would ship the whole study
// guide to every page), so the server passes in what each piece shows.

import { useEffect, useRef, useState } from 'react';

/** The sticky section strip: plain #anchor links (they work without JS); this
 *  only marks the section in view and keeps its chip scrolled into sight. */
export function SectionStrip({ items, className, label }: {
  items: { id: string; label: string; color: string }[];
  className: string;
  label: string;
}) {
  const nav = useRef<HTMLElement>(null);
  const [cur, setCur] = useState<string | null>(null);

  useEffect(() => {
    const el = nav.current;
    if (!el) return;
    let raf = 0;
    const check = () => {
      raf = 0;
      if (getComputedStyle(el).display === 'none') return;
      const line = el.getBoundingClientRect().bottom + 24;
      let now: string | null = null;
      for (const it of items) {
        const sec = document.getElementById(it.id);
        if (sec && sec.getBoundingClientRect().top <= line) now = it.id;
      }
      setCur(c => (c === now ? c : now));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(check); };
    check();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); if (raf) cancelAnimationFrame(raf); };
  }, [items]);

  useEffect(() => {
    const el = nav.current;
    if (!el || !cur) return;
    const a = el.querySelector<HTMLElement>(`[data-go="${cur}"]`);
    if (a && el.scrollWidth > el.clientWidth) el.scrollTo({ left: a.offsetLeft - 16, behavior: 'smooth' });
  }, [cur]);

  return (
    <nav ref={nav} className={className} aria-label={label}>
      {items.map(it => (
        <a key={it.id} href={`#${it.id}`} data-go={it.id} className={cur === it.id ? 'cur' : undefined}
          aria-current={cur === it.id ? 'true' : undefined} style={{ '--c': it.color } as React.CSSProperties}>
          {it.label}
        </a>
      ))}
    </nav>
  );
}

/** "How to use our trips": shut on every screen until tapped. `ctx` says
 *  whose trips these are, for someone opening the page cold. */
export function NoteToggle({ open: openLabel, close, children, ctx, lead }: {
  open: string; close: string; ctx?: string; lead: string; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={open ? 'howwe open' : 'howwe'} id="note">
      {ctx && <p className="ctx-who">{ctx}</p>}
      <p className="lead">{lead}</p>
      <button className="hw-toggle" type="button" aria-expanded={open} aria-controls="hw-body" onClick={() => setOpen(o => !o)}>
        {open ? close : openLabel}
      </button>
      <div className="hw-body" id="hw-body">{children}</div>
    </div>
  );
}

/** "↑ Top" on phones once you are well down the page. */
export function ToTop() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const f = () => setOn(window.scrollY > 700);
    f();
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);
  return (
    <div className="totop-w">
      <a className={on ? 'totop on' : 'totop'} href="#top" aria-hidden={!on} tabIndex={on ? 0 : -1}
        onClick={e => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>↑ Top</a>
    </div>
  );
}

/** Copy link and Send, as on the trip pages' share sheet: copy says so, and
 *  Send (the phone's share sheet) only shows where there is one. */
export function ShareButtons({ title, copy, copied, send }: { title: string; copy: string; copied: string; send: string }) {
  const [canSend, setCanSend] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => { setCanSend(typeof navigator !== 'undefined' && !!navigator.share); }, []);

  async function doCopy() {
    const url = window.location.href.split('#')[0];
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch { /* fall through */ }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = url; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      ta.remove();
    }
    if (!ok) return;
    setDone(true);
    setTimeout(() => setDone(false), 1800);
  }
  async function doSend() {
    try { await navigator.share({ title, url: window.location.href.split('#')[0] }); } catch { /* dismissed */ }
  }
  return (
    <span className="btns">
      <button className="btn" type="button" onClick={doCopy} aria-live="polite">{done ? copied : copy}</button>
      {canSend && <button className="btn dark" type="button" onClick={doSend}>{send}</button>}
    </span>
  );
}

/** Speaker buttons: any `.speak[data-say]` on the page speaks its Japanese with
 *  the browser's own voice (ja-JP, rate 0.85), as the learning app does.
 *  Blanks (___) become a pause; " / " between alternatives becomes a pause.
 *  Where the browser has no Japanese voice it does nothing. */
export function Speaker() {
  useEffect(() => {
    let cur: HTMLElement | null = null;
    const onClick = (ev: MouseEvent) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('.speak[data-say]');
      if (!b) return;
      try {
        const txt = (b.dataset.say ?? '').replace(/_+/g, '、').replace(/\s*\/\s*/g, '、').trim();
        if (!txt || !('speechSynthesis' in window)) return;
        speechSynthesis.cancel();
        cur?.classList.remove('on');
        const u = new SpeechSynthesisUtterance(txt);
        u.lang = 'ja-JP'; u.rate = 0.85;
        const v = speechSynthesis.getVoices().find(x => /^ja/i.test(x.lang));
        if (v) u.voice = v;
        cur = b; b.classList.add('on');
        u.onend = u.onerror = () => b.classList.remove('on');
        speechSynthesis.speak(u);
      } catch { b.classList.remove('on'); }
    };
    // Some browsers load their voices late; asking once wakes the list up.
    try { speechSynthesis.getVoices(); } catch { /* no speech */ }
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
  return null;
}
