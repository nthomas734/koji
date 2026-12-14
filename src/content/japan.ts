// ─────────────────────────────────────────────────────────────────────────────
// The public Japan pages (/japan, /japan/favorites, /japan/study-guide,
// /japan/places): every word they show, in Nathan's wording, from the approved
// mockup (~/Documents/Code/mockups/koji-japan-share-page-mockups.html).
//
// These pages go to strangers. Keep app names out of visible text, first names
// only, nothing from koma, verdicts or bookings. Sentence case, American
// spelling, no eyebrow labels or slogans.
//
// Numbers that come from data are not typed here: place and favorite counts
// come from public/japan/places.json and FAVORITE_CITIES, trip nights, seasons
// and stays from the koji_trips / koji_stays rows.
// ─────────────────────────────────────────────────────────────────────────────

/** The Japanese phrasebook page. Null shows the card as "coming soon". */
export const PHRASEBOOK_URL: string | null = 'https://yomi-peach.vercel.app/phrasebook/japanese';

/** The one shared Google My Maps map ("Nathan’s Japan Map"), made
 *  from the nine KML layers at /japan/places/<group>.kml. The viewer link, so
 *  it opens signed out. Null would show the actions as "link to come". */
export const ONE_MAP_URL: string | null = 'https://www.google.com/maps/d/viewer?mid=1K-C7haqAwzqPTCjVoTbkrxcjQ-Xfel0';

export type Hue = 'vermilion' | 'indigo' | 'green' | 'ochre' | 'teal' | 'sky' | 'purple' | 'pink' | 'coffee' | 'slate';

/** A bit of text with an optional bold lead-in. */
export interface Rich { b?: string; t: string }

export const COVER = {
  kanji: '日本',
  title: 'Japan',
  line: 'The trips we’ve planned, the places we’d go back to, and the Japanese and apps that made it easier.',
  from: 'From Nathan',
  description: 'Our trips, the places we’d go back to, and the Japanese and apps that made it easier.',
};

/** Section tiles on phones, the strip on desktop. `{fav}` and `{places}` are filled from the data. */
export const SECTIONS = [
  { id: 'trips', strip: 'Trips', title: 'Our trips', line: 'Every day, hotel and train', hue: 'trips' },
  { id: 'places', strip: 'Places', title: 'Places we like', line: '{fav} favorites, {places} on a map', hue: 'places' },
  { id: 'jp', strip: 'Japanese', title: 'Japanese', line: 'Phrases that help most', hue: 'jp' },
  { id: 'before', strip: 'Before you go', title: 'Before you go', line: 'What to set up before you fly', hue: 'before' },
] as const;

export const NOTE = {
  /** Who "we" are, first in the closed box, for someone opening the page cold. */
  ctx: 'My wife Dez and I have planned three trips to Japan, and these are the full plans from each.',
  lead: 'Full plans you can borrow from. See who they suit and what they skip.',
  open: 'How to use our trips',
  close: 'Hide',
  parts: [
    { b: 'When we go.', t: 'All of these are colder-month trips, late winter into early spring: coats, short days and thinner crowds. A summer or fall trip will want different days.' },
    { b: 'How we use an itinerary.', t: 'We never follow these exactly. They set the fixed things (hotels, moving between cities, the big trains and flights, a few must-sees) and leave the rest optional. We change days around jet lag, rain, or how we feel.' },
    { b: 'What our days look like.', t: 'Most of our time went to walking: neighborhoods, small towns, and the architecture along the way. We ate mostly casual and local, like ramen, udon and the food stalls, with only a few special dinners, and stopped for coffee and sweets as we went. Museums, parks, local shops and the odd bar filled in the rest. Our first trip has more of the classics; the later plans mostly trade those for smaller places.' },
  ] as Rich[],
  skip: {
    lead: { b: 'What we didn’t do.', t: 'Some of the most popular things visitors do that we didn’t:' } as Rich,
    items: [
      { b: 'Where you stay:', t: 'a ryokan, or an onsen on the first two trips' },
      { b: 'Big attractions:', t: 'Ghibli and Pokémon stops, Universal Studios, high viewpoints like Shibuya Sky and Skytree' },
      { b: 'Classic stops:', t: 'the Arashiyama bamboo grove, Senso-ji' },
      { b: 'Nights out:', t: 'clubs, karaoke, Golden Gai' },
      { b: 'Traditional experiences:', t: 'kabuki, a tea ceremony, kimono rental, cooking classes and food tours' },
      { b: 'Day trips:', t: 'Mount Fuji, Miyajima' },
    ] as Rich[],
    end: 'There’s some shopping, but if you have particular things to shop for you’ll want to add them. Plenty of these may well be worth it for you.',
  },
};

/** The itineraries, in order. Names and lines are copy; nights, season, stays,
 *  colors and "Upcoming" come from the trip rows so they stay true. */
export interface ItineraryCard {
  slug: string;
  /** A koji_trips.parts key: the card shows only that part's dates. */
  part?: string;
  size: 'big' | 'quiet';
  name: string;
  line: string;
  /** Stay tiles per row on desktop; on phones three, with "+N more" past five when set. */
  desktopCols?: number;
}
export const ITINERARIES: ItineraryCard[] = [
  { slug: 'japan-2025', size: 'big', name: 'Two weeks: the Golden Route', line: 'Tokyo, Hakone, Kyoto and Osaka: the classic first trip. The best one to start from.' },
  { slug: 'japan-2026', part: 'family-week', size: 'big', name: 'Ten days: Tokyo and Osaka bases', line: 'Planned for four of us, two seeing Japan for the first time. Two bases, with day trips from each, including Nara and Hiroshima.' },
  { slug: 'japan-2026', size: 'quiet', name: 'Five weeks: the full trip', line: 'The whole trip the ten days came from: those ten days, plus the weeks I traveled on my own, with long stays in Tokyo and Osaka, then Sapporo and Fukuoka.', desktopCols: 4 },
  { slug: 'japan-2027', size: 'quiet', name: 'Two weeks: smaller towns', line: 'Two weeks in winter, with smaller towns: Kurashiki and Naoshima, Hakone, Takayama, Shirakawa-go and Kanazawa, plus Fukuoka.' },
];
export const TRIPS_COPY = {
  cta: 'See the day-by-day plan ›',
  longNote: 'The longer and later trips are slower and go further afield. More for a return visit.',
  foot: 'Our trips day by day, with where we stay and how we get around.',
  upcoming: 'Upcoming',
  stayLabel: 'Where we stay',
};

export const FAVORITES_CARD = {
  title: 'Our favorites',
  /** `{cities}` is filled from the data: "eight cities" today. */
  line: 'Places Dez and I loved in {cities}, and why.',
  /** Three favorites shown on the main page card: section id, place name, and
   *  `short`, Nathan's reason cut to fit the card (the full why stays on the
   *  favorites page). `where` replaces the section name (sumo sits in
   *  "Anywhere in Japan" and moves between four cities). */
  picks: [
    { city: 'nara', name: 'NORR Coffee', short: 'Super nice owner and great drip options. Cozy in winter.' },
    { city: 'osaka', name: 'Bar Seven', short: 'Friendly owners, an older couple, and great soul and Motown.' },
    { city: 'anywhere', name: 'Sumo', where: 'Four cities', short: 'Watching it live: once in a lifetime.' },
  ],
  more: 'See all {fav} favorites ›',
};

/** Short labels for the nine groups on the "Nathan’s Japan Map" card, in group order. */
export const GROUP_SHORT = ['Food', 'Coffee', 'Sweets', 'Bars', 'Temples', 'Museums', 'Parks', 'Shopping', 'Areas'];
/** The emoji badge for each group, in group order. */
export const GROUP_EMOJI = ['🍽️', '☕', '🥐', '🍺', '⛩️', '🏛️', '🌳', '🛍️', '🏘️'];

export const SAVED_CARD = {
  title: 'Nathan’s Japan Map',
  line: '{places} places on a map. See what’s near where you’re staying.',
  explore: 'Explore on the site ›',
  oneMap: 'Open in Google Maps',
  toCome: 'link to come',
};

/** The learning app, for the "Japanese for travelers" card and its Home Screen tile. */
const LEARN_URL = 'https://yomi-peach.vercel.app';

