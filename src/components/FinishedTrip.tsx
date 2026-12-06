'use client';

// ─────────────────────────────────────────────────────────────────────────────
// A finished trip, two ways (mockups/koji-two-versions-2026-12-05.html):
//
//  family  /trips/<slug> once the trip is over and `finished_view` is on.
//          What we did, day by day: soft times, the stops' own wording, the
//          stay photos already on the trip, the album one tap away. No
//          flights, no options nobody took, no open dinner shortlists, no
//          logistics, weather, bookings or stamps.
//  plan    /trips/<slug>/plan. The itinerary as it ran, for someone planning a
//          similar trip: named by `plan_title`, days as "day 3 of 12" and a
//          weekday, real times, a Maps link per stop, options kept and marked,
//          stays and the legs between them. No flights (numbers). Verdict
//          stamps for the owner only.
//
// The owner keeps the planning tool: on the family link, #plan, #verdicts and
// #koma (or "Planning tools" at the foot) open the usual TripView for a phone
// holding the admin cookie. Everyone else always gets the family version.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useState } from 'react';
import type { Day, Logistics, ReservedFlag, Stay, Stop, Trip } from '@/lib/supabase';
import { renderMd } from '@/lib/markdown';
import { KojiMark } from '@/components/KojiMark';
import { THEMES, TripView } from '@/components/TripView';
import { stayPhotoFocus } from '@/components/Stays';
import { useVerdicts, type VerdictRow } from '@/lib/verdicts';
import { mapsSearchUrl } from '@/lib/maps';
import {
  dateOfDay, dayHeadline, isSkipped, monthYear, placesByArea, placesIn, plannerStop,
  shortDay, softTime, stayOn, staysLine, tookPlace, weekdayName,
} from '@/lib/finished';

type Mode = 'family' | 'plan';
type Tab = 'days' | 'places' | 'around';

const TOOL_HASH = /^#(plan|verdicts|koma(-\d+)?)$/;

const STAMP: Record<string, { label: string; ink: string; bg: string }> = {
  back: { label: 'go back',   ink: '#3F6B21', bg: '#E3EFD3' },
  once: { label: 'fine once', ink: '#7A5A1E', bg: '#F4E7C9' },
  skip: { label: 'skip',      ink: '#7A3B2E', bg: '#F3DCD5' },
};

