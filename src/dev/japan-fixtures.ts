// ─────────────────────────────────────────────────────────────────────────────
// DEV ONLY. Worst-case data for the public Japan pages (break-ui, 2026-11-30).
// Loaded by getJapanData (src/lib/japan-data.ts) and the dev-places route only
// when NODE_ENV is 'development' and the URL has ?data=worst|empty|one|huge.
// Never imported by a production code path.
//
// Every value is something real data could plausibly hold: real Japanese place
// and town names, macrons, a one-letter bar, an emoji in a note, a pasted link,
// a missing optional field, counts of 0, 1 and 1,284. Spread across the first
// rows, so each shows on screen.
// ─────────────────────────────────────────────────────────────────────────────

import type { FavCity, FavPlace, GuideSection } from '@/content/japan';
import type { OtherMap } from '@/content/maps';
import type { PlaceRow, PlacesData } from '@/lib/japan';
import type { Stay } from '@/lib/supabase';
import type { DataSet, JapanData, TripCardData } from '@/lib/japan-data';

const GM = (q: string) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);

// ── places.json ─────────────────────────────────────────────────────────────

/** Same nine groups, same keys and colors; labels as long as a careful rename might make them. */
function worstGroups(real: PlacesData['groups']): PlacesData['groups'] {
  const longer: Record<string, string> = {
    restaurants: 'Restaurants and food stalls',
    coffee: 'Coffee, tea and kissaten',
    sweets: 'Bakeries, sweets and wagashi',
    temples: 'Temples, shrines and pagodas',
    parks: 'Parks, gardens and photo spots',
    shopping: 'Shopping, markets and craft studios',
    areas: 'Neighborhoods, stations and shopping streets',
  };
  return real.map(([k, label, c]) => [k, longer[k] ?? label, c]);
}

// The worst rows. Favorites in Aizuwakamatsu, so on "All of Japan" (favorites
// first, then city A to Z) they are the first rows on screen.
const WORST_ROWS: PlaceRow[] = [
  ['Kanazawa Higashi Chaya District Traditional Gold Leaf Workshop Hakuichi', 37.4945, 139.9298, GM('Hakuichi Higashiyama'), 7, 'Shop', 'Gold leaf ice cream and a workshop where you can gild a chopstick case yourself.', 'Aizuwakamatsu', 1],
  ['Q', 37.4951, 139.9301, GM('Bar Q Aizuwakamatsu'), 3, 'Bar', '', 'Aizuwakamatsu', 1],
  ['Sushi Mizutani', 37.4960, 139.9279, GM('Sushi Mizutani'), 0, 'Sushi', '🍣 Counter only, 8 seats. Book two months out and ask for the kohada 🐟✨', 'Aizuwakamatsu', 1],
  ['Tsuruga Castle Tea House Rinkaku', 37.4878, 139.9298, GM('Rinkaku tea house'), 1, 'Tea and boba', 'Menu: https://www.instagram.com/p/C9xYzAbCdEfGhIjKlMnOpQrStUvWxYz0123456789/?igsh=MWQ1ZGUxMzBkMA==', 'Aizuwakamatsu', 1],
  ['喫茶ランブル', 37.4970, 139.9290, GM('喫茶ランブル'), 1, 'Coffee', 'No English sign. Look for the brown awning.', 'Aizuwakamatsu', 1],
  ['Traditional kaiseki (multi-course seasonal dining) at Takino', 37.4930, 139.9310, GM('Takino Aizu'), 0, 'Kaiseki and seasonal multi-course dining', 'Wappa-meshi steamed in a cedar box.', 'Aizuwakamatsu', 0],
  ['Hachiman-bori Canal (Ōmihachiman Moat Walk)', 35.1370, 136.0930, GM('Hachiman-bori'), 6, 'Photo spot', 'Best at dusk, when the willows light up along the stone walls of the old merchant quarter.', 'Ōmihachiman', 0],
  ['Himure Hachimangū', 35.1385, 136.0890, GM('Himure Hachimangu'), 4, 'Temple or shrine', '', 'Ōmihachiman', 0],
  ['Club Harie La Collina Ōmihachiman', 35.1290, 136.1050, GM('La Collina Omihachiman'), 2, 'Bakery', 'The grass-roofed building. Castella and baumkuchen; the line moves fast.', 'Ōmihachiman', 0],
  ['Shin-Ōsaka Station', 34.7334, 135.5001, GM('Shin-Osaka Station'), 8, 'Station', '', 'Ōmihachiman', 0],
  ['Nakazakichō Retro Alleys and Old Row Houses', 35.1360, 136.0950, GM('Omihachiman old town'), 8, 'Neighborhood', '', 'Ōmihachiman', 0],
  ['Ōmihachiman Station', 35.1280, 136.0960, GM('Omihachiman Station'), 8, 'Station', '', 'Ōmihachiman', 0],
  ['Shinmachi-dōri Merchant Houses', 35.1375, 136.0920, GM('Shinmachi dori Omihachiman'), 8, 'Neighborhood', '', 'Ōmihachiman', 0],
  ['Hachimanyama Ropeway Upper Station', 35.1420, 136.0880, GM('Hachimanyama Ropeway'), 8, 'Station', '', 'Ōmihachiman', 0],
  ['Kyōkaidō Merchant Street', 35.1350, 136.0970, GM('Kyokaido Omihachiman'), 8, 'Neighborhood', '', 'Ōmihachiman', 0],
  ['Ikedamachi Western-style Houses (Vories Row)', 35.1340, 136.0900, GM('Ikedamachi Omihachiman'), 8, 'Neighborhood', '', 'Ōmihachiman', 0],
  ['Blue Bottle Coffee', 37.4940, 139.9320, GM('Blue Bottle Coffee'), 1, 'Coffee', '', 'Aizuwakamatsu', 0],
  ['Blue Bottle Coffee', 37.4942, 139.9325, GM('Blue Bottle Coffee'), 1, 'Coffee', 'The second one, by the station.', 'Aizuwakamatsu', 0],
  ['Ōuchi-juku Thatched Post Town', 37.3330, 139.8610, GM('Ouchi-juku'), 8, 'Neighborhood', 'Negi soba eaten with a leek instead of chopsticks.', 'Elsewhere', 0],
];

