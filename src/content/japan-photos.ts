// Nathan's photos on the public Japan pages (approved 2026-12-06, from
// ~/Documents/Code/mockups/japan-page-photos-manifest.json). The files are in
// public/japan/photos/: long edge 1600px, JPEG quality 80, metadata stripped.
//
// Photos go only where the page already talks about that place: the city
// tiles on /japan and a favorite whose photo is of that exact place (matched
// by exact name). Never a city photo as a stand-in.
// No photo has Nathan, Dez or family as its subject.

export interface JapanPhoto {
  src: string;
  alt: string;
  /** The file's own size, so the box is known before it loads. */
  w: number;
  h: number;
  /** CSS object-position for the point that must survive the crop. */
  pos?: string;
}

const P = (file: string, alt: string, w: number, h: number, pos?: string): JapanPhoto =>
  ({ src: `/japan/photos/${file}.jpg`, alt, w, h, ...(pos ? { pos } : {}) });

// The castle keep sits in the top 40% of this tall frame: keep the top.
const OSAKA_CASTLE_POS = '50% 12%';

/** The city tiles under "Places we like" on /japan, by city id: a square
 *  photo with nothing over it, the name and count underneath. Positions are
 *  for that square crop. "Anywhere" has none and keeps a blank square. */
export const CITY_PHOTOS: Record<string, JapanPhoto> = {
  tokyo: P('tokyo-tower', 'Tokyo Tower at sunrise', 1067, 1600),
  kyoto: P('kyoto-gion-lanterns', 'A lantern-lit Kyoto street at night in the rain', 1067, 1600),
  osaka: P('osaka-castle', 'Osaka Castle', 1038, 1600, OSAKA_CASTLE_POS),
  nara: P('nara-deer', 'A deer in Nara Park', 1067, 1600),
  // Keep the bottom of the frame so the digger shows.
  hakone: P('hakone-snow-digger', 'Snow on the mountains above Hakone, with a digger in front', 1600, 1067, '58% 100%'),
  // The person sitting in the tree, lower left of center.
  fukuoka: P('fukuoka-castle-blossoms', 'Cherry blossoms through a tree at the castle ruins', 1067, 1600, '40% 78%'),
  nagasaki: P('nagasaki-round-gate', 'A round gate in Nagasaki', 1067, 1600),
  sapporo: P('sapporo-beer-museum', 'The Sapporo Beer Museum at dusk', 1600, 1067),
};

/** Day trips, by exact name. Hiroshima sits under two cities and uses the
 *  same photo in both. Not shown on /japan/favorites for now (2026-12-06):
 *  kept here for when day trips get photos again. */
export const DAY_TRIP_PHOTOS: Record<string, JapanPhoto> = {
  'Kamakura and Enoshima': P('kamakura-great-buddha', 'The Great Buddha at Kamakura', 1067, 1600),
  Kawagoe: P('kawagoe-warehouse', 'A cyclist passing an old rusted warehouse in Kawagoe', 1600, 1067, '52% 50%'),
  Koganei: P('koganei-park-blossoms', 'Cherry blossoms in Koganei Park', 1067, 1600),
  Hiroshima: P('hiroshima-dome', 'The Atomic Bomb Dome across the river', 1067, 1600),
  Dazaifu: P('dazaifu-iris-pond', 'An iris pond and wooden bridges at Dazaifu', 1600, 1067),
  // So a row of day trips is all photos or none (2026-12-06).
  Nara: P('nara-deer', 'A deer in Nara Park', 1067, 1600),
  Osaka: P('osaka-castle', 'Osaka Castle', 1038, 1600, OSAKA_CASTLE_POS),
  // The lantern street reads as a black square at 56px.
  Kyoto: P('iwatayama-monkey', 'A macaque at Iwatayama Monkey Park', 1067, 1600, '50% 72%'),
  Nagasaki: P('nagasaki-round-gate', 'A round gate in Nagasaki', 1067, 1600),
};

/** Favorites (and Marshall's picks) with a photo of that place, by exact
 *  name. Every other favorite stays text only. On /japan/favorites a photo is
 *  shown whole in the city's row on desktop, and in a 4:3 box above its own
 *  row on phones and tablets; `pos` is for that 4:3 box only, checked by eye
 *  against each file (2026-12-06). Landscape files sit centred. */
