'use client';

// A finished trip's Places tab: every place the trip went, by area, each with
// its Maps link. Set like the trip page's stay headings, in the stay colours.

import type { Day, Stay } from '@/lib/supabase';
import { mapsSearchUrl } from '@/lib/maps';
import { placesByArea } from '@/lib/finished';
import { themeInk } from '@/lib/stayColors';
import { stayTone } from './Stays';

export function FinishedPlaces({ days, stays, dateStart, theme }: {
  days: Day[]; stays: Stay[]; dateStart: string | null; theme: { bg: string; fg: string };
}) {
  const groups = placesByArea(days, stays, dateStart);
  // A hotel already listed in any area (from its check-in stop, under the
  // day's neighborhood) is not added again under its stay's city.
  const listed = new Set(groups.flatMap(g => g.places.map(p => p.name.toLowerCase())));
  return (
    <main>
      {groups.map(g => {
        const here = stays.filter(s => s.place === g.area);
        const ink = here[0] ? stayTone(here[0], null) : themeInk(theme, true);
        // By its name or its Maps query ("Hyatt Regency Hakone" is linked as
        // "Hyatt Regency Hakone Resort and Spa" in the check-in stop).
        const hotels = here.filter(h => h.hotel && !listed.has(h.hotel.toLowerCase()) && !listed.has((h.hotel_query ?? '').toLowerCase()));
        const rows = [
          ...hotels.map(h => ({ name: h.hotel!, url: mapsSearchUrl(h.hotel_query || [h.hotel, h.place].join(' ')) })),
          ...g.places,
        ];
        return (
          <section key={g.area} style={{ margin: '34px 12px 0' }}>
            <div style={{ display: 'flex', alignItems: 'end', justifyContent: 'space-between', gap: 12, padding: '0 4px 9px', borderBottom: `2px solid ${ink}` }}>
              <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 300, fontSize: 28, lineHeight: 1, color: 'var(--ink)', margin: 0 }}>
                {g.area}
              </h2>
              <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.04em', color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>
                {rows.length} place{rows.length === 1 ? '' : 's'}
              </span>
            </div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {rows.map(p => (
                <li key={p.name} style={{ position: 'relative', borderBottom: '0.5px solid var(--border)' }}>
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="tap" style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                    minHeight: 48, padding: '8px 4px 8px 14px', color: 'var(--ink)', textDecoration: 'none',
                  }}>
                    <span aria-hidden style={{ position: 'absolute', left: 4, top: 14, bottom: 14, width: 3, borderRadius: 4, background: ink }} />
                    <span style={{ minWidth: 0, fontSize: 16, fontWeight: 600, lineHeight: 1.35, overflowWrap: 'anywhere', textWrap: 'balance' }}>{p.name}</span>
                    <span style={{ flexShrink: 0, fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '0.06em', color: ink, borderBottom: '1px solid currentColor' }}>
                      Maps ↗
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