export const JAPANESE = {
  guide: {
    title: 'Japanese study guide',
    line: 'Read it through before you go: each phrase with how to say it and when to use it. Even a handful of basic phrases makes the trip better: it’s easier to ask for what you need, people appreciate the effort, and you can be polite.',
    more: 'Open the study guide ›',
  },
  phrasebook: {
    title: 'Japanese phrasebook',
    line: 'Open it when you’re standing there: phrases sorted by the moment you’re in. Tap to hear a line, or show it on your screen.',
    more: 'Open the phrasebook ›',
    soon: 'link to come',
  },
  learn: {
    title: 'Japanese for travelers',
    line: 'A learning app for the phrases you’ll actually use. Short lessons, then practice.',
    more: 'Start learning ›',
    url: LEARN_URL,
  },
  alt: { before: 'To learn the language more fully, ', link: 'AirLearn', after: ' is a good alternative.', url: 'https://apps.apple.com/us/app/airlearn-language-learning/id6479639235' },
  /** The quiet <details> line under the cards. Steps are iOS 26's (checked
   *  against MacRumors' iOS 26 how-to, 2026-11-29). */
  homeScreen: {
    summary: 'Best saved to your iPhone’s Home Screen ›',
    body: 'They’re pages from my own trip and language apps, made to be saved to your Home Screen, where they open full screen with no browser bars. They work in Safari too.',
    /** Numbered steps under the body; `b` is the bold lead-in, in ink. */
    steps: [
      { b: 'Tap an icon below', t: 'to open it.' },
      { t: 'Tap ••• next to the address bar, then Share.' },
      { t: 'Swipe the menu up, then tap Add to Home\u00a0Screen and Add.' },
    ],
    /** The row of Home Screen icons under the steps, each opening its page in
     *  a new tab. Names match each page's own Home Screen name (icon-data.ts);
     *  the last is the learning app (JAPANESE.learn.url), shown with its own icon. */
    apps: [
      { name: 'Japan Map', href: '/japan/places', glyph: 'map' },
      { name: 'Study Guide', href: '/japan/study-guide', glyph: 'guide' },
      { name: 'Phrasebook', href: PHRASEBOOK_URL, glyph: 'phrasebook' },
      { name: 'Learn Japanese', href: LEARN_URL, glyph: 'learn' },
    ] as const,
  },
};

export const BEFORE = {
  items: [
    { title: 'Arrival forms', url: 'https://services.digital.go.jp/en/visit-japan-web/', line: 'Fill in Visit Japan Web before you land.' },
    { title: 'Luggage forwarding', url: 'https://www.global-yamato.com/en/hands-free-travel/', line: 'By far the most useful thing on this list. Hand your suitcase to the hotel front desk and it’s waiting at your next hotel, usually the next day, for about $15 to $25 a bag. You travel between cities with just a day bag instead of hauling luggage through crowded stations and trains.' },
    { title: 'Suica', url: 'https://www.jreast.co.jp/en/multi/pass/suica.html', line: 'A digital transit card you add to Apple Wallet before you come. Tap your phone on trains and buses. It also pays at most places, like convenience stores, vending machines and cafés.' },
    { title: 'Cash and cards', url: 'https://www.sevenbank.co.jp/intlcard/index2.html', line: 'Plenty of small places are still cash only. Bring a debit card for the 7‑Eleven ATMs, which take foreign cards, and a credit card with no foreign transaction fees.' },
    { title: 'JR Pass', url: 'https://japanrailpass.net/en/', line: 'Since the 2023 price rise (¥50,000 for seven days), it usually costs more than buying tickets as you go, unless you cover a lot of ground in one week. Price out your trains before you buy.' },
    { title: 'An eSIM', url: 'https://cellulardata.ubigi.com/', line: 'Generally better than an international plan. I’ve always used Ubigi and had no issues, but there are plenty of good options for eSIMs. Install and activate it before you leave, so it works when you land.' },
    { title: 'Google Maps', url: 'https://apps.apple.com/us/app/google-maps/id585027354', line: 'Works great in Japan and makes the trains easy. Download the maps for your cities so they work offline.' },
    { title: 'Google Translate', url: 'https://apps.apple.com/us/app/google-translate/id414706506', line: 'Download Japanese so it works without signal. The camera translates photos, which is great for menus and signs that are only in Japanese.' },
    { title: 'Tabelog', url: 'https://apps.apple.com/us/app/tabelog-food-guide-in-japan/id6752922875', line: 'The restaurant reviews and reservations locals use. Ratings run low: above 3.4 stars means very good. Local spots without many foreign reviews rate lower on Google Maps too.' },
    { title: 'Time zones app', url: 'https://dial-navy.vercel.app', line: 'For keeping track of the time back home. Handy if you can never escape scheduling meetings, or make the terrible mistake of working on your trip.' },
  ],
  /** Rows without a checkbox or link, under the items. */
  knowTitle: 'Good to know',
  know: [
    { title: 'Laundry', line: 'Coin laundries are everywhere, and many hotels have guest washers and dryers. Pack for a week and wash as you go.' },
    { title: 'Battery pack', line: 'Maps, translation and Suica all run on your phone, all day. Carry a battery pack.' },
    { title: 'Shoes', line: 'You’ll walk a lot, and take your shoes off at temples and some restaurants. Bring comfortable shoes that slip on and off.' },
    { title: 'Closed days', line: 'Many museums close on Mondays, and small restaurants often have a weekly day off. Some also close on random days with just a sign on the door, so have a backup nearby.' },
    { title: 'Ticket machines', line: 'At many ramen and udon shops you order and pay at a machine by the door, then hand the ticket to the cook.' },
    { title: 'Hand towel', line: 'Many restrooms have no paper towels or dryers. Carry a small hand towel, like locals do.' },
    { title: 'Big bags on the bullet train', line: 'Bags over 63 inches (160 cm) in total dimensions need a reserved space on the Tokaido, Sanyo and Kyushu lines. Another reason to forward luggage.' },
    { title: 'Coins', line: 'You’ll collect a lot of ¥100 and ¥500 coins. A small coin pouch helps.' },
    { title: 'Coin lockers', line: 'Every station has them, for a few dollars a day. Handy between checkout and check-in.' },
    { title: 'Trash', line: 'There are almost no public trash cans. Carry a small bag and empty it at the hotel or a convenience store.' },
    { title: 'Tipping', line: 'Don’t tip. It isn’t expected.' },
    { title: 'Escalators', line: 'Stand on the left in Tokyo and on the right in Osaka, and leave the other side for people walking.' },
  ],
  further: {
    title: 'Tips someone shared with me',
    line: 'For further reading: a Google Doc I was given before my first trip. It helped.',
    url: 'https://docs.google.com/document/d/10jPNb18w7z7CvfYUJCdjPX9gENjOF4pBsxh3TjM1ZtU/edit?usp=sharing',
  },
};

export const YOUTUBE = {
  title: 'YouTube channels worth watching',
  channels: [
    { name: 'Sam & Victor', url: 'https://www.youtube.com/playlist?list=PLB_I1fBPH8t3g2cMPCwfieLa8TVK0wFct' },
    { name: 'Sol Life', url: 'https://www.youtube.com/playlist?list=PLpEFVq4EpAxz4YghXqXi2EjJSRQBDiqYu' },
  ],
  kind: 'Japan playlist',
};

export const SHARE = {
  main: 'Send this to someone planning a trip.',
  copy: 'Copy link',
  copied: 'Copied',
  send: 'Send',
};

/** The line under the favorites and places intros: what the picks lean toward. */
export const PLACES_SKEW = {
  favorites: 'Most of our days were spent on foot, wandering neighborhoods and taking in the architecture, with stops for casual local food like ramen, udon and the food stalls, plus coffee and something sweet along the way. Museums, parks, small shops and a few bars filled in the rest. All of it is from trips in the colder months.',
  places: 'Most of our days were spent on foot, wandering neighborhoods and taking in the architecture, with stops for casual local food like ramen, udon and the food stalls, plus coffee and something sweet along the way. Museums, parks, small shops and a few bars filled in the rest. All of it is from trips in the colder months.',
};

// ── Favorites page ──────────────────────────────────────────────────────────

export const FAVORITES_PAGE = {
  title: 'Our favorites',
  line: 'Places Dez and I loved in Japan, and what we wanted to do the second time. Marshall added a few of his own for Tokyo and Osaka.',
  back: '‹ Japan',
  backFoot: '‹ Back to Japan',
  marshall: 'Marshall’s picks',
  days: 'Day trips from here',
  /** Fills `{dir}` in a day trip's "See X {dir}" line, from the section order. */
  above: 'above',
  below: 'below',
  see: {
    title: 'Nathan’s Japan Map',
    line: 'All {places} places we saved, on a map. Pick a neighborhood or station and see what’s within a walk.',
    act: 'Open the map ›',
  },
};

export interface FavPlace {
  name: string;
  /** The Google Maps search query. */
  query: string;
  /** The mono kind word ("Coffee", "Ramen"). */
  kind: string;
  /** Badge emoji and the map group whose color it wears. */
  e: string;
  g: number;
  why: string;
  prac?: string;
}
export interface FavCity {
  id: string;
  name: string;
  kanji: string;
  hue: Hue;
  places: FavPlace[];
  marshall: { name: string; query: string; note?: string }[];
  /** Day trips from a city we stayed in: not favorites, not counted. */
  days: DayTrip[];
}
export interface DayTrip {
  name: string;
  query: string;
  /** Travel time from the base, US-style ("30 min from Ikebukuro"). */
  time: string;
  line: string;
  /** A city section the line links to; "{dir}" in the line becomes
   *  above/below from the section order. */
  to?: string;
}

