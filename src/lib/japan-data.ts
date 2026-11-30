// The data the public Japan pages render, gathered in one place so a dev-only
// `?data=worst|empty|one|huge` can swap it for a stress-test fixture
// (src/dev/japan-fixtures.ts, the break-ui pass of 2026-11-30).
//
// In production this always returns the real content: the param is read only
// when NODE_ENV is 'development', and that branch (with the fixture import) is
// dead code in a production build, so the pages stay static.

import {
  ANYWHERE, FAVORITE_CITIES, FAVORITE_SECTIONS, FAVORITES_CARD, GUIDE_SECTIONS, ITINERARIES,
  type FavCity, type FavPlace, type GuideSection, type Hue, type ItineraryCard,
} from '@/content/japan';
import { OTHER_MAPS, type OtherMap } from '@/content/maps';
import type { Stay } from '@/lib/supabase';
import type { PlacesData } from '@/lib/japan';
import placesJson from '../../public/japan/places.json';

export const DATA_SETS = ['demo', 'worst', 'empty', 'one', 'huge'] as const;
export type DataSet = (typeof DATA_SETS)[number];

/** A trip card on /japan, as loadCards builds it from the trip rows. */
export interface TripCardData {
  key: string;
  size: 'big' | 'quiet';
  first: boolean;
  name: string;
  line: string;
  meta: string;
  theme: string;
  href: string;
  stays: Stay[];
  desktopCols?: number;
}

export interface JapanData {
  set: DataSet;
  FAVORITE_CITIES: FavCity[];
  ANYWHERE: { id: string; name: string; tile: string; kanji: string; hue: Hue; places: FavPlace[]; late: { title: string; line: string; places: FavPlace[] } };
  FAVORITE_SECTIONS: { id: string; name: string; places: FavPlace[] }[];
  FAVORITES_CARD: typeof FAVORITES_CARD;
  GUIDE_SECTIONS: GuideSection[];
  ITINERARIES: ItineraryCard[];
  OTHER_MAPS: OtherMap[];
  /** The places, for counts rendered on the server. */
  places: PlacesData;
  /** Where the places map fetches the same places in the browser. */
  placesUrl: string;
  /** Fixture trip cards in place of the koji_trips rows; null reads the rows. */
  cards: TripCardData[] | null;
}

const REAL: JapanData = {
  set: 'demo',
  FAVORITE_CITIES, ANYWHERE, FAVORITE_SECTIONS, FAVORITES_CARD, GUIDE_SECTIONS, ITINERARIES, OTHER_MAPS,
  places: placesJson as unknown as PlacesData,
  placesUrl: '/japan/places.json',
  cards: null,
};

type SP = Promise<Record<string, string | string[] | undefined>> | undefined;

export async function getJapanData(searchParams: SP): Promise<JapanData> {
  if (process.env.NODE_ENV === 'development' && searchParams) {
    const raw = (await searchParams).data;
    const set = (Array.isArray(raw) ? raw[0] : raw) as DataSet | undefined;
    if (set && set !== 'demo' && (DATA_SETS as readonly string[]).includes(set)) {
      const { japanFixture } = await import('@/dev/japan-fixtures');
      return japanFixture(set, REAL);
    }
  }
  return REAL;
}

/** Favorites on the page: the cities (Marshall's included) and "Anywhere in Japan". */
export function favoriteCountOf(d: JapanData): number {
  return d.FAVORITE_CITIES.reduce((n, c) => n + c.places.length + c.marshall.length, 0) + anywhereCountOf(d);
}
export function anywhereCountOf(d: JapanData): number {
  return d.ANYWHERE.places.length + d.ANYWHERE.late.places.length;
}

/** Places in a favorites city: its own and Marshall's picks. */
export function cityCountOf(c: FavCity): number {
  return c.places.length + c.marshall.length;
}
/** The cities the pages show: a city with nothing in it is left out, tile and
 *  section both, so a stranger never meets an empty "0 places" city. */
export function shownCitiesOf(d: JapanData): FavCity[] {
  return d.FAVORITE_CITIES.filter(c => cityCountOf(c) > 0);
}

/** The favorites card's picks that still match a place. A pick whose city or
 *  name no longer matches (a rename) is skipped and logged at build time, so a
 *  typo never takes the page or the deploy down. */
export function picksOf(d: JapanData) {
  return d.FAVORITES_CARD.picks.flatMap(p => {
    const sec = d.FAVORITE_SECTIONS.find(c => c.id === p.city);
    const place = sec?.places.find(x => x.name === p.name);
    if (!sec || !place) {
      console.warn(`japan: favorites card pick not found, skipped: ${p.city} / ${p.name}`);
      return [];
    }
    return [{ city: ('where' in p && p.where) || sec.name, place, short: p.short ?? place.why }];
  });
}

