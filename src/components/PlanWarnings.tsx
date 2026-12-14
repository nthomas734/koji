'use client';

// ── YOUR PRIVATE WARNINGS ───────────────────────────────────────────────────
// Mockup koji-time-aware-2026-12-13.html, frame 4. At the top of Before you go
// (PrepList), only for the owner, only on the whole trip's page: places where
// the plan contradicts itself (lib/planWarnings.ts, worked out by
// /api/plan-warnings behind the owner cookie). With nothing to fix it renders
// nothing at all: no heading, no empty box, no count.
//
// Never cached: a warning that outlives its fix is worse than none, and
// offline there's nothing to fix it with.

import { useEffect, useState } from 'react';
import { CINNABAR } from '@/lib/dress';
import type { PlanWarning } from '@/lib/planWarnings';

/** The mockup's brass: "probably stale", softer than a contradiction. */
const BRASS = '#B8944E';
/** Link green (mockup `.warn a`). */
const LINK = '#3F6B4E';

/** The trip's slug when this is the whole trip's own page (/trips/<slug>):
 *  never a part page (Dez's), the planner version or anything else. */
function wholeTripSlug(): string | null {
  if (typeof window === 'undefined') return null;
  const m = window.location.pathname.match(/^\/trips\/([^/]+)\/?$/);
  return m ? decodeURIComponent(m[1]) : null;
}

export function usePlanWarnings(): PlanWarning[] {
  const [warnings, setWarnings] = useState<PlanWarning[]>([]);
  useEffect(() => {
    const slug = wholeTripSlug();
    if (!slug) return;
    let cancelled = false;
    fetch(`/api/plan-warnings?slug=${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then(json => {
        if (cancelled || !json || !Array.isArray(json.warnings)) return;
        setWarnings((json.warnings as PlanWarning[]).filter(w => w && typeof w.text === 'string' && typeof w.href === 'string'));
      })
      .catch(() => { /* offline: nothing to show */ });
    return () => { cancelled = true; };
  }, []);
  return warnings;
}

/** The warnings, one per row. `onJump` gets an in-page target ("day-3",
 *  "stop-612") so the sheet can close before the page scrolls. */
export function PlanWarnings({ warnings, onJump }: { warnings: PlanWarning[]; onJump: (id: string) => void }) {
  if (!warnings.length) return null;
  return (
    <div style={{ margin: '6px 2px 0' }}>
      {warnings.map((w, i) => {
        const inPage = w.href.startsWith('#');
        return (
          <div key={w.key} style={{
            display: 'grid', gridTemplateColumns: '18px minmax(0, 1fr)', columnGap: 8,
            padding: '9px 0', borderTop: i ? '1px solid var(--border)' : 'none',
            fontSize: 14, lineHeight: 1.4, color: 'var(--ink)',
          }}>
            <span aria-hidden style={{ width: 9, height: 9, borderRadius: '50%', marginTop: 6, background: w.level === 'red' ? CINNABAR : BRASS }} />
            <span style={{ minWidth: 0, overflowWrap: 'break-word' }}>
              {w.text}
              <small style={{ display: 'block', color: 'var(--ink-3)', fontSize: 12.5 }}>{w.why}</small>
              <a href={w.href}
                onClick={inPage ? e => { e.preventDefault(); onJump(w.href.slice(1)); } : undefined}
                style={{ color: LINK, fontWeight: 600, fontSize: 13, textDecoration: 'none', display: 'inline-block', padding: '4px 0 0', minHeight: 24 }}>
                {w.link}
              </a>
            </span>
          </div>
        );
      })}
    </div>
  );
}