/** In page order (the strip too). "Anywhere in Japan" (ANYWHERE, below)
 *  always comes last. */
export const FAVORITE_CITIES: FavCity[] = 
[
  {
    "id": "tokyo",
    "name": "Tokyo",
    "kanji": "東京",
    "hue": "indigo",
    "places": [
      {
        "name": "Edo-Tokyo Open Air Architectural Museum",
        "query": "Edo-Tokyo Open Air Architectural Museum",
        "kind": "Museum",
        "e": "🏛️",
        "g": 5,
        "why": "Old houses, shops and a bathhouse from around Tokyo, moved here and rebuilt so you can walk through them.",
        "prac": "In Koganei Park, about 25 minutes by train west of Shinjuku, then a short bus ride."
      },
      {
        "name": "Glitch Coffee",
        "query": "Glitch Coffee Tokyo",
        "kind": "Coffee",
        "e": "☕",
        "g": 1,
        "why": "World renowned: some of the best drip coffee in the world.",
        "prac": "Multiple locations"
      },
      {
        "name": "Hakata Menbo Akanoren Nishiazabu",
        "query": "Hakata Menbo Akanoren Nishiazabu Tokyo",
        "kind": "Ramen",
        "e": "🍜",
        "g": 0,
        "why": "Dez’s favorite ramen spot. Hakata-style tonkotsu with thin noodles.",
        "prac": "In Roppongi"
      },
      {
        "name": "Harajuku Gyozarou",
        "query": "Harajuku Gyozarou Tokyo",
        "kind": "Gyoza",
        "e": "🥟",
        "g": 0,
        "why": "Touristy, but a cheap and tasty stop after shopping.",
        "prac": "In Harajuku, near Omotesando"
      },
      {
        "name": "Tsukiji Outer Market",
        "query": "Tsukiji Outer Market Tokyo",
        "kind": "Market",
        "e": "🐟",
        "g": 7,
        "why": "Touristy, crowded and overpriced, but there are some great bites to be found.",
        "prac": "Go in the morning; most stalls close by early afternoon. The wholesale market moved to Toyosu, the outer market stayed. Many shops close Sundays, holidays and some Wednesdays."
      },
      {
        "name": "KOFFEE MAMEYA",
        "query": "KOFFEE MAMEYA Omotesando Tokyo",
        "kind": "Coffee",
        "e": "☕",
        "g": 1,
        "why": "Some of the best coffee I’ve had, and a cool experience: no menu, just a wall of beans. You say what you like and the barista picks one and brews it.",
        "prac": "Original small shop, Omotesando; 4-15-3 Jingumae"
      },
      {
        "name": "Epulor Coffee",
        "query": "epulor Aobadai Nakameguro Tokyo",
        "kind": "Coffee and bar",
        "e": "☕",
        "g": 1,
        "why": "A record bar with coffee in Nakameguro: really interesting coffee cocktails, and wine too.",
        "prac": "Most listings say closed Mon, but hours vary by source, so check Instagram @epulor_cafebar"
      },
      {
        "name": "New York Bar",
        "query": "New York Bar Park Hyatt Tokyo",
        "kind": "Bar",
        "e": "🍺",
        "g": 3,
        "why": "A favorite. The bar from Lost in Translation, 52 floors up.",
        "prac": "52F of the Park Hyatt, unchanged in the 2025 renovation"
      },
      {
        "name": "Omoide Yokocho",
        "query": "Omoide Yokocho Shinjuku Tokyo",
        "kind": "Alley",
        "e": "🏘️",
        "g": 8,
        "why": "Cool to see, a Bourdain favorite. Good for photos.",
        "prac": "Busy, touristy and the food’s not that great"
      },
      {
        "name": "Tokyo Dome",
        "query": "Tokyo Dome Tokyo",
        "kind": "Baseball",
        "e": "🏟️",
        "g": 8,
        "why": "Catch a Giants game; the crowd and stadium food are half the fun.",
        "prac": "Get there ~90 min early"
      },
      {
        "name": "Shinjuku Gyoen",
        "query": "Shinjuku Gyoen Tokyo",
        "kind": "Garden",
        "e": "🌳",
        "g": 6,
        "why": "Big, calm garden right off Shinjuku, with Japanese, French and English sections and a greenhouse.",
        "prac": "Small entry fee, closed Mondays"
      },
      {
        "name": "Tokyo National Museum",
        "query": "Tokyo National Museum Ueno Tokyo",
        "kind": "Museum",
        "e": "🏛️",
        "g": 5,
        "why": "The main building alone is worth a slow morning.",
        "prac": "Ueno"
      },
      {
        "name": "Mori Art Museum",
        "query": "Mori Art Museum Roppongi Tokyo",
        "kind": "Museum",
        "e": "🏛️",
        "g": 5,
        "why": "Great exhibits, and odd and different from a traditional art museum. Really cool modern stuff. High up, with good views.",
        "prac": "Top of Mori Tower, Roppongi Hills"
      },
      {
        "name": "Tokyo Tower",
        "query": "Tokyo Tower",
        "kind": "Tower",
        "e": "🗼",
        "g": 6,
        "why": "Fun to see, and good for photos. It was modeled on the Eiffel Tower, and I prefer it. We didn’t go up."
      },
      {
        "name": "Shibuya Loft",
        "query": "Shibuya Loft Tokyo",
        "kind": "Shop",
        "e": "🛍️",
        "g": 7,
        "why": "Insane. Giant, floor after floor. If you like crafts and stationery, it’s worth the visit."
      }
    ],
    "marshall": [
      {
        "name": "Tonki",
        "query": "Tonki Meguro Tokyo",
        "note": "Meguro"
      },
      {
        "name": "Ameya Yokocho",
        "query": "Ameya Yokocho Ueno Tokyo",
        "note": "Ueno"
      },
      {
        "name": "Ueno Menya Musashi Bukotsu Soden",
        "query": "Menya Musashi Bukotsu Soden Ueno Tokyo",
        "note": "Ueno"
      },
      {
        "name": "Bar Track",
        "query": "Bar Track Ebisu Tokyo",
        "note": "Records, no photos(!), Ebisu"
      },
      {
        "name": "Bar Trench",
        "query": "Bar Trench Ebisu Tokyo",
        "note": "Cocktails, Ebisu"
      },
      {
        "name": "Meguro Sky Garden",
        "query": "Meguro Sky Garden Tokyo",
        "note": "Meguro"
      },
      {
        "name": "Nezu Museum",
        "query": "Nezu Museum Tokyo",
        "note": "Harajuku"
      },
      {
        "name": "Yamatane Museum of Art",
        "query": "Yamatane Museum of Art Tokyo",
        "note": "Ebisu"
      },
      {
        "name": "Happo-en",
        "query": "Happo-en Tokyo",
        "note": "Garden, Ebisu"
      },
      {
        "name": "Koishikawa Korakuen Garden",
        "query": "Koishikawa Korakuen Garden Tokyo"
      },
      {
        "name": "Yoyogi Park",
        "query": "Yoyogi Park Tokyo",
        "note": "Shibuya/Omotesando"
      },
      {
        "name": "Tomo Museum",
        "query": "Tomo Museum Roppongi Tokyo",
        "note": "Ceramics, Roppongi"
      }
    ],
    "days": [
      {
        "name": "Kamakura and Enoshima",
        "query": "Kamakura",
        "time": "About 1 hr from Tokyo",
        "line": "Great Buddha + Hasedera. Touristy but cool. Komachi-dori for street food, Enoshima for sunset. Good for the first days when jet lag has you up super early; temples close ~4:30–5pm."
      },
      {
        "name": "Kawagoe",
        "query": "Kawagoe Kurazukuri Street",
        "time": "30 min from Ikebukuro",
        "line": "An old merchant town with streets of clay‑walled warehouses."
      },
      {
        "name": "Koganei",
        "query": "Koganei Park",
        "time": "25 min from Shinjuku, then a bus",
        "line": "Koganei Park and the open-air museum of old Tokyo buildings. Good for cherry blossoms."
      }
    ]
  },
  {
    "id": "kyoto",
    "name": "Kyoto",
    "kanji": "京都",
    "hue": "purple",
    "places": [
      {
        "name": "Gion District",
        "query": "Gion District Kyoto",
        "kind": "Neighborhood",
        "e": "🏘️",
        "g": 8,
        "why": "Old wooden teahouse streets, Hanamikoji and the Shirakawa canal, best as the lanterns come on."
      },
      {
        "name": "Sanjusangendo",
        "query": "Sanjusangendo Kyoto",
        "kind": "Temples and shrines",
        "e": "⛩️",
        "g": 4,
        "why": "My favorite temple in Japan. A long wooden hall lined with 1,001 statues of Kannon."
      },
      {
        "name": "Philosopher’s Path",
        "query": "Philosopher's Path Kyoto",
        "kind": "Walk",
        "e": "🌸",
        "g": 6,
        "why": "A canal-side path lined with cherry trees. Go if it’s the right season."
      },
      {
        "name": "Iwatayama Monkey Park",
        "query": "Arashiyama Monkey Park Iwatayama",
        "kind": "Parks and gardens",
        "e": "🐒",
        "g": 6,
        "why": "Monkeys roam free at the top of a short, steep climb in Arashiyama, with a view over Kyoto."
      },
      {
        "name": "Ramen Sen-no-Kaze",
        "query": "Ramen Sen-no-Kaze Kyoto",
        "kind": "Ramen",
        "e": "🍜",
        "g": 0,
        "why": "Good ramen. A small shop near Shijo‑Kawaramachi; expect a line."
      },
      {
        "name": "GOOD morning RECORD BAR",
        "query": "GOOD morning RECORD BAR Kyoto",
        "kind": "Bar",
        "e": "🍺",
        "g": 3,
        "why": "Good record bar."
      },
      {
        "name": "SiCX Kyoto Distillery",
        "query": "SiCX京都蒸留所 Gin Distillery & Cafe Bar",
        "kind": "Gin distillery and bar",
        "e": "🍸",
        "g": 3,
        "why": "Great gin, good enough that we brought some home as souvenirs, plus cocktails with small bites."
      },
      {
        "name": "Yasaka Pagoda",
        "query": "Yasaka Pagoda Hokanji Kyoto",
        "kind": "Temples and shrines",
        "e": "⛩️",
        "g": 4,
        "why": "A five-story pagoda above the old lanes of Higashiyama. It’s just pretty."
      },
      {
        "name": "Pizzeria Brown Blossom",
        "query": "Pizzeria Brown Blossom Kyoto",
        "kind": "Pizza",
        "e": "🍕",
        "g": 0,
        "why": "Good Neapolitan pizza."
      }
    ],
    "marshall": [],
    "days": [
      {
        "name": "Nara",
        "query": "Nara Park",
        "time": "35–45 min from Kyoto Station",
        "line": "See Nara {dir}",
        "to": "nara"
      },
      {
        "name": "Osaka",
        "query": "Osaka Station",
        "time": "30 min from Kyoto Station",
        "line": "See Osaka {dir}",
        "to": "osaka"
      },
      {
        "name": "Hiroshima",
        "query": "Hiroshima Peace Memorial Park",
        "time": "1 hr 40 min from Kyoto by shinkansen",
        "line": "The Peace Memorial Park and museum, and the castle, a 15-minute walk away."
      }
    ]
  },
  {
    "id": "osaka",
    "name": "Osaka",
    "kanji": "大阪",
    "hue": "vermilion",
    "places": [
      {
        "name": "Bar Seven",
        "query": "Bar Seven Osaka",
        "kind": "Bar",
        "e": "🍺",
        "g": 3,
        "why": "Friendly owners, an older couple, and the owner tends bar and speaks a bit of English. Great music: soul and Motown.",
        "prac": "It’s tiny, and there’s indoor smoking."
      },
      {
        "name": "Sushi Hiro",
        "query": "Sushi Hiro Osaka",
        "kind": "Sushi",
        "e": "🍣",
        "g": 0,
        "why": "Great sushi with a lot of variety. The fatty tuna is the best one.",
        "prac": "Nigiri at the counter."
      },
      {
        "name": "Dotonbori",
        "query": "Dotonbori Osaka",
        "kind": "Neighborhood",
        "e": "🏘️",
        "g": 8,
        "why": "Best after dark for the neon and street food."
      },
      {
        "name": "Osaka Aquarium Kaiyukan",
        "query": "Osaka Aquarium Kaiyukan",
        "kind": "Aquarium",
        "e": "🐋",
        "g": 5,
        "why": "The whale shark in the big Pacific tank.",
        "prac": "It’s in Tempozan Harbor Village, next to the giant Ferris wheel."
      },
      {
        "name": "Shinsekai",
        "query": "Shinsekai Osaka",
        "kind": "Neighborhood",
        "e": "🏘️",
        "g": 8,
        "why": "Retro neon neighborhood under Tsutenkaku tower, kushikatsu central."
      },
      {
        "name": "Nakazakicho",
        "query": "Nakazakicho Osaka",
        "kind": "Neighborhood",
        "e": "🏘️",
        "g": 8,
        "why": "A cute neighborhood with tons of good coffee and little local shops for things like ceramics."
      },
      {
        "name": "Yatt",
        "query": "Yatt Nakazakicho Osaka",
        "kind": "Coffee",
        "e": "☕",
        "g": 1,
        "why": "My favorite coffee in Nakazakicho. Three floors, each with a different vibe, good coffee, and some good sizeable breakfast options.",
        "prac": "A few minutes’ walk from Nakazakicho Station."
      },
      {
        "name": "Osaka Castle",
        "query": "Osaka Castle",
        "kind": "Castle",
        "e": "🏯",
        "g": 4,
        "why": "Cool to see, with pretty surroundings and a lot of history."
      },
      {
        "name": "Kuromon Ichiba Market",
        "query": "Kuromon Ichiba Market Osaka",
        "kind": "Market",
        "e": "🐟",
        "g": 7,
        "why": "A covered market street of seafood and snack stalls. Go before evening."
      }
    ],
    "marshall": [
      {
        "name": "Maruyoshi Sushi",
        "query": "Maruyoshi Sushi Osaka"
      },
      {
        "name": "Honke Shibato",
        "query": "Honke Shibato Osaka",
        "note": "Grilled eel"
      },
      {
        "name": "Hozenji Temple",
        "query": "Hozenji Temple Osaka"
      },
      {
        "name": "Nakazaki-cho",
        "query": "Nakazaki-cho Osaka",
        "note": "Hip neighborhood"
      },
      {
        "name": "Lilo Coffee",
        "query": "Lilo Coffee Osaka"
      },
      {
        "name": "Ushitora",
        "query": "Ushitora Namba Osaka",
        "note": "Namba restaurant"
      }
    ],
    "days": [
      {
        "name": "Nara",
        "query": "Nara Park",
        "time": "30–40 min from Namba",
        "line": "See Nara {dir}",
        "to": "nara"
      },
      {
        "name": "Kyoto",
        "query": "Kyoto Station",
        "time": "30 min from Osaka Station",
        "line": "See Kyoto {dir}",
        "to": "kyoto"
      },
      {
        "name": "Hiroshima",
        "query": "Hiroshima Peace Memorial Park",
        "time": "80 min from Shin-Osaka by shinkansen",
        "line": "The Peace Memorial Park and museum, and the castle, a 15-minute walk away."
      }
    ]
  },
  {
    "id": "nara",
    "name": "Nara",
    "kanji": "奈良",
    "hue": "green",
    "places": [
      {
        "name": "NORR Coffee",
        "query": "NORR Coffee Nara",
        "kind": "Coffee",
        "e": "☕",
        "g": 1,
        "why": "Super nice owner. Great drip options. A cozy spot that’s great in winter, especially after the deer park and the temples and shrines.",
        "prac": "A specialty roaster from Nara."
      },
      {
        "name": "Todai-ji",
        "query": "Todai-ji Nara",
        "kind": "Temples and shrines",
        "e": "⛩️",
        "g": 4,
        "why": "The Great Buddha Hall is one of the largest wooden buildings in the world, with a bronze Buddha about 50 feet tall inside. You walk in through the Nandaimon gate, past two huge wooden guardian statues.",
        "prac": "Nigatsu-do, up the hill behind it, is free and has a view over Nara."
      },
      {
        "name": "Kamaiki",
        "query": "Kamaiki udon Nara",
        "kind": "Udon",
        "e": "🍜",
        "g": 0,
        "why": "Maybe the best meal I had in Japan, and the best udon I’ve had, up there with Udon Taira in Fukuoka.",
        "prac": "They sell their bonito flakes: pick some up to make udon at home."
      },
      {
        "name": "Nara National Museum",
        "query": "Nara National Museum Nara",
        "kind": "Museum",
        "e": "🏛️",
        "g": 5,
        "why": "Pretty grounds, cool statues, and right across from the deer park.",
        "prac": "Buddhist sculpture."
      },
      {
        "name": "Nara Park",
        "query": "Nara Park Nara",
        "kind": "Parks and gardens",
        "e": "🌳",
        "g": 6,
        "why": "Deer everywhere, and they bow for the crackers.",
        "prac": "Buy the crackers at the stands"
      }
    ],
    "marshall": [],
    "days": []
  },
  {
    "id": "hakone",
    "name": "Hakone",
    "kanji": "箱根",
    "hue": "slate",
    "places": [
      {
        "name": "Hakone Open-Air Museum",
        "query": "Hakone Open-Air Museum",
        "kind": "Museum",
        "e": "🏛️",
        "g": 5,
        "why": "Super unique museum. Sculptures spread across open hillsides with mountain views, a Picasso Pavilion with more than 300 works, a stained-glass tower you can climb inside, and a hot‑spring foot bath.",
        "prac": "Chokoku-no-Mori Station on the Hakone Tozan Railway, a 2-minute walk. Open every day, 9am–5pm."
      },
      {
        "name": "Gora Park",
        "query": "Hakone Gora Park",
        "kind": "Parks and gardens",
        "e": "🌳",
        "g": 6,
        "why": "A garden from 1914 on the hillside above Gora, with a fountain, greenhouses, a tea house, and workshops where you can try glassblowing or pottery.",
        "prac": "About 5 minutes’ walk from Gora Station, or a minute from Koen-Shimo on the cable car. Adults ¥650; free with the Hakone Freepass."
      },
      {
        "name": "Gora Brewery & Grill",
        "query": "GORA BREWERY & GRILL Hakone",
        "kind": "Brewery and grill",
        "e": "🍺",
        "g": 3,
        "why": "Great bites and a cool interior. A huge fallen cedar runs through the middle of the dining room, and the counter seats look past the open kitchen to a mossy rock garden. Ceviche, grilled lamb chops and bone-in meats from the charcoal grill, with beer brewed on site and a hot‑spring foot bath outside.",
        "prac": "Open every day, 1pm–9pm. Book ahead: walk-ins may not get a seat when it’s busy. A few minutes’ walk from Koen-Shimo on the cable car."
      },
      {
        "name": "Coffee Camp",
        "query": "COFFEE CAMP Gora Hakone",
        "kind": "Coffee",
        "e": "☕",
        "g": 1,
        "why": "In an old farmers’ co-op building next to Gora Station, fixed up by the owners with local carpenters. Espresso and drip coffee made to order, homemade chai, breakfast, sandwiches and sweets.",
        "prac": "8am–4:30pm, last order 4pm"
      },
      {
        "name": "Lake Ashi",
        "query": "Lake Ashi Hakone",
        "kind": "Lake",
        "e": "⛵",
        "g": 6,
        "why": "Pirate-ship sightseeing boats cross the lake between Togendai, Moto-Hakone and Hakone-machi. On a clear day you can see Mt. Fuji over the water.",
        "prac": "The ropeway runs from Sounzan over Owakudani down to the lake at Togendai. I skipped it: I don’t like heights. Parts of it close for maintenance some weeks, with buses instead."
      },
      {
        "name": "Hakone Shrine",
        "query": "Hakone Shrine",
        "kind": "Temples and shrines",
        "e": "⛩️",
        "g": 4,
        "why": "A red torii standing in Lake Ashi, and a path of stone steps up through old cedars to the shrine.",
        "prac": "The line at the torii by the water is only for a photo, and it can run 45 minutes or more by mid-morning. The shrine itself is up the steps, no need to wait. 5–10 minutes’ walk from the Moto-Hakone boat pier."
      }
    ],
    "marshall": [],
    "days": []
  },
  {
    "id": "fukuoka",
    "name": "Fukuoka",
    "kanji": "福岡",
    "hue": "ochre",
    "places": [
      {
        "name": "Udon Taira",
        "query": "Udon Taira Hakata Fukuoka",
        "kind": "Udon",
        "e": "🍜",
        "g": 0,
        "why": "#1 must, best udon in Fukuoka. Soft Hakata-style noodles; burdock tempura udon is the classic order, often with beef.",
        "prac": "Cash only, and it gets busy: get there before it opens. Lunch only ~11:30am–4pm, closed Sun per one listing."
      },
      {
        "name": "NO COFFEE",
        "query": "NO COFFEE Hirao Fukuoka",
        "kind": "Coffee",
        "e": "☕",
        "g": 1,
        "why": "My favorite coffee in Fukuoka. They have cool merch and souvenirs too.",
        "prac": "Hirao/Yakuin; 3-17-12 Hirao"
      },
      {
        "name": "Wang Gyoza (王餃子)",
        "query": "王餃子 中洲 福岡",
        "kind": "Gyoza and ramen",
        "e": "🥟",
        "g": 0,
        "why": "Gyoza + chicken ramen. My late-night spot.",
        "prac": "Nakasu 2-5-9; evenings from 5:30pm; Sun closure listed by some sites, not others"
      },
      {
        "name": "Ohori Park",
        "query": "Ohori Park Fukuoka",
        "kind": "Parks and gardens",
        "e": "🌳",
        "g": 6,
        "why": "Swan boats on the lake and tulips along the path. There are food markets and events too, and it’s great for cherry blossoms if you come in season.",
        "prac": "One walk with Fukuoka Art Museum and Fukuoka Castle ruins/Maizuru Park"
      },
      {
        "name": "Fukuoka Castle Ruins",
        "query": "Fukuoka Castle Ruins Maizuru Park",
        "kind": "Castle ruins",
        "e": "🏯",
        "g": 4,
        "why": "The ruins are interesting, but the park is the reason to go.",
        "prac": "In Maizuru Park, right next to Ohori Park"
      },
      {
        "name": "Nakasu Food Stalls",
        "query": "Nakasu Yatai Food Stalls Fukuoka",
        "kind": "Food stalls",
        "e": "🍢",
        "g": 0,
        "why": "Open-air food stalls along the river in Nakasu, in the evening."
      }
    ],
    "marshall": [],
    "days": [
      {
        "name": "Dazaifu",
        "query": "Dazaifu Tenmangu",
        "time": "About 30 min from Tenjin",
        "line": "Dazaifu Tenmangu shrine and the street of shops leading up to it."
      },
      {
        "name": "Nagasaki",
        "query": "Nagasaki Station",
        "time": "About 1.5 hr from Hakata",
        "line": "See Nagasaki {dir}",
        "to": "nagasaki"
      }
    ]
  },
  {
    "id": "nagasaki",
    "name": "Nagasaki",
    "kanji": "長崎",
    "hue": "teal",
    "places": [
      {
        "name": "LAO LEE",
        "query": "LAO LEE Taiwan Suigyo Nagasaki Shinchi",
        "kind": "Dumplings",
        "e": "🥟",
        "g": 0,
        "why": "Taiwanese boiled dumplings and fried rice in Shinchi Chinatown. I’m going back on the next trip.",
        "prac": "Lunch 11:30am–3pm, dinner from 5pm."
      },
      {
        "name": "Nagasaki Peace Park",
        "query": "Nagasaki Peace Park Nagasaki",
        "kind": "Parks and gardens",
        "e": "🌳",
        "g": 6,
        "why": "The fountain and the Peace Statue, close to where the bomb fell."
      },
      {
        "name": "Nagasaki Atomic Bomb Museum",
        "query": "Nagasaki Atomic Bomb Museum",
        "kind": "Museum",
        "e": "🏛️",
        "g": 5,
        "why": "Sobering, and worth the time. A short walk from Peace Park."
      },
      {
        "name": "Mt. Nabekanmuri",
        "query": "Nabekanmuriyama Park Nagasaki",
        "kind": "Viewpoint",
        "e": "📷",
        "g": 6,
        "why": "Quiet viewpoint over the harbor.",
        "prac": "To try. Free, ~10 min uphill from Glover Garden"
      },
      {
        "name": "Shinchi Chinatown",
        "query": "Nagasaki Shinchi Chinatown",
        "kind": "Neighborhood",
        "e": "🏘️",
        "g": 8,
        "why": "A lively Chinatown with plenty of street snacks and good restaurants."
      },
      {
        "name": "Dejima Wharf",
        "query": "Nagasaki Dejima Wharf",
        "kind": "Harbor",
        "e": "⚓",
        "g": 8,
        "why": "Restaurants and bars on a boardwalk along the harbor."
      },
      {
        "name": "Dutch Slope",
        "query": "Dutch Slope Nagasaki",
        "kind": "Historic street",
        "e": "🏘️",
        "g": 8,
        "why": "A stone-paved slope lined with Western-style wooden houses, in the hillside quarter where foreign traders lived after the port opened in 1859. Locals called all Westerners “Dutch” back then, which is where the name comes from."
      }
    ],
    "marshall": [],
    "days": []
  },
  {
    "id": "sapporo",
    "name": "Sapporo",
    "kanji": "札幌",
    "hue": "sky",
    "places": [
      {
        "name": "Nijo Market",
        "query": "Nijo Market Sapporo",
        "kind": "Market",
        "e": "🐟",
        "g": 7,
        "why": "Seafood breakfast: crab and scallop rice bowls.",
        "prac": "Most stalls close early afternoon"
      },
      {
        "name": "Sapporo Beer Museum",
        "query": "Sapporo Beer Museum Sapporo",
        "kind": "Museum",
        "e": "🏛️",
        "g": 5,
        "why": "The red-brick museum at dusk, with a paid tasting flight at the end.",
        "prac": "Free museum"
      },
      {
        "name": "Ramen Shingen",
        "query": "Ramen Shingen Minami 6 jo Sapporo",
        "kind": "Ramen",
        "e": "🍜",
        "g": 0,
        "why": "Great ramen and fried rice, but expect a line.",
        "prac": "The Minami 6-jo branch"
      },
      {
        "name": "Mermaid Coffee Roasters",
        "query": "Mermaid Coffee Roasters Sapporo",
        "kind": "Coffee",
        "e": "☕",
        "g": 1,
        "why": "Good drip coffee where you can sample the different roasts before you order."
      }
    ],
    "marshall": [],
    "days": [
      {
        "name": "Otaru",
        "query": "Otaru Canal Otaru",
        "time": "30 min from Sapporo by JR rapid",
        "line": "A slow walk along the canal; the Snow Light Path festival in early-mid Feb. The festival runs about a week, 5–9pm."
      }
    ]
  }
];

