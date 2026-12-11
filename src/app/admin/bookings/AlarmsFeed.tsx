'use client';

import { useState } from 'react';
import { CINNABAR } from '@/lib/dress';

// The alarms link (/api/alarms, ALARMS.md) for each trip on or ahead with
// out-the-door times, beside the calendar feed card it mirrors. Owner only:
// it's on /admin/bookings, and the link carries the alarms token.
export function AlarmsFeed({ links }: { links: { title: string; url: string }[] }) {
  const [copied, setCopied] = useState<string | null>(null);
  if (!links.length) return null;
  return (
    <section className="bk-feed" style={{ marginTop: 12 }}>
      <div className="bk-feed-ic" style={{ background: CINNABAR, color: '#FFF4EC' }}>◴</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 14 }}>Alarms on your iPhone</div>
        <p style={{ fontSize: 12, color: 'var(--ink-3)', lineHeight: 1.5, marginTop: 3 }}>
          The &ldquo;koji alarms&rdquo; Shortcut reads this link at 9pm and sets the next morning&apos;s alarms in Clock (steps in ALARMS.md). The link has a private key, so don&apos;t share it.
        </p>
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          {links.map(l => (
            <button key={l.url} className="bk-btn" onClick={() => {
              navigator.clipboard?.writeText(l.url).then(() => { setCopied(l.url); setTimeout(() => setCopied(null), 1500); });
            }}>
              {copied === l.url ? 'Copied' : `Copy alarms link · ${l.title}`}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
