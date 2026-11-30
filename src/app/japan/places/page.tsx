import type { Metadata } from 'next';
import Link from 'next/link';
import { ONE_MAP_URL, PLACES_PAGE, PLACES_SKEW } from '@/content/japan';
import { fill, placeTotal, type PlacesData } from '@/lib/japan';
import placesJson from '../../../../public/japan/places.json';
import { PlacesApp } from '@/components/japan/PlacesApp';
import { MapSwitcher } from '@/components/japan/MapSwitcher';
import { OTHER_MAPS } from '@/content/maps';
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
const COUNT = placeTotal((placesJson as unknown as PlacesData).places.length);

export default function PlacesPage() {
  const P = PLACES_PAGE;
  return (
    <div className="kp everything">
      <div className="evp">
        <header className="ev-h">
          <Link className="back" href="/japan/favorites">{P.back}</Link>
          <MapSwitcher title={P.title} maps={OTHER_MAPS} {...P.switcher} />
          <p>{fill(P.line, { places: COUNT })}</p>
        </header>
        <PlacesApp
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