// ── Nathan’s Japan Map (/japan/places) ─────────────────────────────────────

export interface PlacesPick {
  title: string;
  /** Start from this saved neighborhood or station (by its saved name)… */
  anchor?: string;
  /** …or from a whole city. */
  city?: string;
  /** Minutes of walking; 0 = the whole city. */
  cut: 0 | 15 | 20 | 30;
  /** Group index, or -1 for everything. */
  group: number;
  /** A finer kind within the group. */
  kind?: string;
  emoji: string;
  /** The group whose wash the card wears, when it isn't `group`. */
  tint?: number;
}

export const PLACES_PAGE = {
  title: 'Nathan’s Japan Map',
  line: '{places} places we saved in Japan. Pick where you’re starting from and see what’s a nice walk away.',
  /** The back link, by where the map was opened from (?back=, MapBackLink). A
   *  link with no origin, or a shared one, goes to the guide. */
  back: { trip: '‹ Itinerary', guide: '‹ Japan', fav: '‹ Favorites' },
  ideas: 'Ideas to start with',
  startOver: 'Start over',
  startFrom: 'Start from',
  howFar: 'How far',
  whatKind: 'What kind',
  search: 'Search names and notes',
  allMap: 'Open all of this in Google Maps',
  toCome: 'link to come',
  /** The map switcher under the title (MapSwitcher; the other maps are in src/content/maps.ts). */
  switcher: { here: 'Japan', current: '✓ here', hint: 'Others open in Google Maps' },
  /** Kept only when they return at least five places, so a pick never opens onto an empty map. */
  picks: [
    { title: 'Shinjuku after dark', anchor: 'Omoide Yokocho', cut: 15, group: -1, emoji: '🏮', tint: 3 },
    { title: 'Coffee around Shibuya', anchor: 'Shibuya Station', cut: 30, group: 1, emoji: '☕' },
    { title: 'An evening in Gion', anchor: 'Gion', cut: 15, group: -1, emoji: '⛩️', tint: 4 },
    { title: 'Eating around Dotonbori', anchor: 'Dotonbori', cut: 20, group: 0, emoji: '🥢' },
    { title: 'Coffee in Nakazakicho', anchor: 'Nakazakichō Station', cut: 15, group: 1, emoji: '☕' },
    { title: 'Nara Park and the deer', anchor: 'Tōdai-ji', cut: 30, group: -1, emoji: '🦌', tint: 6 },
    { title: 'Around Kushida Shrine', anchor: 'Kushida Shrine', cut: 15, group: -1, emoji: '🥟', tint: 0 },
    { title: 'Ramen in Susukino', anchor: 'Susukino St', cut: 20, group: 0, kind: 'Ramen and noodles', emoji: '🍜' },
  ] as PlacesPick[],
};