const WORST_CITIES: PlacesData['cities'] = [
  ['Aizuwakamatsu', [37.4945, 139.9298]],
  ['Ōmihachiman', [35.1370, 136.0930]],
];

function placesFor(set: DataSet, real: PlacesData): PlacesData {
  if (set === 'empty') return { groups: real.groups, cities: [], places: [] };
  if (set === 'one') {
    const r = real.places.find(p => p[0] === 'Glitch Coffee') ?? real.places[0];
    return { groups: real.groups, cities: [[r[7], [r[1], r[2]]]], places: [r] };
  }
  const base = { groups: worstGroups(real.groups), cities: [...real.cities, ...WORST_CITIES], places: [...WORST_ROWS, ...real.places] };
  if (set === 'worst') return base;
  // huge: 2,000 places, My Maps' per-layer cap. The real ones plus plausible
  // branches of them a few streets away.
  const BRANCH = ['Annex', 'Kōenji', 'Ebisu', 'Nakano', 'Kichijōji', 'Shimokitazawa', 'Kuramae', 'Yanaka', 'Nishi-Ogikubo', 'Sangenjaya', 'Tenjin', 'Nakasu', 'Horie', 'Karahori', 'Demachiyanagi'];
  const out = [...base.places];
  let i = 0;
  while (out.length < 2000) {
    const r = real.places[i % real.places.length];
    const b = BRANCH[Math.floor(i / real.places.length) % BRANCH.length];
    const j = ((i * 7919) % 200) / 10000 - 0.01;
    out.push([`${r[0]} ${b}`, +(r[1] + j).toFixed(5), +(r[2] - j).toFixed(5), r[3], r[4], r[5], r[6], r[7], 0]);
    i++;
  }
  return { ...base, places: out };
}

// ── favorites ───────────────────────────────────────────────────────────────

const P = (name: string, kind: string, e: string, g: number, why: string, prac?: string): FavPlace =>
  ({ name, query: name, kind, e, g, why, ...(prac ? { prac } : {}) });

