import type { Metadata } from 'next';
import Link from 'next/link';
import { getStays, getTrips, type Stay, type Trip } from '@/lib/supabase';
import { findPart, slicePart, wholeTripStays } from '@/lib/parts';
import { showFinished } from '@/lib/finished';
import { STAY_PALETTE } from '@/lib/stayColors';
import {
  BEFORE, COVER, GROUP_EMOJI, GROUP_SHORT, JAPANESE, NOTE,
  ONE_MAP_URL, PHRASEBOOK_URL, SAVED_CARD, SECTIONS, SHARE, TRIPS_COPY, YOUTUBE, type Rich,
} from '@/content/japan';
import { anywhereCountOf, cityCountOf, favoriteCountOf, getJapanData, picksOf, shownCitiesOf, type JapanData, type TripCardData } from '@/lib/japan-data';
import { count, fill, hasLongWord, num, numberWord, placeTotal, tie, tieLast, type PlacesData } from '@/lib/japan';
import { NoteToggle, SectionStrip, ShareButtons, ToTop } from '@/components/japan/JapanBits';
import { JAPAN_GLYPHS, JAPAN_TRIPS_180, LEARN_ICON_180, homeScreen } from './icon-data';
import { CITY_PHOTOS, photoProps } from '@/content/japan-photos';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Japan',
  description: COVER.description,
  openGraph: { title: 'Japan', description: COVER.description, type: 'website' },
  robots: { index: false, follow: false },
  ...homeScreen('Japan Trips', '/japan-trips.webmanifest?v=1', JAPAN_TRIPS_180),
};

const SECTION_COLOR: Record<string, string> = {
  trips: 'var(--s-trips)', places: 'var(--s-places)', jp: 'var(--s-jp)', before: 'var(--s-before)',
};

function R({ r }: { r: Rich }) {
  return <>{r.b && <b>{r.b}</b>}{r.b ? ' ' : ''}{tieLast(r.t)}</>;
}

type Card = TripCardData;

function today(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
}

async function loadCards({ ITINERARIES, cards: fixture }: JapanData): Promise<Card[]> {
  if (fixture) return fixture;
  let trips: Trip[] = [];
  try { trips = await getTrips(); } catch { return []; }
  const staysById = new Map<number, Stay[]>();
  const want = [...new Set(ITINERARIES.map(i => i.slug))];
  await Promise.all(want.map(async slug => {
    const t = trips.find(x => x.slug === slug);
    if (t) staysById.set(t.id, await getStays(t.id));
  }));
  const cards: Card[] = [];
  ITINERARIES.forEach((it, i) => {
    const t0 = trips.find(x => x.slug === it.slug);
    if (!t0) return;
    let trip = t0;
    let stays = wholeTripStays(t0, staysById.get(t0.id) ?? []);
    // A past trip with its planner version open (finished_view and plan_title,
    // lib/finished) links that: the itinerary as it ran, for someone planning
    // their own. Every other trip links its page, as before.
    const plan = showFinished(t0) && !!t0.plan_title ? '/plan' : '';
    let href = `/trips/${it.slug}${plan}`;
    if (it.part) {
      const part = findPart(t0, it.part);
      if (!part) return;
      ({ trip, stays } = slicePart({ trip: t0, days: [], stays: staysById.get(t0.id) ?? [], logistics: [] }, part));
      href = `/trips/${it.slug}${plan}/${it.part}`;
    }
    const nights = stays.reduce((n, s) => n + s.nights, 0);
    const season = trip.eyebrow.split(/\s+[-–—·]\s+/)[0];
    const end = t0.date_end ?? t0.date_start;
    const upcoming = !!end && end >= today();
    const meta = [upcoming ? TRIPS_COPY.upcoming : null, nights ? `${nights} night${nights === 1 ? '' : 's'}` : null, season]
      .filter(Boolean).join(' · ');
    cards.push({
      key: `${it.slug}${it.part ? '/' + it.part : ''}`,
      size: it.size, first: i === 0, name: it.name, line: it.line, meta,
      theme: trip.header_theme, href, stays, desktopCols: it.desktopCols,
    });
  });
  return cards;
}