// ── Study guide ─────────────────────────────────────────────────────────────

export const GUIDE_PAGE = {
  kanji: '日本語',
  title: 'Japanese study guide',
  line: 'The phrases for a trip, with how to say each one and when to use it. Greetings, restaurants, shopping, hotels, trains and cafés, then numbers and a little grammar. Even a handful of basic phrases makes the trip better: it’s easier to ask for what you need, people appreciate the effort, and you can be polite.',
  hear: 'What you might hear',
  /** The speaker button's label, so each one is told apart: `{phrase}` is the row's romaji. */
  listen: 'Hear {phrase} in Japanese',
  order: { lead: 'Basic order', parts: ['Subject', 'Particle', 'Information', 'Verb'], after: 'The verb almost always comes last.', example: 'Example' },
  particleHead: ['Particle', 'Written', 'Pronounced', 'Use', 'Example'],
};

/** The section strip: section id and its short name. */
export const GUIDE_STRIP: Record<string, string> = {
  greet: 'Greetings', ess: 'Essentials', rest: 'Restaurant', shop: 'Shopping', hotel: 'Hotel',
  train: 'Trains', cafe: 'Cafés', num: 'Numbers', sent: 'Sentences', part: 'Particles',
};

/** A phrase row. `___` in ph/ja is a blank: drawn as a blank, spoken as a pause. */
export interface GuideRow { ph: string; pr?: string; en: string; ja: string; use?: string }
export interface Particle { kana: string; reading: string; use: string; ex: string; exJa: string }
export interface GuideSection {
  id: string;
  title: string;
  hue: Hue;
  count: string;
  rows?: GuideRow[];
  hear?: GuideRow[];
  particles?: Particle[];
}