export function FinishedTrip({ trip, days, stays, logistics, reserved = {}, mode }: {
  trip: Trip;
  days: Day[];
  stays: Stay[];
  /** Only for the owner's planning tool (TripView) on the family link. */
  logistics?: Logistics[];
  reserved?: Record<number, ReservedFlag>;
  mode: Mode;
}) {
  const verdicts = useVerdicts(trip.id);
  const owner = verdicts.owner;

  // The owner's way back to the planning tool, kept in the hash like TripView's modes.
  const [toolWanted, setToolWanted] = useState(false);
  useEffect(() => {
    if (mode !== 'family') return;
    const read = () => { if (TOOL_HASH.test(window.location.hash)) setToolWanted(true); };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [mode]);

  if (mode === 'family' && toolWanted && owner) {
    return <TripView trip={trip} logistics={logistics ?? []} days={days} stays={stays} reserved={reserved} />;
  }
  return <FinishedBody trip={trip} days={days} stays={stays} mode={mode} owner={owner} byStop={verdicts.byStop} />;
}

function FinishedBody({ trip, days, stays, mode, owner, byStop }: {
  trip: Trip; days: Day[]; stays: Stay[]; mode: Mode; owner: boolean; byStop: Map<number, VerdictRow>;
}) {
  const [tab, setTab] = useState<Tab>('days');
  const family = mode === 'family';
  const planOpen = !!trip.plan_title;
  const theme = family ? { bg: 'var(--ink)', fg: 'var(--bg)' } : (THEMES[trip.header_theme] ?? THEMES.forest);
  const title = family ? trip.title : (trip.plan_title || trip.title);
  const places = useMemo(() => placesByArea(days, stays, trip.date_start), [days, stays, trip.date_start]);
  const tabs: { key: Tab; label: string }[] = family
    ? [{ key: 'days', label: 'Days' }, { key: 'places', label: 'Places' }]
    : [{ key: 'days', label: 'Itinerary' }, { key: 'places', label: 'Places' }, { key: 'around', label: 'Getting around' }];

  const pick = (t: Tab) => { setTab(t); window.scrollTo({ top: 0 }); };

  return (
    <div style={{ maxWidth: 'var(--max-w)', margin: '0 auto', padding: '0 0 calc(env(safe-area-inset-bottom, 0px) + 40px)' }}>
      <header style={{ padding: 'calc(env(safe-area-inset-top, 0px) + 12px) var(--px) 8px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center' }}>
        <a href="/" className="tap" style={{
          display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44,
          fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--brass)',
        }}>
          <KojiMark size={22} />
          <span>← koji</span>
        </a>
      </header>

      <div style={{ margin: '12px 12px 0', background: theme.bg, color: theme.fg, borderRadius: 18, padding: '20px 18px 14px' }}>
        <h1 style={{ fontFamily: 'var(--font-serif)', fontWeight: 300, fontSize: 28, letterSpacing: '-0.01em', lineHeight: 1.15, margin: '0 0 6px', textWrap: 'balance' }}>
          {title}
        </h1>
        <p style={{ fontFamily: 'var(--font-serif)', fontWeight: 300, fontStyle: 'italic', fontSize: 15, lineHeight: 1.4, opacity: 0.8, margin: 0, textWrap: 'balance' }}>
          {family
            ? <>{trip.subtitle}{trip.date_start && <> <span style={{ whiteSpace: 'nowrap' }}>· {monthYear(trip.date_start)}</span></>}</>
            : <>{days.length} days{stays.length > 0 && ': '}{staysLine(stays).map((run, i) => (
                <span key={run}>{i > 0 && ' '}<span style={{ whiteSpace: 'nowrap' }}>{i > 0 && '· '}{run}</span></span>
              ))}</>}
        </p>
        {family && trip.album_url && (
          <a href={trip.album_url} target="_blank" rel="noopener noreferrer" className="tap" style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 14, minHeight: 44, padding: '0 18px',
            borderRadius: 999, background: 'var(--bg)', color: 'var(--ink)',
            fontFamily: 'var(--font-sans)', fontSize: 15, fontWeight: 600,
          }}>
            Photo album <span aria-hidden>↗</span>
          </a>
        )}
        <nav aria-label="Sections" style={{ display: 'flex', gap: 4, marginTop: 16, padding: 4, borderRadius: 999, background: 'rgba(255,255,255,0.08)' }}>
          {tabs.map(t => {
            const on = tab === t.key;
            return (
              <button key={t.key} type="button" onClick={() => pick(t.key)} aria-pressed={on} className="pressable" style={{
                flex: '1 1 auto', minWidth: 0, minHeight: 40, padding: '0 8px', border: 'none', borderRadius: 999, cursor: 'pointer',
                // 13px on a 320px phone, so "Getting around" fits beside the others.
                fontFamily: 'var(--font-sans)', fontSize: 'clamp(13px, 3.8vw, 14px)', fontWeight: on ? 600 : 500, whiteSpace: 'nowrap',
                background: on ? theme.fg : 'transparent', color: on ? theme.bg : theme.fg,
                opacity: on ? 1 : 0.85,
              }}>
                {t.label}
              </button>
            );
          })}
        </nav>
      </div>

      {!family && owner && !planOpen && (
        <p style={{ margin: '14px var(--px) 0', fontSize: 13, color: 'var(--ink-3)', lineHeight: 1.45 }}>
          Only you can see this page until it has a name.
        </p>
      )}

      {tab === 'days' && days.map((day, i) => (
        <DaySection key={day.id} day={day} index={i} count={days.length} trip={trip} stays={stays} family={family}
          stamp={owner && !family ? (s: Stop) => byStop.get(s.id) : undefined} />
      ))}

      {tab === 'places' && <PlacesList groups={places} stays={stays} />}

      {tab === 'around' && !family && <GettingAround days={days} stays={stays} trip={trip} />}

      <footer style={{ margin: '36px var(--px) 0', paddingTop: 22, borderTop: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
        {family && (planOpen || owner) && <FootLink href={`/trips/${trip.slug}/plan`}>The full itinerary</FootLink>}
        {family && owner && (
          <FootLink href="#plan" onClick={() => window.scrollTo({ top: 0 })}>Planning tools</FootLink>
        )}
        {!family && <FootLink href={`/trips/${trip.slug}`}>What we did</FootLink>}
        {!family && owner && <FootLink href={`/trips/${trip.slug}#verdicts`}>Stamp the verdicts</FootLink>}
      </footer>
    </div>
  );
}

function FootLink({ href, onClick, children }: { href: string; onClick?: () => void; children: React.ReactNode }) {
  return (
    <a href={href} onClick={onClick} className="tap" style={{
      display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 16px', borderRadius: 999,
      border: '1px solid var(--border-mid)', color: 'var(--ink-2)', fontSize: 14, fontWeight: 500,
    }}>
      {children}
    </a>
  );
}

