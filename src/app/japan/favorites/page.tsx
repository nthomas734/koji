import type { Metadata } from 'next';
import Link from 'next/link';
import { FAVORITES_PAGE, PLACES_SKEW, SHARE, type FavPlace } from '@/content/japan';
import { anywhereCountOf, cityCountOf, getJapanData, shownCitiesOf } from '@/lib/japan-data';
import { count, fill, hasLongWord, hueVars, mapsSearch, placeTotal, tie, tieLast, type PlacesData } from '@/lib/japan';
import { ShareButtons } from '@/components/japan/JapanBits';
import { dayTripPhoto, favoritePhoto, photoProps, wholePhotoProps } from '@/content/japan-photos';

export const metadata: Metadata = {
  title: 'Our favorites · Japan',
  description: FAVORITES_PAGE.line,
  openGraph: { title: 'Our favorites in Japan', description: FAVORITES_PAGE.line, type: 'website' },
  robots: { index: false, follow: false },
};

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

// Photos (approved 2026-12-06, ~/Documents/Code/mockups/japan-favorites-strip-2026-12-06.html).
// Desktop: one row of the city's photos above its list, each whole, the list
// plain text. Phones and tablets: each photo in a 4:3 box above its own row.
// The row and the inline photos are both in the page; CSS shows one of them.
// Day trips have no photos here for now.

/** A city's favorites that have a photo, in the order their rows appear:
 *  the places, then Marshall's picks. */
function cityPhotos(names: string[]) {
  const seen = new Set<string>();
  return names.flatMap(name => {
    const ph = favoritePhoto(name);
    if (!ph || seen.has(ph.src)) return [];
    seen.add(ph.src);
    return [{ name, ph }];
  });
}