const WORST_FAV_CITIES: FavCity[] = [
  {
    id: 'omihachiman', name: 'Ōmihachiman', kanji: '近江八幡', hue: 'ochre',
    places: [
      P('Kanazawa Higashi Chaya District Traditional Gold Leaf Workshop Hakuichi', 'Craft workshop and gold leaf soft serve', '🛍️', 7,
        'You gild your own chopstick case in about forty minutes, then eat a soft serve wrapped in a whole sheet of gold leaf. 🍦✨',
        'Book ahead: https://www.hakuichi.co.jp/english/experience/reservation?lang=en&utm_source=friends'),
      P('Q', 'Bar', '🍺', 3, 'Six seats.'),
      P('Hachiman-bori Canal (Ōmihachiman Moat Walk)', 'Photo spot', '📷', 6,
        'The willows along the old moat at dusk, with nobody else there in February.'),
    ],
    marshall: [
      { name: 'Club Harie La Collina Ōmihachiman (the grass-roofed one)', query: 'La Collina', note: 'Baumkuchen. See https://clubharie.jp/shop/lacollina/ for the seasonal ones 🌾' },
      { name: 'Ōmi beef at Kawaramachi Hamashin', query: 'Hamashin' },
    ],
    days: [
      { name: 'Hikone Castle and the Genkyūen Garden by the Lake Biwa Shore', query: 'Hikone Castle', time: 'About 1 hr 40 min from Ōmihachiman by JR Biwako Line', line: 'See Kyoto {dir}', to: 'kyoto' },
      { name: 'Ō', query: 'Omi', time: '5 min', line: 'Walk.' },
    ],
  },
  {
    id: 'tokyo', name: 'Tokyo', kanji: '東京', hue: 'indigo',
    places: [P('Glitch Coffee', 'Coffee', '☕', 1, 'World renowned.')],
    marshall: [], days: [],
  },
  {
    id: 'minamiaizu', name: 'Minamiaizu (Ōuchi-juku)', kanji: '南会津', hue: 'green',
    places: [], marshall: [], days: [],
  },
  {
    id: 'kyoto', name: 'Kyoto', kanji: '京都', hue: 'vermilion',
    places: [P('Kurasu Kyoto Stand', 'Coffee', '☕', 1, 'Pour-over by the station.', 'Closed Wednesdays')],
    marshall: [], days: [],
  },
  { id: 'aizu', name: 'Aizuwakamatsu', kanji: '会津若松', hue: 'teal', places: [P('Tsuruga Castle', 'Castle', '🏯', 4, 'Red roof tiles in the snow.')], marshall: [], days: [] },
  { id: 'shimonoseki', name: 'Shimonoseki', kanji: '下関', hue: 'sky', places: [P('Karato Market', 'Market', '🐟', 7, 'Fugu sushi on the dock, weekend mornings only.')], marshall: [], days: [] },
  { id: 'kotohira', name: 'Kotohira', kanji: '琴平', hue: 'purple', places: [P('Konpira-san', 'Temple or shrine', '⛩️', 4, '1,368 steps to the inner shrine.')], marshall: [], days: [] },
  { id: 'takamatsu', name: 'Takamatsu', kanji: '高松', hue: 'pink', places: [P('Ritsurin Garden', 'Park', '🌳', 6, 'The best garden we saw.')], marshall: [], days: [] },
];

const WORST_ANYWHERE: JapanData['ANYWHERE'] = {
  id: 'anywhere', name: 'Anywhere in Japan', tile: 'Anywhere', kanji: '全国', hue: 'pink',
  places: [P('Sumo', 'Sport', '🏟️', 8, 'Once in a lifetime.')],
  late: { title: 'Late night and early morning', line: 'Open when nothing else is.', places: [] },
};

// ── study guide ─────────────────────────────────────────────────────────────