function DaySection({ day, index, count, trip, stays, family, stamp }: {
  day: Day; index: number; count: number; trip: Trip; stays: Stay[]; family: boolean;
  stamp?: (s: Stop) => VerdictRow | undefined;
}) {
  const iso = trip.date_start ? dateOfDay(trip.date_start, index) : null;
  const stops = (day.stops ?? []).filter(family ? tookPlace : plannerStop);
  const opens = family && iso ? stays.filter(s => s.check_in === iso) : [];
  const based = !family && iso ? stayOn(stays, iso) : null;
  const headline = dayHeadline(day.label);

  return (
    <section id={`day-${index}`} style={{ margin: '34px 12px 0' }}>
      {opens.map(s => <StayOpener key={s.id} stay={s} again={stays.some(o => o.place === s.place && o.check_in < s.check_in)} />)}
      <div style={{ padding: '0 4px 10px', borderBottom: '1px solid var(--border-mid)' }}>
        <div className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '0.02em', color: 'var(--ink-3)', marginBottom: 4 }}>
          {family ? (iso ? shortDay(iso) : `Day ${index + 1}`) : `day ${index + 1} of ${count}`}
        </div>
        <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, fontSize: 22, lineHeight: 1.2, color: 'var(--ink)', margin: 0, textWrap: 'balance' }}>
          {!family && iso && <span style={{ display: 'block' }}>A {weekdayName(iso)}</span>}
          {headline}
        </h2>
        {based && (
          <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--ink-3)' }}>
            Based at{' '}
            {based.hotel
              ? <a href={mapsSearchUrl(based.hotel_query || [based.hotel, based.place].join(' '))} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ink-2)' }}>{based.hotel}</a>
              : based.place}
          </p>
        )}
      </div>
      <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
        {stops.map(s => family
          ? <FamilyStop key={s.id} stop={s} />
          : <PlanStop key={s.id} stop={s} row={stamp?.(s)} />)}
      </div>
    </section>
  );
}

/** `again`: an earlier stay had the same place (a second London hotel), so the
 *  hotel leads instead of the town repeating. */
function StayOpener({ stay, again }: { stay: Stay; again: boolean }) {
  const lead = again && stay.hotel ? stay.hotel : stay.place;
  const second = again && stay.hotel ? stay.place : stay.hotel;
  return (
    <div style={{ marginBottom: 26 }}>
      {stay.photo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={stay.photo_url} alt="" loading="lazy" className="stay-photo" style={{ objectPosition: stayPhotoFocus(stay.photo_focus) }} />
      )}
      <div style={{ padding: '0 4px' }}>
        <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 300, fontSize: 26, lineHeight: 1.1, margin: 0, color: 'var(--ink)', textWrap: 'balance' }}>
          {lead}
        </h2>
        <p className="num" style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ink-3)' }}>
          {second ? `${second}, ` : ''}<span style={{ whiteSpace: 'nowrap' }}>{stay.nights} night{stay.nights === 1 ? '' : 's'}</span>
        </p>
        {stay.intro_md && (
          <p className="body-content" style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.5, color: 'var(--ink-2)' }}
            dangerouslySetInnerHTML={{ __html: renderMd(stay.intro_md) }} />
        )}
      </div>
    </div>
  );
}

const card: React.CSSProperties = {
  background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '12px 14px 13px',
};
const metaStyle: React.CSSProperties = {
  fontFamily: 'var(--font-mono)', fontSize: 11.5, letterSpacing: '0.02em', color: 'var(--ink-3)', marginBottom: 3,
};
const stopTitle: React.CSSProperties = {
  fontFamily: 'var(--font-serif)', fontWeight: 400, fontSize: 18, lineHeight: 1.25, color: 'var(--ink)', margin: 0, textWrap: 'balance',
};
const bodyStyle: React.CSSProperties = { margin: '5px 0 0', fontSize: 15, lineHeight: 1.5, color: 'var(--ink-2)' };

function FamilyStop({ stop }: { stop: Stop }) {
  const when = softTime(stop.time_label);
  return (
    <article id={`stop-${stop.id}`} style={card}>
      {when && <div style={metaStyle}>{when}</div>}
      <h3 style={stopTitle}>{stop.title}</h3>
      {stop.who && <div style={{ fontSize: 13, color: 'var(--ink-3)', marginTop: 2 }}>{stop.who}</div>}
      {stop.body_md && <p className="body-content" style={bodyStyle} dangerouslySetInnerHTML={{ __html: renderMd(stop.body_md) }} />}
    </article>
  );
}