function PhotoRow({ names }: { names: string[] }) {
  const photos = cityPhotos(names);
  if (photos.length === 0) return null;
  return (
    // A justified row: every photo whole, all one height, filling the card's
    // width. --R (the sum of the aspect ratios) caps that height in CSS, so a
    // city with one or two photos gets a shorter row, not giant frames.
    <div className="frow" style={{ '--R': photos.reduce((t, { ph }) => t + ph.w / ph.h, 0).toFixed(3) } as React.CSSProperties}>
      {photos.map(({ name, ph }) => (
        <figure key={ph.src} style={{ '--r': (ph.w / ph.h).toFixed(4) } as React.CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img {...wholePhotoProps(ph)} />
          <figcaption>{name}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** A city with one or two photographed favorites has no photo row on desktop:
 *  a lone frame in a wide card leaves a hole beside it. Each photo sits at the
 *  top of a column instead, with its own place right under it. So the
 *  photographed places come first in the markup (CSS columns follow markup
 *  order), and each row carries its original index as `order`, which the
 *  one-column phone layout (a flex column) uses to put them back. Returns null
 *  for every other city. */
type Slot = { p: FavPlace; order: number; brk: boolean };
function soloSlots(places: FavPlace[], marshall: { name: string }[]): Slot[] | null {
  const all = places.map((p, order) => ({ p, order, brk: false }));
  const lead = all.filter(s => favoritePhoto(s.p.name));
  if (lead.length < 1 || lead.length > 2 || marshall.some(m => favoritePhoto(m.name))) return null;
  const rest = all.filter(s => !favoritePhoto(s.p.name));
  if (lead.length === 1) return [lead[0], ...rest];
  // Two photos: the second starts the next column, after about half the text.
  const h = (s: Slot) => 50 + Math.ceil((s.p.why.length + (s.p.prac?.length ?? 0)) / 48) * 20;
  const half = (lead.reduce((t, s) => t + h(s), 0) + rest.reduce((t, s) => t + h(s), 0)) / 2;
  let col = h(lead[0]);
  let k = 0;
  while (k < rest.length && col + h(rest[k]) / 2 <= half) col += h(rest[k++]);
  return [lead[0], ...rest.slice(0, k), { ...lead[1], brk: true }, ...rest.slice(k)];
}

function PlaceRow({ p, PLACES, slot }: { p: FavPlace; PLACES: PlacesData; slot?: Slot }) {
  const ph = favoritePhoto(p.name);
  const cls = ['pl', ph && 'ph', slot?.order === 0 && 'first', slot?.brk && 'brk'].filter(Boolean).join(' ');
  return (
    <li className={cls} style={slot ? { order: slot.order } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {ph && <img className="pin" {...photoProps(ph)} />}
      <span className="bd" style={{ '--c': PLACES.groups[p.g][2] } as React.CSSProperties} aria-hidden="true">{p.e}</span>
      <span className="nm">
        <a href={mapsSearch(p.query)} target="_blank" rel="noopener noreferrer">{tie(p.name, 24)}</a>
        <span className="kn">{tie(p.kind)}</span>
      </span>
      <span className="why">{tieLast(p.why)}</span>
      {p.prac && <span className="prac">{tieLast(p.prac)}</span>}
    </li>
  );
}

/** "Nathan’s Japan Map": the card under the intro, above the strip. */
function SeeCard({ placeN }: { placeN: string | number }) {
  return (
    <Link className="allp seecard" href="/japan/places?back=fav">
      <SeeArt />
      <span className="in">
        <b>{FAVORITES_PAGE.see.title}</b>
        <span className="d">{tieLast(fill(FAVORITES_PAGE.see.line, { places: placeN }))}</span>
        <span className="act">{FAVORITES_PAGE.see.act}</span>
      </span>
    </Link>
  );
}

/** Where each section sits, so "See Kyoto {dir}" reads above or below. */
function dirTo(SECTION_INDEX: Map<string, number>, from: string, to: string): string {
  return (SECTION_INDEX.get(to) ?? 0) < (SECTION_INDEX.get(from) ?? 0) ? FAVORITES_PAGE.above : FAVORITES_PAGE.below;
}

export default async function FavoritesPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const D = await getJapanData(searchParams);
  const { FAVORITE_SECTIONS, ANYWHERE } = D;
  const FAVORITE_CITIES = shownCitiesOf(D);
  const PLACES: PlacesData = D.places;
  const SECTION_INDEX = new Map(FAVORITE_SECTIONS.map((s, i) => [s.id, i]));
  const placeN = placeTotal(PLACES.places.length);
  const anyN = anywhereCountOf(D);
  return (
    <div className="kp fav">
      <div className="kin">
        <Link className="back" href="/japan">{FAVORITES_PAGE.back}</Link>
        <section className="cover small">
          <div className="nat" lang="ja">日本</div>
          <h1>{FAVORITES_PAGE.title}</h1>
          <p>{tieLast(FAVORITES_PAGE.line)}</p>
        </section>
        <p className="ctx">{PLACES_SKEW.favorites}</p>
        <SeeCard placeN={placeN} />
        <nav className="stays tight ctiles" style={{ '--cols': 3, '--dcols': FAVORITE_CITIES.length + (anyN ? 1 : 0), '--t': 'var(--ink-3)' } as React.CSSProperties} aria-label="Cities">
          {FAVORITE_CITIES.map(c => {
            const n = cityCountOf(c);
            return (
              <a key={c.id} className={hasLongWord(c.name, 9) ? 'st long' : 'st'} href={`#${c.id}`} style={{ '--sc': hueVars(c.hue)['--c'] } as React.CSSProperties}>
                <b>{c.name}</b><small>{count(n, 'place')}</small>
              </a>
            );
          })}
          {anyN > 0 && <a className="st" href={`#${ANYWHERE.id}`} style={{ '--sc': hueVars(ANYWHERE.hue)['--c'] } as React.CSSProperties}>
            <b>{ANYWHERE.tile}</b><small>{count(anyN, 'place')}</small>
          </a>}
        </nav>

        {FAVORITE_CITIES.map(c => {
          const n = cityCountOf(c);
          const solo = soloSlots(c.places, c.marshall);
          // A row of day trips is all photos or none.
          const dayPh = c.days.length > 0 && c.days.every(d => dayTripPhoto(d.name));
          return (
            <section key={c.id} className="city" id={c.id} style={hueVars(c.hue) as React.CSSProperties}>
              <header className="ch">
                <div className="chs">
                  <span className="kj" aria-hidden="true">{c.kanji}</span>
                  <h2 className={hasLongWord(c.name) ? 'long' : undefined}>{c.name}</h2>
                  <span className="ct">{count(n, 'place')}</span>
                </div>
              </header>
              <div className="cb">
                {solo
                  ? <ul className="places solo">
                      {solo.map(s => <PlaceRow key={s.p.name} p={s.p} PLACES={PLACES} slot={s} />)}
                    </ul>
                  : <>
                      <PhotoRow names={[...c.places.map(p => p.name), ...c.marshall.map(m => m.name)]} />
                      <ul className="places">
                        {c.places.map(p => <PlaceRow key={p.name} p={p} PLACES={PLACES} />)}
                      </ul>
                    </>}
                {c.marshall.length > 0 && (
                  <div className="marsh">
                    <h3>{FAVORITES_PAGE.marshall}</h3>
                    <ul className="mlist">
                      {c.marshall.map(m => {
                        const ph = favoritePhoto(m.name);
                        return (
                          <li key={m.name} className={ph ? 'ph' : undefined}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {ph && <img className="pin" {...photoProps(ph)} />}
                            <a href={mapsSearch(m.query)} target="_blank" rel="noopener noreferrer">{m.name}</a>
                            {m.note && <> <span>{tieLast(m.note)}</span></>}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                {c.days.length > 0 && (
                  <div className="marsh days">
                    <h3>{tie(FAVORITES_PAGE.days)}</h3>
                    <ul className="dlist" style={{ '--n': Math.min(c.days.length, 3) } as React.CSSProperties}>
                      {c.days.map(d => (
                        <li key={d.name} className={dayPh ? 'ph' : undefined}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {dayPh && <img className="dth" {...photoProps(dayTripPhoto(d.name)!)} />}
                          <span className="dn">
                            <a href={mapsSearch(d.query)} target="_blank" rel="noopener noreferrer">{d.name}</a>
                            <span className="dt">{d.time}</span>
                          </span>
                          {d.to
                            ? <a className="dl to" href={`#${d.to}`}>{fill(d.line, { dir: dirTo(SECTION_INDEX, c.id, d.to) })}&nbsp;›</a>
                            : <span className="dl">{tieLast(d.line)}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          );
        })}

        {anyN > 0 && <section className="city anywhere" id={ANYWHERE.id} style={hueVars(ANYWHERE.hue) as React.CSSProperties}>
          <header className="ch">
            <div className="chs">
              <span className="kj" aria-hidden="true">{ANYWHERE.kanji}</span>
              <h2 className={hasLongWord(ANYWHERE.name) ? 'long' : undefined}>{ANYWHERE.name}</h2>
              <span className="ct">{count(anyN, 'place')}</span>
            </div>
          </header>
          <div className="cb">
            <ul className="places">
              {ANYWHERE.places.map(p => <PlaceRow key={p.name} p={p} PLACES={PLACES} />)}
            </ul>
            {ANYWHERE.late.places.length > 0 && <div className="marsh days late">
              <h3>{ANYWHERE.late.title}</h3>
              <p className="ll">{ANYWHERE.late.line}</p>
              <ul className="places">
                {ANYWHERE.late.places.map(p => <PlaceRow key={p.name} p={p} PLACES={PLACES} />)}
              </ul>
            </div>}
          </div>
        </section>}

        <footer className="foot">
          <Link className="back" href="/japan">{FAVORITES_PAGE.backFoot}</Link>
          <ShareButtons title="Our favorites in Japan" copy={SHARE.copy} copied={SHARE.copied} send={SHARE.send} />
        </footer>
      </div>
    </div>
  );
}
