'use client';

// DEV ONLY: the break-ui switch for the Japan pages (layout.tsx renders it only
// when NODE_ENV is 'development'). Sets ?data= and reloads; the pages swap
// their data in getJapanData. Plain chrome, not part of the design under test.

import { useEffect, useState } from 'react';

const SETS = [['demo', 'Demo'], ['worst', 'Worst case'], ['empty', 'Empty'], ['one', 'One'], ['huge', '2,000']] as const;

/** hugeLabel names the big set where it isn't 2,000 places (the trip page: "30 days"). */
export function DevDataToggle({ hugeLabel }: { hugeLabel?: string } = {}) {
  const [cur, setCur] = useState('demo');
  useEffect(() => { setCur(new URLSearchParams(window.location.search).get('data') ?? 'demo'); }, []);
  const pick = (v: string) => {
    const u = new URL(window.location.href);
    if (v === 'demo') u.searchParams.delete('data'); else u.searchParams.set('data', v);
    window.location.assign(u.toString());
  };
  return (
    <div data-dev-toggle style={{
      position: 'fixed', left: '50%', bottom: 12, transform: 'translateX(-50%)', zIndex: 2147483647,
      display: 'flex', gap: 2, padding: 3, borderRadius: 10, background: '#E3E3E6',
      font: '600 12px/1 -apple-system, system-ui, sans-serif', boxShadow: '0 1px 4px rgba(0,0,0,.18)', whiteSpace: 'nowrap',
    }}>
      {SETS.map(([v, label]) => (
        <button key={v} type="button" onClick={() => pick(v)} aria-pressed={cur === v} style={{
          font: 'inherit', border: 0, borderRadius: 7, padding: '6px 9px', cursor: 'pointer',
          background: cur === v ? '#FFFFFF' : 'transparent', color: cur === v ? '#111' : '#555',
          boxShadow: cur === v ? '0 1px 2px rgba(0,0,0,.15)' : 'none',
        }}>{v === 'huge' && hugeLabel ? hugeLabel : label}</button>
      ))}
    </div>
  );
}