function StayTiles({ stays, desktopCols, href, label }: { stays: Stay[]; desktopCols?: number; href: string; label: string }) {
  // Three across on phones. Past six, a seventh would sit alone on a third
  // row, so the first five show with a "+N more" tile; desktop (desktopCols)
  // shows them all.
  const over = stays.length > 6;
  const style = { '--cols': 3, ...(desktopCols ? { '--dcols': desktopCols } : {}) } as React.CSSProperties;
  return (
    <div className="stays" style={style} aria-label={label}>
      {stays.map((s, i) => (
        <span key={s.id ?? i} className={hasLongWord(s.place, 9) ? 'st long' : 'st'} data-over={over && i >= 5 ? '1' : undefined}
          style={{ '--sc': (STAY_PALETTE[s.color] ?? STAY_PALETTE.blue).ink } as React.CSSProperties}>
          <b>{s.place}</b><small>{count(s.nights, 'night')}</small>
        </span>
      ))}
      {over && <Link className="st more" href={href}><b>+{stays.length - 5} more</b><small>full trip</small></Link>}
    </div>
  );
}

// Themes with a light band: text on the band is the theme's dark fg, never white.
const LIGHT_THEMES = new Set(['marigold', 'linen', 'stone', 'pewter']);

function TripCard({ c }: { c: Card }) {
  const cls = ['trip', c.size, c.first ? 'first' : '', LIGHT_THEMES.has(c.theme) ? 'light' : ''].filter(Boolean).join(' ');
  return (
    <article className={cls} style={{ '--t': `var(--trip-${c.theme})`, '--tf': `var(--trip-${c.theme}-fg)` } as React.CSSProperties}>
      <div className="band"><b>{c.name}</b>{c.meta && <span className="mono">{c.meta}</span>}</div>
      <div className="body">
        {c.line && <p className="why">{tieLast(c.line)}</p>}
        {c.stays.length > 0 && <StayTiles stays={c.stays} desktopCols={c.desktopCols} href={c.href} label={TRIPS_COPY.stayLabel} />}
        <div className="tl"><Link className="cta" href={c.href}>{TRIPS_COPY.cta}</Link></div>
      </div>
    </article>
  );
}