export const FAVORITE_PHOTOS: Record<string, JapanPhoto> = {
  'NORR Coffee': P('norr-coffee', 'A barista at work, seen through the window of NORR Coffee', 1067, 1600, '50% 20%'),
  'Coffee Camp': P('coffee-camp', 'The counter at Coffee Camp', 1600, 1067, '50% 50%'),
  'Omoide Yokocho': P('omoide-yokocho', 'A man walking through the lantern-lit alley of Omoide Yokocho', 1067, 1600, '50% 30%'),
  'Sapporo Beer Museum': P('sapporo-beer-museum', 'The red-brick Sapporo Beer Museum at dusk', 1600, 1067, '50% 50%'),
  'Edo-Tokyo Open Air Architectural Museum': P('edo-tokyo-museum-house', 'An old wooden house at the Edo-Tokyo Open Air Architectural Museum', 1600, 1067, '50% 50%'),
  'Iwatayama Monkey Park': P('iwatayama-monkey', 'A macaque at Iwatayama Monkey Park', 1067, 1600, '50% 80%'),
  // No 'Gion District': that frame is not Gion (Nathan, 2026-12-06). The
  // Kyoto city tile on /japan keeps it.
  Dotonbori: P('dotonbori-canal', 'The Dotonbori canal at dusk', 1600, 1067, '50% 50%'),
  'Osaka Aquarium Kaiyukan': P('kaiyukan-whale-shark', 'The whale shark at the Osaka Aquarium', 1600, 1067, '50% 50%'),
  // The tower's top is at the very top of this tall frame.
  Shinsekai: P('shinsekai-tsutenkaku', 'Tsutenkaku tower above a Shinsekai street', 1067, 1600, '50% 5%'),
  'Todai-ji': P('todaiji-hall', 'The great hall at Todai-ji', 1600, 1067, '50% 50%'),
  'Nara Park': P('nara-deer', 'A deer in Nara Park', 1067, 1600, '50% 50%'),
  'Fukuoka Castle Ruins': P('fukuoka-castle-blossoms', 'Cherry blossoms through a tree at the castle ruins', 1067, 1600, '40% 78%'),
  'Ohori Park': P('ohori-park-pavilion', 'The red pavilion on the lake at Ohori Park', 1067, 1600, '50% 40%'),
  // One of Marshall's picks; the photo is Nathan's.
  'Ameya Yokocho': P('ameya-yokocho', 'A seafood stall at Ameya Yokocho', 1067, 1600, '50% 40%'),
  // Added with the four new favorites (2026-12-06).
  'Tokyo Tower': P('tokyo-tower', 'Tokyo Tower at sunrise', 1067, 1600, '50% 40%'),
  // The keep sits in the top of this tall frame: keep it whole.
  // The frame through the branches, from his prints (his pick, 2026-12-06).
  'Osaka Castle': P('osaka-castle-branches', 'Osaka Castle through bare branches', 1280, 1600, '50% 38%'),
};

/** A favorite's photo by exact name. Names in japan.ts may carry a no-break
 *  space to keep words together ("Architectural\u00a0Museum"); that is still
 *  the same name, so spaces compare as spaces. */
export function favoritePhoto(name: string): JapanPhoto | undefined {
  return FAVORITE_PHOTOS[name.replace(/\u00a0/g, ' ')];
}

/** One <img> for any of the above: fixed box from the file's own size (CSS
 *  sets the shown aspect), lazy unless `eager`. */
export function photoProps(p: JapanPhoto, eager = false) {
  return {
    src: p.src, alt: p.alt, width: p.w, height: p.h,
    loading: eager ? undefined : ('lazy' as const), decoding: 'async' as const,
    style: p.pos ? { objectPosition: p.pos } : undefined,
  };
}

/** The whole photo at its own shape, for the city's row on /japan/favorites:
 *  no crop, so no object-position. Width and height give the box its shape
 *  before the file loads. */
/** A day trip's photo, by exact name. */
export function dayTripPhoto(name: string): JapanPhoto | undefined {
  return DAY_TRIP_PHOTOS[name.replace(/\u00a0/g, ' ')];
}

export function wholePhotoProps(p: JapanPhoto) {
  return {
    src: p.src, alt: p.alt, width: p.w, height: p.h,
    loading: 'lazy' as const, decoding: 'async' as const,
    // Only matters when the row is capped in height and trims a sliver.
    style: p.pos ? { objectPosition: p.pos } : undefined,
  };
}