const WORST_GUIDE: GuideSection[] = [
  {
    id: 'luggage', title: 'Coin lockers, check-in and luggage forwarding', hue: 'vermilion', count: '3 phrases',
    rows: [
      {
        ph: 'Sumimasen, kono chikaku ni koin rokkā wa arimasu ka? Ōkii sūtsukēsu ga futatsu arimasu',
        pr: 'soo-mee-mah-sen, koh-noh chee-kah-koo nee koh-een rohk-kah wah ah-ree-mahs kah',
        en: 'Excuse me, is there a coin locker near here? I have two big suitcases',
        ja: 'すみません、この近くにコインロッカーはありますか？大きいスーツケースが二つあります',
        use: 'At a station information desk. If the lockers are full, ask for a takkyūbin (luggage forwarding) counter instead.',
      },
      { ph: 'Takkyūbin', en: 'Luggage forwarding', ja: '宅急便' },
      { ph: 'Chekku-in wa nan-ji kara desu ka? ___ ji ni tsukimasu', pr: 'check-een wah nahn-jee kah-rah dess kah', en: 'What time is check-in? I arrive at ___', ja: 'チェックインは何時からですか？___時に着きます' },
    ],
    hear: [
      { ph: 'Shōshō omachi kudasai', pr: 'show-show oh-mah-chee koo-dah-sigh', en: 'Please wait a moment', ja: '少々お待ちください', use: 'Very common: you’ll hear it at every counter.' },
    ],
  },
  { id: 'greet', title: 'Greetings', hue: 'indigo', count: '1 phrase', rows: [{ ph: 'Konnichiwa', en: 'Hello', ja: 'こんにちは' }] },
  { id: 'empty', title: 'Konbini and vending machines', hue: 'green', count: '0 phrases', rows: [] },
  {
    id: 'sent', title: 'Sentences', hue: 'teal', count: '1 example',
    rows: [{ ph: 'Watashi wa Tōkyō-eki kara Shin-Ōsaka-eki made Nozomi de ikimasu', en: 'I’m going from Tokyo Station to Shin-Osaka on the Nozomi', ja: '私は東京駅から新大阪駅までのぞみで行きます' }],
  },
  {
    id: 'part', title: 'Particles', hue: 'purple', count: '2 particles',
    particles: [
      { kana: 'から', reading: 'kara', use: 'From a place or time; also “because” when it comes after a reason at the end of a clause', ex: 'Tōkyō-eki kara Shin-Ōsaka-eki made', exJa: '東京駅から新大阪駅まで' },
      { kana: 'へ', reading: 'e', use: 'Toward', ex: 'Kyōto e', exJa: '京都へ' },
    ],
  },
];

// ── trip cards (/japan) ────────────────────────────────────────────────────

let sid = 1;
const S = (place: string, nights: number, color: Stay['color']): Stay =>
  ({ id: sid++, trip_id: 1, place, local_name: null, check_in: '2027-02-12', nights, color, hotel: null, hotel_query: null, booked: false, desk_hours: null, intro_md: null, photo_url: null, sort_order: sid } as Stay);

const WORST_CARDS: TripCardData[] = [
  {
    key: 'k1', size: 'big', first: true, theme: 'marigold', href: '/trips/japan-2027',
    name: 'Three weeks: Kyushu, Shikoku and the Seto Inland Sea islands by local train',
    line: 'Slow trains and ferries between small towns, with Ōmihachiman, Kotohira and Shimonoseki, then back up to Aizuwakamatsu.',
    meta: 'Upcoming · 21 nights · Late winter into early spring',
    stays: [S('Ōmihachiman', 3, 'blue'), S('Kotohira (Konpira-san)', 1, 'green'), S('Aizuwakamatsu', 2, 'violet'), S('Shimonoseki', 4, 'blue'), S('Takamatsu', 2, 'green'), S('Naoshima', 1, 'violet'), S('Fukuoka', 5, 'blue'), S('Tokyo', 3, 'green')],
  },
  {
    key: 'k2', size: 'big', first: false, theme: 'forest', href: '/trips/japan-2025',
    name: 'Tokyo', line: 'One night.', meta: '1 night',
    stays: [S('Tokyo', 1, 'blue')],
  },
  {
    key: 'k3', size: 'quiet', first: false, theme: 'navy', href: '/trips/japan-2026', desktopCols: 4,
    name: 'Five weeks: the full trip, with long stays in Tokyo and Osaka, then Sapporo and Fukuoka',
    line: 'All of it.', meta: '35 nights · Winter',
    stays: ['Tokyo', 'Hakone', 'Kyoto', 'Osaka', 'Nara', 'Hiroshima', 'Onomichi', 'Kurashiki', 'Kanazawa', 'Sapporo', 'Otaru', 'Fukuoka'].map((p, i) => S(p, (i % 4) + 1, (['blue', 'green', 'violet'] as const)[i % 3])),
  },
  { key: 'k4', size: 'quiet', first: false, theme: 'stone', href: '/trips/japan-2027', name: 'A draft with no stays yet', line: '', meta: '', stays: [] },
];

// ── other maps (/japan/places switcher) ─────────────────────────────────────