export default async function JapanPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const D = await getJapanData(searchParams);
  const { FAVORITES_CARD, ANYWHERE } = D;
  const FAVORITE_CITIES = shownCitiesOf(D);
  const PLACES: PlacesData = D.places;
  const anywhereCount = () => anywhereCountOf(D);
  const cards = await loadCards(D);
  const big = cards.filter(c => c.size === 'big');
  const quiet = cards.filter(c => c.size === 'quiet');
  const favN = favoriteCountOf(D);
  const placeN = placeTotal(PLACES.places.length);
  const vals = { fav: num(favN), places: placeN };
  const cities = `${numberWord(FAVORITE_CITIES.length)} ${FAVORITE_CITIES.length === 1 ? 'city' : 'cities'}`;
  const groupN = PLACES.groups.map((_, gi) => PLACES.places.filter(p => p[4] === gi).length);
  const groupOrder = groupN.map((n, gi) => ({ n, gi })).sort((a, b) => b.n - a.n || a.gi - b.gi);

  const picks = picksOf(D);

  return (
    <div className="kp" id="top">
      <div className="kin">
        <section className="cover">
          <div className="nat" lang="ja">{COVER.kanji}</div>
          <h1>{COVER.title}</h1>
          <p>{COVER.line}</p>
          <p className="from">{COVER.from}</p>
        </section>

        <SectionStrip className="line secs" label="Sections"
          items={SECTIONS.map(s => ({ id: s.id, label: s.strip, color: SECTION_COLOR[s.id] }))} />
        <nav className="jump" aria-label="Sections">
          {SECTIONS.map(s => (
            <a key={s.id} href={`#${s.id}`} style={{ '--c': SECTION_COLOR[s.id] } as React.CSSProperties}>
              <b>{s.title}</b><span>{fill(s.line, vals)}</span>
            </a>
          ))}
        </nav>

        <section className="s-trips">
          <h2 className="mark" id="trips" style={{ '--sc': 'var(--s-trips)' } as React.CSSProperties}>{SECTIONS[0].title}</h2>
          <NoteToggle ctx={NOTE.ctx} lead={NOTE.lead} open={NOTE.open} close={NOTE.close}>
            <div className="parts">
              {NOTE.parts.map((p, i) => <p key={i}><R r={p} /></p>)}
              <div className="skip">
                <p className="sk-lead"><R r={NOTE.skip.lead} /></p>
                <ul>{NOTE.skip.items.map((it, i) => <li key={i}><R r={it} /></li>)}</ul>
                <p className="sk-end">{NOTE.skip.end}</p>
              </div>
            </div>
          </NoteToggle>
          {big.length > 0 && <div className="trips rec">{big.map(c => <TripCard key={c.key} c={c} />)}</div>}
          {quiet.length > 0 && <>
            <p className="longnote">{TRIPS_COPY.longNote}</p>
            <div className="trips long">{quiet.map(c => <TripCard key={c.key} c={c} />)}</div>
          </>}
          <p className="sub trips-note">{TRIPS_COPY.foot}</p>
        </section>

        <div className="duo">
          <div className="col">
            <section className="s-places">
              <h2 className="mark" id="places" style={{ '--sc': 'var(--s-places)' } as React.CSSProperties}>{SECTIONS[1].title}</h2>
              <div className="favlead">
                <b>{FAVORITES_CARD.title}</b>
                <span className="d">{tieLast(fill(FAVORITES_CARD.line, { cities }))}</span>
                {picks.length > 0 && <span className="fx">
                  {picks.map(p => (
                    <span className="fr" key={p.place.name}>
                      <span className="bd" style={{ '--c': PLACES.groups[p.place.g][2] } as React.CSSProperties} aria-hidden="true">{p.place.e}</span>
                      <span className="ft">
                        <span className="fn"><b>{tie(p.place.name)}</b><em>{p.city}</em></span>
                        <small>{tieLast(p.short)}</small>
                      </span>
                    </span>
                  ))}
                </span>}
                <span className="cphotos">
                  {FAVORITE_CITIES.map(c => {
                    const n = cityCountOf(c);
                    const ph = CITY_PHOTOS[c.id];
                    return (
                      <Link className={hasLongWord(c.name, 9) ? 'ct long' : 'ct'} key={c.id} href={`/japan/favorites#${c.id}`} aria-label={`${c.name}, ${count(n, 'place')}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {ph ? <img {...photoProps(ph)} /> : <span className="blank" aria-hidden="true" />}
                        <b>{c.name}</b><small>{count(n, 'place')}</small>
                      </Link>
                    );
                  })}
                  {anywhereCount() > 0 && <Link className="ct" href={`/japan/favorites#${ANYWHERE.id}`} aria-label={`${ANYWHERE.tile}, ${count(anywhereCount(), 'place')}`}>
                    <span className="blank sun" aria-hidden="true" />
                    <b>{ANYWHERE.tile}</b><small>{count(anywhereCount(), 'place')}</small>
                  </Link>}
                </span>
                <Link className="more" href="/japan/favorites">{fill(FAVORITES_CARD.more, vals)}</Link>
              </div>
              <div className="allp">
                <Link className="art" href="/japan/places?back=guide" aria-hidden="true" tabIndex={-1}>
                  <i style={{ left: '12%', top: '30%', '--c': '#7A4A2A' } as React.CSSProperties}>☕</i>
                  <i style={{ left: '34%', top: '52%', '--c': '#C0391F' } as React.CSSProperties}>🍜</i>
                  <i style={{ left: '55%', top: '24%', '--c': '#9A5B00' } as React.CSSProperties}>⛩️</i>
                  <i style={{ left: '74%', top: '50%', '--c': '#23784A' } as React.CSSProperties}>🌳</i>
                  <i style={{ left: '88%', top: '22%', '--c': '#0F6F6A' } as React.CSSProperties}>🏛️</i>
                </Link>
                <div className="in">
                  <b>{SAVED_CARD.title}</b>
                  <span className="d">{fill(SAVED_CARD.line, vals)}</span>
                  <div className="kb">
                    {groupOrder.map(({ n, gi }) => (
                      <span key={gi} style={{ '--c': PLACES.groups[gi][2] } as React.CSSProperties}>
                        <i aria-hidden="true">{GROUP_EMOJI[gi]}</i><b>{num(n)}</b><small>{GROUP_SHORT[gi]}</small>
                      </span>
                    ))}
                  </div>
                  <div className="acts">
                    <Link className="act" href="/japan/places?back=guide">{SAVED_CARD.explore}</Link>
                    {ONE_MAP_URL
                      ? <a className="act" href={ONE_MAP_URL} target="_blank" rel="noopener noreferrer">{SAVED_CARD.oneMap} ›</a>
                      : <span className="act off">{SAVED_CARD.oneMap} <span className="tbc-tag">{SAVED_CARD.toCome}</span></span>}
                  </div>
                </div>
              </div>
            </section>
            <section className="s-yt">
              <h2>{YOUTUBE.title}</h2>
              <div className="card watch">
                {YOUTUBE.channels.map(ch => (
                  <a key={ch.url} className="go yt" href={ch.url} target="_blank" rel="noopener noreferrer">
                    <i className="ytm" aria-hidden="true" /><span>{ch.name}<small>{tieLast(YOUTUBE.kind)}</small></span>
                  </a>
                ))}
              </div>
            </section>
          </div>
          <div className="col">
            <section className="s-jp">
              <h2 className="mark" id="jp" style={{ '--sc': 'var(--s-jp)' } as React.CSSProperties}>{SECTIONS[2].title}</h2>
              <Link className="jp-guide" href="/japan/study-guide">
                <span className="kana" aria-hidden="true">あ</span>
                <b>{tie(JAPANESE.guide.title)}</b>
                <span>{JAPANESE.guide.line}</span>
                <span className="more">{JAPANESE.guide.more}</span>
              </Link>
              <div className="tiles">
                {PHRASEBOOK_URL
                  ? <a className="tile guide" href={PHRASEBOOK_URL}><b>{tie(JAPANESE.phrasebook.title)}</b><span>{JAPANESE.phrasebook.line}</span><span className="more">{JAPANESE.phrasebook.more}</span></a>
                  : <div className="tile guide tbc"><b>{tie(JAPANESE.phrasebook.title)}</b><span>{JAPANESE.phrasebook.line}</span><span className="tbc-tag">{JAPANESE.phrasebook.soon}</span></div>}
                <a className="tile learn" href={JAPANESE.learn.url} target="_blank" rel="noopener noreferrer">
                  <b>{tie(JAPANESE.learn.title)}</b><span>{JAPANESE.learn.line}</span><span className="more">{JAPANESE.learn.more}</span>
                </a>
              </div>
              <p className="sub alt">{JAPANESE.alt.before}<a href={JAPANESE.alt.url} target="_blank" rel="noopener noreferrer">{JAPANESE.alt.link}</a>{JAPANESE.alt.after}</p>
              <details className="sub hs" open>
                <summary>{JAPANESE.homeScreen.summary}</summary>
                <p>{tieLast(JAPANESE.homeScreen.body)}</p>
                <ol className="hs-steps">
                  {JAPANESE.homeScreen.steps.map(st => (
                    <li key={st.t}>{'b' in st && <><b>{st.b}</b>{' '}</>}{tieLast(st.t)}</li>
                  ))}
                </ol>
                <ul className="hs-apps">
                  {JAPANESE.homeScreen.apps.map(a => a.href && (
                    <li key={a.name}>
                      <a href={a.href} target="_blank" rel="noopener">
                        {a.glyph === 'learn'
                          ? <span className="ic" aria-hidden="true">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={LEARN_ICON_180} alt="" width={56} height={56} /><span className="ar" aria-hidden="true">↗</span></span>
                          : <span className="ic" aria-hidden="true"><span className="gl" dangerouslySetInnerHTML={{ __html: `<svg viewBox="0 0 100 100" focusable="false">${JAPAN_GLYPHS[a.glyph]}</svg>` }} /><span className="ar" aria-hidden="true">↗</span></span>}
                        <span className="nm">{a.name}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            </section>
            <section className="s-before">
              <h2 className="mark" id="before" style={{ '--sc': 'var(--s-before)' } as React.CSSProperties}>{SECTIONS[3].title}</h2>
              <div className="card before">
                <ul className="check" style={{ '--rows': Math.ceil(BEFORE.items.length / 2) } as React.CSSProperties}>
                  {BEFORE.items.map((it, i) => (
                    <li key={it.title} className={i === Math.ceil(BEFORE.items.length / 2) ? 'c2' : undefined}>
                      <b><a href={it.url} target="_blank" rel="noopener noreferrer">{it.title}</a></b>
                      <span>{tieLast(it.line)}</span>
                    </li>
                  ))}
                </ul>
                <h3 className="know-h">{BEFORE.knowTitle}</h3>
                <ul className="check know" style={{ '--rows': Math.ceil(BEFORE.know.length / 2) } as React.CSSProperties}>
                  {BEFORE.know.map((it, i) => (
                    <li key={it.title} className={i === Math.ceil(BEFORE.know.length / 2) ? 'c2' : undefined}>
                      <b>{it.title}</b>
                      <span>{tieLast(it.line)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <a className="further" href={BEFORE.further.url} target="_blank" rel="noopener noreferrer">
                <b>{BEFORE.further.title}</b><span className="d">{BEFORE.further.line}</span>
              </a>
            </section>
          </div>
        </div>
        <ToTop />

        <footer className="foot">
          <span className="sub">{SHARE.main}</span>
          <ShareButtons title="Japan" copy={SHARE.copy} copied={SHARE.copied} send={SHARE.send} />
        </footer>
      </div>
    </div>
  );
}