export const GUIDE_SECTIONS: GuideSection[] = 
[
  {
    "id": "greet",
    "title": "Greetings",
    "hue": "vermilion",
    "count": "4 phrases",
    "rows": [
      {
        "ph": "Konnichiwa",
        "pr": "kon-nee-chee-wah",
        "use": "Standard daytime greeting (late morning → afternoon).",
        "en": "Hello / Good afternoon",
        "ja": "こんにちは"
      },
      {
        "ph": "Ohayō Gozaimasu",
        "pr": "oh-hah-yoh goh-zah-ee-mas",
        "use": "Polite; use just おはよう (Ohayō) for casual situations.",
        "en": "Good morning",
        "ja": "おはようございます"
      },
      {
        "ph": "Konbanwa",
        "pr": "kon-bahn-wah",
        "use": "Evening greeting when you first meet/enter somewhere.",
        "en": "Good evening",
        "ja": "こんばんは"
      },
      {
        "ph": "Oyasumi nasai",
        "pr": "oh-yah-soo-mee nah-sigh",
        "use": "Polite “good night” before sleeping; casual: おやすみ (Oyasumi).",
        "en": "Good night",
        "ja": "おやすみなさい"
      }
    ],
    "hear": [
      {
        "ph": "Irasshaimase",
        "pr": "ee-rah-shy-mah-seh",
        "en": "Welcome! (shops/restaurants)",
        "ja": "いらっしゃいませ"
      }
    ]
  },
  {
    "id": "ess",
    "title": "Essential words and phrases",
    "hue": "indigo",
    "count": "11 phrases",
    "rows": [
      {
        "ph": "Sumimasen",
        "pr": "soo-mee-mah-sen",
        "use": "Use to get attention, squeeze past, or apologize.",
        "en": "Excuse me / Sorry",
        "ja": "すみません"
      },
      {
        "ph": "Arigatō gozaimasu",
        "pr": "ah-ree-gah-toh goh-zah-ee-mas",
        "use": "Polite “thank you” for staff/strangers.",
        "en": "Thank you very much",
        "ja": "ありがとうございます"
      },
      {
        "ph": "Hai",
        "pr": "hi",
        "use": "Polite yes (often used to mean “I hear you / okay”).",
        "en": "Yes",
        "ja": "はい"
      },
      {
        "ph": "Iie",
        "pr": "ee-eh",
        "use": "Polite no (do not use to decline anything, use daijōbu desu instead).",
        "en": "No",
        "ja": "いいえ"
      },
      {
        "ph": "Kore",
        "pr": "koh-reh",
        "use": "Point to something near you: “Kore…”",
        "en": "This (near me)",
        "ja": "これ"
      },
      {
        "ph": "Sore",
        "pr": "soh-reh",
        "use": "Point to something near the other person.",
        "en": "That (near you)",
        "ja": "それ"
      },
      {
        "ph": "Kudasai",
        "pr": "koo-dah-sigh",
        "use": "Attach to the thing you want: “Kore kudasai.”",
        "en": "Please (requesting an item)",
        "ja": "ください"
      },
      {
        "ph": "Onegaishimasu",
        "pr": "oh-neh-guy-shee-mas",
        "use": "Polite “please” for requests (ordering, help, forms).",
        "en": "Please (general favor)",
        "ja": "お願いします"
      },
      {
        "ph": "Daijōbu desu",
        "pr": "dye-joh-bu dess",
        "use": "Polite decline (“I’m good”). You can add a small hand wave.",
        "en": "I’m okay / No thank you",
        "ja": "大丈夫です"
      },
      {
        "ph": "___ wa doko desu ka",
        "pr": "___ wah doh-koh dess kah",
        "use": "Fill the blank: “Toire wa doko desu ka?”",
        "en": "Where is…?",
        "ja": "___はどこですか"
      },
      {
        "ph": "Toire",
        "pr": "toh-ee-reh",
        "use": "Common loanword; easy + very useful.",
        "en": "Restroom",
        "ja": "トイレ"
      }
    ],
    "hear": [
      {
        "ph": "Daijōbu desu ka?",
        "pr": "dye-joh-bu dess kah",
        "en": "Are you okay? / All good?",
        "ja": "大丈夫ですか？"
      },
      {
        "ph": "Dōzo",
        "pr": "doh-zoh",
        "en": "Here you go / Go ahead",
        "ja": "どうぞ"
      }
    ]
  },
  {
    "id": "rest",
    "title": "Restaurant phrases",
    "hue": "ochre",
    "count": "13 phrases",
    "rows": [
      {
        "ph": "Hitori desu",
        "pr": "hee-toh-ree dess",
        "use": "Say when asked the party size.",
        "en": "Table for one",
        "ja": "一人です"
      },
      {
        "ph": "Futari desu",
        "pr": "foo-tah-ree dess",
        "use": "Most common party-size response.",
        "en": "Table for two",
        "ja": "二人です"
      },
      {
        "ph": "Sannin desu",
        "pr": "sahn-neen dess",
        "en": "Table for three",
        "ja": "三人です"
      },
      {
        "ph": "Yonin desu",
        "pr": "yoh-neen dess",
        "en": "Table for four",
        "ja": "四人です"
      },
      {
        "ph": "Kore o onegaishimasu",
        "pr": "koh-reh oh oh-neh-guy-shee-mas",
        "use": "Point at the menu item while saying it.",
        "en": "I’d like to order this",
        "ja": "これをお願いします"
      },
      {
        "ph": "Hitotsu kudasai",
        "pr": "hee-toh-tsu koo-dah-sigh",
        "use": "Generic counter for items (safe default).",
        "en": "One please",
        "ja": "一つください"
      },
      {
        "ph": "Futatsu kudasai",
        "pr": "foo-tah-tsu koo-dah-sigh",
        "en": "Two please",
        "ja": "二つください"
      },
      {
        "ph": "Mittsu kudasai",
        "pr": "meet-tsu koo-dah-sigh",
        "en": "Three please",
        "ja": "三つください"
      },
      {
        "ph": "Yottsu kudasai",
        "pr": "yoht-tsu koo-dah-sigh",
        "en": "Four please",
        "ja": "四つください"
      },
      {
        "ph": "Omizu kudasai",
        "pr": "oh-mee-zoo koo-dah-sigh",
        "use": "Polite; “mizu” = water.",
        "en": "Water, please",
        "ja": "お水ください"
      },
      {
        "ph": "Bīru mō ippai",
        "pr": "bee-roo moh ee-pie",
        "use": "“One more beer.”",
        "en": "Another beer, please",
        "ja": "ビールもう一杯"
      },
      {
        "ph": "Okaikei onegaishimasu",
        "pr": "oh-kai-kay oh-neh-guy-shee-mas",
        "use": "To ask for the bill.",
        "en": "Check, please",
        "ja": "お会計お願いします"
      },
      {
        "ph": "Oishii desu",
        "pr": "oh-ee-shee dess",
        "use": "Easy compliment; people love hearing it.",
        "en": "It’s delicious",
        "ja": "おいしいです"
      }
    ],
    "hear": [
      {
        "ph": "Nan-mei sama desu ka?",
        "pr": "nahn-may sah-mah dess kah",
        "en": "How many people?",
        "ja": "何名様ですか？"
      },
      {
        "ph": "Go-chūmon wa?",
        "pr": "goh-choo-mohn wah",
        "en": "What would you like to order?",
        "ja": "ご注文は？"
      },
      {
        "ph": "Kochira e dōzo",
        "pr": "koh-chee-rah eh doh-zoh",
        "en": "This way, please.",
        "ja": "こちらへどうぞ"
      }
    ]
  },
  {
    "id": "shop",
    "title": "Shopping phrases",
    "hue": "pink",
    "count": "6 phrases",
    "rows": [
      {
        "ph": "Arimasu ka",
        "pr": "ah-ree-mahs kah",
        "use": "Point to item / show a photo, then ask.",
        "en": "Do you have this?",
        "ja": "ありますか"
      },
      {
        "ph": "Ikura desu ka",
        "pr": "ee-koo-rah dess kah",
        "use": "Works for anything with a price.",
        "en": "How much is it?",
        "ja": "いくらですか"
      },
      {
        "ph": "Misete kudasai",
        "pr": "mee-seh-teh koo-dah-sigh",
        "use": "Ask to see a product / color / version.",
        "en": "Please show me",
        "ja": "見せてください"
      },
      {
        "ph": "Shichaku dekimasu ka",
        "pr": "shee-chah-koo deh-kee-mahs kah",
        "use": "Clothes/shoes.",
        "en": "Can I try it on?",
        "ja": "試着できますか"
      },
      {
        "ph": "Kore o kudasai",
        "pr": "koh-reh oh koo-dah-sigh",
        "use": "Use at checkout while pointing.",
        "en": "I’ll take it",
        "ja": "これをください"
      },
      {
        "ph": "Kādo wa tsukaemasu ka",
        "pr": "kah-doh wah tsoo-kai-mahs kah",
        "use": "Helpful in smaller shops.",
        "en": "Credit card OK?",
        "ja": "カードは使えますか"
      }
    ],
    "hear": [
      {
        "ph": "Fukuro wa irimasu ka?",
        "pr": "foo-koo-roh wah ee-ree-mas kah",
        "en": "Do you need a bag?",
        "ja": "袋は要りますか？"
      },
      {
        "ph": "Reji wa kochira desu",
        "pr": "reh-jee wah koh-chee-rah dess",
        "en": "Checkout is here.",
        "ja": "レジはこちらです"
      }
    ]
  },
  {
    "id": "hotel",
    "title": "Hotel and check-in phrases",
    "hue": "teal",
    "count": "12 phrases",
    "rows": [
      {
        "ph": "Yoyaku ga arimasu",
        "pr": "yoh-yah-koo gah ah-ree-mahs",
        "use": "Start here at check-in.",
        "en": "I have a reservation",
        "ja": "予約があります"
      },
      {
        "ph": "Namae wa ___ desu",
        "pr": "nah-mah-eh wah ___ dess",
        "use": "Say your name slowly.",
        "en": "My name is ___",
        "ja": "名前は___です"
      },
      {
        "ph": "Chekku-in onegaishimasu",
        "pr": "chek-koo-in oh-neh-guy-shee-mas",
        "use": "Useful if you’re unsure what to say.",
        "en": "Check-in, please",
        "ja": "チェックインお願いします"
      },
      {
        "ph": "Chekku-auto wa nan-ji desu ka",
        "pr": "chek-koo-out-oh wah nahn-jee dess kah",
        "en": "What time is check-out?",
        "ja": "チェックアウトは何時ですか"
      },
      {
        "ph": "Chōshoku wa nan-ji desu ka",
        "pr": "cho-shoh-koo wah nahn-jee dess kah",
        "en": "What time is breakfast?",
        "ja": "朝食は何時ですか"
      },
      {
        "ph": "Chōshoku wa fukumarete imasu ka",
        "pr": "cho-shoh-koo wah foo-koo-mah-reh-teh ee-mahs kah",
        "en": "Is breakfast included?",
        "ja": "朝食は含まれていますか"
      },
      {
        "ph": "Erebētā wa doko desu ka",
        "pr": "eh-reh-bay-tah wah doh-koh dess kah",
        "use": "Elevators can be tricky to find.",
        "en": "Where is the elevator?",
        "ja": "エレベーターはどこですか"
      },
      {
        "ph": "Waifai no pasuwādo wa nan desu ka",
        "pr": "why-fy no pah-soo-wah-doh wah nahn dess kah",
        "use": "Many hotels hand you a card, but still useful.",
        "en": "Wi‑Fi password?",
        "ja": "Wi‑Fiのパスワードは何ですか"
      },
      {
        "ph": "Randorī wa arimasu ka",
        "pr": "rahn-doh-ree wah ah-ree-mahs kah",
        "en": "Is there laundry?",
        "ja": "ランドリーはありますか"
      },
      {
        "ph": "Nimotsu o okuremasu ka",
        "pr": "nee-moh-tsu oh oh-koo-reh-mahs kah",
        "use": "Luggage forwarding (TA-Q-BIN).",
        "en": "Can you forward my luggage?",
        "ja": "荷物を送れますか"
      },
      {
        "ph": "Nimotsu o azuketai desu",
        "pr": "nee-moh-tsu oh ah-zoo-keh-tie dess",
        "use": "Before check-in / after check-out.",
        "en": "Please store my luggage",
        "ja": "荷物を預けたいです"
      },
      {
        "ph": "Tetsudatte kudasai",
        "pr": "teh-tsu-dah-teh koo-dah-sigh",
        "use": "All-purpose polite request.",
        "en": "Please help me",
        "ja": "手伝ってください"
      }
    ],
    "hear": [
      {
        "ph": "Pasupōto o onegaishimasu",
        "pr": "pah-soo-poh-toh oh oh-neh-guy-shee-mas",
        "en": "Passport, please.",
        "ja": "パスポートをお願いします"
      },
      {
        "ph": "Goshomei onegaishimasu",
        "pr": "goh-shoh-may oh-neh-guy-shee-mas",
        "en": "Please sign.",
        "ja": "ご署名お願いします"
      },
      {
        "ph": "Chōshoku wa ___ desu",
        "pr": "choh-shoh-koo wah ___ dess",
        "en": "Breakfast is ___.",
        "ja": "朝食は___です"
      }
    ]
  },
  {
    "id": "train",
    "title": "Trains and transit",
    "hue": "sky",
    "count": "6 phrases",
    "rows": [
      {
        "ph": "Eki wa doko desu ka",
        "pr": "eh-kee wah doh-koh dess kah",
        "use": "Great for quick directions.",
        "en": "Where is the station?",
        "ja": "駅はどこですか"
      },
      {
        "ph": "Nan-sen desu ka",
        "pr": "nahn-sen dess kah",
        "use": "Useful in big stations with many lines.",
        "en": "Which line?",
        "ja": "何線ですか"
      },
      {
        "ph": "Nan-ban-sen desu ka",
        "pr": "nahn-bahn-sen dess kah",
        "use": "“Platform number?”",
        "en": "Which platform?",
        "ja": "何番線ですか"
      },
      {
        "ph": "Kono densha wa ___ ni ikimasu ka",
        "pr": "koh-no den-shah wah ___ nee ee-kee-mas kah",
        "use": "Confirm you’re on the right train.",
        "en": "This train goes to ___?",
        "ja": "この電車は___に行きますか"
      },
      {
        "ph": "Kippu ichimai kudasai",
        "pr": "kee-poo ee-chee-my koo-dah-sigh",
        "use": "For ticket windows / machines.",
        "en": "One ticket please",
        "ja": "切符一枚ください"
      },
      {
        "ph": "Deguchi wa doko desu ka",
        "pr": "deh-goo-chee wah doh-koh dess kah",
        "use": "Stations have many exits.",
        "en": "Where is the exit?",
        "ja": "出口はどこですか"
      }
    ],
    "hear": [
      {
        "ph": "Tsugi wa ___ desu",
        "pr": "tsoo-gee wah ___ dess",
        "en": "Next stop is ___.",
        "ja": "次は___です"
      },
      {
        "ph": "Norikae desu",
        "pr": "noh-ree-kah-eh dess",
        "en": "Transfer here.",
        "ja": "乗り換えです"
      }
    ]
  },
  {
    "id": "cafe",
    "title": "Cafés and coffee",
    "hue": "coffee",
    "count": "5 phrases",
    "rows": [
      {
        "ph": "Kōhī kudasai",
        "pr": "koh-hee koo-dah-sigh",
        "use": "Simple + effective.",
        "en": "Coffee please",
        "ja": "コーヒーください"
      },
      {
        "ph": "Hotto desu ka, aisu desu ka",
        "pr": "hoht-to dess kah, eye-soo dess kah",
        "use": "Common question at cafés.",
        "en": "Hot or iced?",
        "ja": "ホットですか、アイスですか"
      },
      {
        "ph": "Kore ni shimasu",
        "pr": "koh-reh nee shee-mas",
        "use": "“I’ll go with this.”",
        "en": "I’ll have this",
        "ja": "これにします"
      },
      {
        "ph": "Tennai de",
        "pr": "ten-nye deh",
        "use": "Drink inside.",
        "en": "For here",
        "ja": "店内で"
      },
      {
        "ph": "Mochikaeri de",
        "pr": "moh-chee-kye-ree deh",
        "use": "Takeout / takeaway.",
        "en": "To go",
        "ja": "持ち帰りで"
      }
    ],
    "hear": [
      {
        "ph": "Tennai desu ka?",
        "pr": "ten-nye dess kah",
        "en": "For here?",
        "ja": "店内ですか？"
      },
      {
        "ph": "Omochikaeri desu ka?",
        "pr": "oh-moh-chee-kah-eh-ree dess kah",
        "en": "To go?",
        "ja": "お持ち帰りですか？"
      }
    ]
  },
  {
    "id": "num",
    "title": "Numbers, dates and time",
    "hue": "green",
    "count": "8 phrases",
    "rows": [
      {
        "ph": "Ichi",
        "pr": "ee-chee",
        "use": "Useful for times, floors, tickets.",
        "en": "One",
        "ja": "一"
      },
      {
        "ph": "Ni",
        "pr": "nee",
        "en": "Two",
        "ja": "二"
      },
      {
        "ph": "San",
        "pr": "sahn",
        "en": "Three",
        "ja": "三"
      },
      {
        "ph": "Yon",
        "pr": "yohn",
        "use": "Commonly yon (instead of shi).",
        "en": "Four",
        "ja": "四"
      },
      {
        "ph": "Go",
        "pr": "goh",
        "en": "Five",
        "ja": "五"
      },
      {
        "ph": "Kyō",
        "pr": "kyoh",
        "en": "Today",
        "ja": "今日"
      },
      {
        "ph": "Ashita",
        "pr": "ah-shee-tah",
        "en": "Tomorrow",
        "ja": "明日"
      },
      {
        "ph": "Nan-ji desu ka",
        "pr": "nahn-jee dess kah",
        "en": "What time is it?",
        "ja": "何時ですか"
      }
    ],
    "hear": [
      {
        "ph": "___ ji desu",
        "pr": "___ jee dess",
        "en": "It’s ___ o’clock.",
        "ja": "___時です"
      }
    ]
  },
  {
    "id": "sent",
    "title": "Building sentences",
    "hue": "purple",
    "count": "1 example",
    "rows": [
      {
        "ph": "Watashi wa kōhī o nomimasu.",
        "en": "I drink coffee.",
        "ja": "私はコーヒーを飲みます。"
      }
    ]
  },
  {
    "id": "part",
    "title": "Particles",
    "hue": "slate",
    "count": "5 particles",
    "particles": [
      {
        "kana": "は",
        "reading": "wa",
        "use": "Topic marker (“as for…”)",
        "ex": "Watashi wa ___ desu",
        "exJa": "私は___です"
      },
      {
        "kana": "を",
        "reading": "o",
        "use": "Object marker",
        "ex": "Kore o kudasai",
        "exJa": "これをください"
      },
      {
        "kana": "か",
        "reading": "ka",
        "use": "Question marker",
        "ex": "Ikura desu ka",
        "exJa": "いくらですか"
      },
      {
        "kana": "に",
        "reading": "ni",
        "use": "Destination / time",
        "ex": "Tōkyō ni ikimasu",
        "exJa": "東京に行きます"
      },
      {
        "kana": "で",
        "reading": "de",
        "use": "Location of action",
        "ex": "Tennai de nomimasu",
        "exJa": "店内で飲みます"
      }
    ]
  }
];