function PlanStop({ stop, row }: { stop: Stop; row?: VerdictRow }) {
  const option = isSkipped(stop);
  const meta = [stop.time_label, stop.tag, option ? 'option' : null].filter(Boolean).join(' · ');
  const maps = placesIn(stop.body_md)[0]?.url ?? null;
  const verdict = row?.verdict ? STAMP[row.verdict] : null;
  return (
    <article id={`stop-${stop.id}`} style={{
      ...card,
      ...(option ? { background: 'transparent', border: '1.5px dashed var(--border-mid)' } : null),
    }}>
      {meta && <div style={metaStyle}>{meta}</div>}
      <h3 style={stopTitle}>{stop.title}</h3>
      {stop.body_md && <p className="body-content" style={bodyStyle} dangerouslySetInnerHTML={{ __html: renderMd(stop.body_md) }} />}
      {(maps || verdict) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {maps && (
            <a href={maps} target="_blank" rel="noopener noreferrer" className="tap" style={{
              display: 'inline-flex', alignItems: 'center', minHeight: 32, padding: '0 12px', borderRadius: 999,
              border: '1px solid var(--border-mid)', fontSize: 13, color: 'var(--ink-2)',
            }}>Maps</a>
          )}
          {verdict && (
            <span style={{
              display: 'inline-flex', alignItems: 'center', minHeight: 32, padding: '0 12px', borderRadius: 999,
              fontSize: 13, fontWeight: 600, color: verdict.ink, background: verdict.bg,
            }}>{verdict.label}</span>
          )}
        </div>
      )}
    </article>
  );
}

function PlacesList({ groups, stays }: { groups: ReturnType<typeof placesByArea>; stays: Stay[] }) {
  return (
    <div style={{ margin: '26px 16px 0' }}>
      {groups.map(g => {
        const hotels = stays.filter(s => s.place === g.area && s.hotel);
        const names = new Set(g.places.map(p => p.name.toLowerCase()));
        return (
          <section key={g.area} style={{ marginBottom: 28 }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 300, fontSize: 26, lineHeight: 1.1, margin: '0 0 8px', color: 'var(--ink)', paddingBottom: 8, borderBottom: '1px solid var(--border-mid)' }}>
              {g.area}
            </h2>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid' }}>
              {hotels.filter(h => !names.has(h.hotel!.toLowerCase())).map(h => (
                <PlaceRow key={`h${h.id}`} name={h.hotel!} url={mapsSearchUrl(h.hotel_query || [h.hotel, h.place].join(' '))} />
              ))}
              {g.places.map(p => <PlaceRow key={p.name} name={p.name} url={p.url} />)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function PlaceRow({ name, url }: { name: string; url: string }) {
  return (
    <li style={{ borderBottom: '1px solid var(--border)' }}>
      <a href={url} target="_blank" rel="noopener noreferrer" className="tap" style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 46, padding: '8px 4px',
        color: 'var(--ink)', fontSize: 16,
      }}>
        <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{name}</span>
        <span aria-hidden style={{ color: 'var(--ink-4)', fontSize: 13, flexShrink: 0 }}>Maps ↗</span>
      </a>
    </li>
  );
}

function GettingAround({ days, stays, trip }: { days: Day[]; stays: Stay[]; trip: Trip }) {
  const legs = days.flatMap((day, i) => (day.stops ?? [])
    .filter(s => plannerStop(s) && !isSkipped(s) && (/^travel$/i.test(s.tag) || !!s.hop_mode))
    .map(s => ({ stop: s, index: i, iso: trip.date_start ? dateOfDay(trip.date_start, i) : null })));
  const sorted = [...stays].sort((a, b) => a.check_in.localeCompare(b.check_in));
  return (
    <div style={{ margin: '26px 12px 0' }}>
      <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 300, fontSize: 26, lineHeight: 1.1, margin: '0 4px 10px', color: 'var(--ink)' }}>Where we stayed</h2>
      <div style={{ display: 'grid', gap: 10 }}>
        {sorted.map(s => (
          <article key={s.id} style={card}>
            <div style={metaStyle}>{s.place}, {s.nights} night{s.nights === 1 ? '' : 's'}</div>
            <h3 style={stopTitle}>
              {s.hotel
                ? <a href={mapsSearchUrl(s.hotel_query || [s.hotel, s.place].join(' '))} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>{s.hotel}</a>
                : s.place}
            </h3>
            {s.intro_md && <p className="body-content" style={bodyStyle} dangerouslySetInnerHTML={{ __html: renderMd(s.intro_md) }} />}
          </article>
        ))}
      </div>
      {legs.length > 0 && (
        <>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 300, fontSize: 26, lineHeight: 1.1, margin: '30px 4px 10px', color: 'var(--ink)' }}>Between places</h2>
          <div style={{ display: 'grid', gap: 10 }}>
            {legs.map(({ stop, index }) => (
              <article key={stop.id} style={card}>
                <div style={metaStyle}>{[`day ${index + 1}`, stop.time_label].filter(Boolean).join(' · ')}</div>
                <h3 style={stopTitle}>{stop.title}</h3>
                {stop.body_md && <p className="body-content" style={bodyStyle} dangerouslySetInnerHTML={{ __html: renderMd(stop.body_md) }} />}
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