const WORST_MAPS: OtherMap[] = [
  { name: 'Mexico City, Oaxaca and the Yucatán Peninsula', count: 1284, href: 'https://www.google.com/maps/d/viewer?mid=1' },
  { name: 'Ōmihachiman and Lake Biwa', count: 1, href: 'https://www.google.com/maps/d/viewer?mid=2' },
  { name: 'Iceland', count: 0, href: 'https://www.google.com/maps/d/viewer?mid=3' },
  { name: 'England', count: 189, href: 'https://www.google.com/maps/d/viewer?mid=4' },
  { name: 'Italy', count: 63, href: 'https://www.google.com/maps/d/viewer?mid=5' },
  { name: 'Hawaii', count: 58, href: 'https://www.google.com/maps/d/viewer?mid=6' },
  { name: 'Portugal', count: 43, href: 'https://www.google.com/maps/d/viewer?mid=7' },
  { name: 'China and Taiwan', count: 212, href: '/china' },
  { name: 'Spain', count: 33, href: 'https://www.google.com/maps/d/viewer?mid=8' },
  { name: 'Chicago', count: 96, href: 'https://www.google.com/maps/d/viewer?mid=9' },
  { name: 'San Diego', count: 77, href: 'https://www.google.com/maps/d/viewer?mid=10' },
  { name: 'Seoul and Busan', count: 41, href: 'https://www.google.com/maps/d/viewer?mid=11' },
  { name: 'Copenhagen', count: 22, href: 'https://www.google.com/maps/d/viewer?mid=12' },
];

// ── assembly ────────────────────────────────────────────────────────────────

export function japanFixture(set: DataSet, real: JapanData): JapanData {
  const places = placesFor(set, real.places);
  const placesUrl = `/japan/dev-places/${set}`;
  if (set === 'huge') return { ...real, set, places, placesUrl };
  if (set === 'empty') {
    const ANYWHERE = { ...real.ANYWHERE, places: [], late: { ...real.ANYWHERE.late, places: [] } };
    return {
      ...real, set, places, placesUrl, OTHER_MAPS: [], cards: [], ITINERARIES: [],
      FAVORITE_CITIES: [], ANYWHERE, FAVORITE_SECTIONS: [ANYWHERE],
      FAVORITES_CARD: { ...real.FAVORITES_CARD, picks: [] },
      GUIDE_SECTIONS: [],
    };
  }
  if (set === 'one') {
    const city = { ...WORST_FAV_CITIES[1] };
    const ANYWHERE = { ...real.ANYWHERE, places: [], late: { ...real.ANYWHERE.late, places: [] } };
    return {
      ...real, set, places, placesUrl, OTHER_MAPS: [WORST_MAPS[1]], cards: [WORST_CARDS[1]],
      FAVORITE_CITIES: [city], ANYWHERE, FAVORITE_SECTIONS: [city, ANYWHERE],
      FAVORITES_CARD: { ...real.FAVORITES_CARD, picks: [{ city: 'tokyo', name: 'Glitch Coffee', short: 'World renowned.' }] as typeof real.FAVORITES_CARD.picks },
      GUIDE_SECTIONS: [WORST_GUIDE[1]],
    };
  }
  // worst
  return {
    ...real, set, places, placesUrl, OTHER_MAPS: WORST_MAPS, cards: WORST_CARDS,
    FAVORITE_CITIES: WORST_FAV_CITIES, ANYWHERE: WORST_ANYWHERE, FAVORITE_SECTIONS: [...WORST_FAV_CITIES, WORST_ANYWHERE],
    FAVORITES_CARD: {
      ...real.FAVORITES_CARD,
      picks: [
        { city: 'omihachiman', name: 'Kanazawa Higashi Chaya District Traditional Gold Leaf Workshop Hakuichi', short: 'You gild your own chopstick case in about forty minutes, then eat a soft serve wrapped in a whole sheet of gold leaf. 🍦✨' },
        { city: 'omihachiman', name: 'Q', short: 'Six seats.' },
        // A pick whose place was renamed since ("Q" was "Bar Q"): skipped, with a warning at build.
        { city: 'omihachiman', name: 'Bar Q', short: 'Six seats.' },
        { city: 'anywhere', name: 'Sumo', where: 'Tokyo, Osaka, Nagoya and Fukuoka', short: 'Once in a lifetime.' },
      ] as typeof real.FAVORITES_CARD.picks,
    },
    GUIDE_SECTIONS: WORST_GUIDE,
  };
}

/** The places for the dev-places route (the map fetches them in the browser). */
export function placesFixture(set: DataSet, real: PlacesData): PlacesData {
  return placesFor(set, real);
}