/** The last section on the favorites page, built like a city (side band,
 *  kanji, count): favorites that aren't tied to one city. Sumo tours the
 *  country; the late-night chains are everywhere. All three count toward the
 *  favorites total; none is counted per city. */
export const ANYWHERE = {
  id: 'anywhere',
  name: 'Anywhere in Japan',
  tile: 'Anywhere',
  kanji: '全国',
  hue: 'pink' as Hue,
  places: [
    {
      name: 'Sumo', query: 'Sumo Osaka', kind: 'Sport', e: '🏟️', g: 8,
      why: 'A one-of-a-kind experience: the tradition, the quiet intensity, a crowd that’s respectful but excited, and bouts that are just fun to watch.',
      prac: 'Sumo runs six times a year for fifteen days: January, May and September in Tokyo, March in Osaka, July in Nagoya, November in Fukuoka. Check the dates before you book flights.',
    },
  ] as FavPlace[],
  /** Chains open late or around the clock, in a "Day trips"-style block. */
  late: {
    title: 'Late night and early morning',
    line: 'Open when nothing else is.',
    places: [
      {
        name: 'Ichiran', query: 'Ichiran ramen', kind: 'Ramen', e: '🍜', g: 0,
        why: 'Touristy, but still good ramen. Open at all hours, with a lot of them 24 hours, and lots of locations. This was my 3am lunch.',
      },
      {
        name: 'CoCo Ichibanya', query: 'CoCo Ichibanya', kind: 'Curry', e: '🍛', g: 0,
        why: 'A chain curry shop, but super tasty and cheap, and open most of the time depending on the location. My favorite Japanese fast food chain.',
      },
    ] as FavPlace[],
  },
};

/** Every favorites section in page order, for counts and above/below. */
export const FAVORITE_SECTIONS: { id: string; name: string; places: FavPlace[] }[] = [...FAVORITE_CITIES, ANYWHERE];

/** Favorites on the page: the cities (Marshall's included) and "Anywhere in
 *  Japan" (sumo and the late-night chains). Day trips are not counted. */
export function favoriteCount(): number {
  return FAVORITE_CITIES.reduce((n, c) => n + c.places.length + c.marshall.length, 0) + anywhereCount();
}

/** Places in "Anywhere in Japan": sumo plus the late-night chains. */
export function anywhereCount(): number {
  return ANYWHERE.places.length + ANYWHERE.late.places.length;
}
