import type { Metadata } from 'next';
import Link from 'next/link';
import { FAVORITE_CITIES, FAVORITES_PAGE, HOW_WE_TRAVEL, LATE_NIGHT, SHARE, type FavPlace } from '@/content/japan';
import { fill, hueVars, mapsSearch, placeTotal, type PlacesData } from '@/lib/japan';
import placesJson from '../../../../public/japan/places.json';
import { ShareButtons } from '@/components/japan/JapanBits';

export const metadata: Metadata = {
  title: 'Our favorites · Japan',
  description: FAVORITES_PAGE.line,
  openGraph: { title: 'Our favorites in Japan', description: FAVORITES_PAGE.line, type: 'website' },
  robots: { index: false, follow: false },
};

const PLACES = placesJson as unknown as PlacesData;

function SeeArt() {
  const pins: [string, string, string, string][] = [
    ['10%', '28%', '#7A4A2A', '☕'], ['30%', '56%', '#C0391F', '🍜'], ['52%', '24%', '#9A5B00', '⛩️'],
    ['72%', '52%', '#23784A', '🌳'], ['88%', '20%', '#0F6F6A', '🏛️'],
  ];
  return (
    <span className="art" aria-hidden="true">
      {pins.map(([l, t, c, e]) => <i key={e} style={{ left: l, top: t, '--c': c } as React.CSSProperties}>{e}</i>)}
    </span>
  );
}

function PlaceRow({ p }: { p: FavPlace }) {
  return (
    <li className="pl">
      <span className="bd" style={{ '--c': PLACES.groups[p.g][2] } as React.CSSProperties} aria-hidden="true">{p.e}</span>
      <span className="nm">
        <a href={mapsSearch(p.query)} target="_blank" rel="noopener noreferrer">{p.name}</a>
        <span className="kn">{p.kind}</span>
      </span>
      <span className="why">{p.why}</span>
      {p.prac && <span className="prac">{p.prac}</span>}
    </li>
  );
}

export default function FavoritesPage() {
  const placeN = placeTotal(PLACES.places.length);
  return (
    <div className="kp fav">
      <div className="kin">
        <Link className="back" href="/japan">{FAVORITES_PAGE.back}</Link>
        <section className="cover small">
          <div className="nat" lang="ja">日本</div>
          <h1>{FAVORITES_PAGE.title}</h1>
          <p>{FAVORITES_PAGE.line}</p>
        </section>
        <p className="ctx">{HOW_WE_TRAVEL.favorites} <Link href="/japan#trips">{HOW_WE_TRAVEL.link}</Link></p>
        <nav className="stays tight ctiles" style={{ '--cols': 3, '--dcols': 9, '--t': 'var(--ink-3)' } as React.CSSProperties} aria-label="Cities">
          {FAVORITE_CITIES.map(c => {
            const n = c.places.length + c.marshall.length;
            return (
              <a key={c.id} className="st" href={`#${c.id}`} style={{ '--sc': hueVars(c.hue)['--c'] } as React.CSSProperties}>
                <b>{c.name}</b><small>{n} place{n === 1 ? '' : 's'}</small>
              </a>
            );
          })}
          <a className="st" href={`#${LATE_NIGHT.id}`} style={{ '--sc': hueVars('slate')['--c'] } as React.CSSProperties}>
            <b>{LATE_NIGHT.tile}</b><small>{LATE_NIGHT.places.length} places</small>
          </a>
          <Link className="st more" href="/japan/places">
            <b>{fill(FAVORITES_PAGE.allTile.b, { places: placeN })}</b><small>{FAVORITES_PAGE.allTile.small}</small>
          </Link>
        </nav>

        {FAVORITE_CITIES.map(c => {
          const n = c.places.length + c.marshall.length;
          return (
            <section key={c.id} className="city" id={c.id} style={hueVars(c.hue) as React.CSSProperties}>
              <header className="ch">
                <div className="chs">
                  <span className="kj" aria-hidden="true">{c.kanji}</span>
                  <h2>{c.name}</h2>
                  <span className="ct">{n} place{n === 1 ? '' : 's'}</span>
                </div>
              </header>
              <div className="cb">
                <ul className="places">
                  {c.places.map(p => <PlaceRow key={p.name} p={p} />)}
                </ul>
                {c.marshall.length > 0 && (
                  <div className="marsh">
                    <h3>{FAVORITES_PAGE.marshall}</h3>
                    <ul className="mlist">
                      {c.marshall.map(m => (
                        <li key={m.name}>
                          <a href={mapsSearch(m.query)} target="_blank" rel="noopener noreferrer">{m.name}</a>
                          {m.note && <> <span>{m.note}</span></>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {c.days.length > 0 && (
                  <div className="marsh days">
                    <h3>{FAVORITES_PAGE.days}</h3>
                    <ul className="dlist">
                      {c.days.map(d => (
                        <li key={d.name}>
                          <span className="dn">
                            <a href={mapsSearch(d.query)} target="_blank" rel="noopener noreferrer">{d.name}</a>
                            <span className="dt">{d.time}</span>
                          </span>
                          {d.to
                            ? <a className="dl to" href={`#${d.to}`}>{d.line}&nbsp;›</a>
                            : <span className="dl">{d.line}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          );
        })}

        <section className="late" id={LATE_NIGHT.id}>
          <h2>{LATE_NIGHT.title}</h2>
          <p>{LATE_NIGHT.line}</p>
          <ul className="places">
            {LATE_NIGHT.places.map(p => <PlaceRow key={p.name} p={p} />)}
          </ul>
        </section>

        <Link className="allp seecard" href="/japan/places">
          <SeeArt />
          <span className="in">
            <b>{FAVORITES_PAGE.see.title}</b>
            <span className="d">{fill(FAVORITES_PAGE.see.line, { places: placeN })}</span>
            <span className="act">{FAVORITES_PAGE.see.act}</span>
          </span>
        </Link>
        <footer className="foot">
          <Link className="back" href="/japan">{FAVORITES_PAGE.backFoot}</Link>
          <ShareButtons title="Our favorites in Japan" copy={SHARE.copy} copied={SHARE.copied} send={SHARE.send} />
        </footer>
      </div>
    </div>
  );
}
