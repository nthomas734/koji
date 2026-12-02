import type { Metadata } from 'next';
import { ONE_MAP_URL, PLACES_PAGE, PLACES_SKEW } from '@/content/japan';
import { fill, placeTotal } from '@/lib/japan';
import { getJapanData } from '@/lib/japan-data';
import { PlacesApp } from '@/components/japan/PlacesApp';
import { MapSwitcher } from '@/components/japan/MapSwitcher';
import { MapBackLink } from '@/components/japan/MapBackLink';
import { JAPAN_MAP_180, homeScreen } from '../icon-data';

export const metadata: Metadata = {
  title: 'Nathan’s Japan Map',
  description: 'Places we saved in Japan, on a map.',
  openGraph: { title: 'Nathan’s Japan Map', description: 'Places we saved in Japan, on a map.', type: 'website' },
  robots: { index: false, follow: false },
  ...homeScreen('Japan Map', '/japan-map.webmanifest?v=1', JAPAN_MAP_180),
};

// Only the count is read here; the page fetches /japan/places.json itself,
// so the 90 KB of places stays out of the HTML and the JS bundle.
export default async function PlacesPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const { places, placesUrl, OTHER_MAPS } = await getJapanData(searchParams);
  const COUNT = placeTotal(places.places.length);
  const P = PLACES_PAGE;
  return (
    <div className="kp everything">
      <div className="evp">
        <header className="ev-h">
          <MapBackLink labels={P.back} />
          <MapSwitcher title={P.title} maps={OTHER_MAPS} {...P.switcher} />
          <p>{fill(P.line, { places: COUNT })}</p>
        </header>
        <PlacesApp
          src={placesUrl}
          picks={P.picks}
          copy={{
            ideas: P.ideas, startOver: P.startOver, startFrom: P.startFrom, howFar: P.howFar, whatKind: P.whatKind,
            search: P.search, allMap: P.allMap, toCome: P.toCome, ctx: PLACES_SKEW.places,
            allMapUrl: ONE_MAP_URL,
          }}
        />
      </div>
    </div>
  );
}
