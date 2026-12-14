'use client';

// ─────────────────────────────────────────────────────────────────────────────
// /japan/places: every saved place on a real street map, built for "what's
// near me, or near where I'm going". The logic is the approved mockup's
// (ready-made picks, Start from, How far, kind chips, search, Near me); the
// map is MapLibre over OpenFreeMap vector tiles (no key, no account), loaded
// only here, after the list has rendered.
//
// Map rules (from the owner's review of the mockup's All of Japan view):
// - The country view (below COUNTRY_ZOOM) draws one circle per city from
//   data.cities: the count is that city's places in the list, the spot is the
//   city's median. On a small map, neighbouring cities (Osaka, Kyoto, Nara)
//   would sit on top of each other, so the circles are nudged apart in screen
//   space, with a thin line back to the real spot when one moved far. The
//   name sits beside its circle wherever it fits; a name that would overlap a
//   circle or another name is hidden, never drawn on top, and the circle stays.
//   Places outside any city ("Elsewhere") show as small dots of their own.
// - On a phone (map under 600px) that was still too bunched (Nathan,
//   2026-11-29): there, below GROUP_ZOOM, cities group under the nearest big
//   city, and All of Japan opens on Kyushu to Tokyo without Hokkaido.
// - From city zoom in, MapLibre's own clusters take over.
// - Pins and clusters share one scale (radius 13 to 22, favorites 16).
// - Every fit pads clear of the Near me button and the edges.
// ─────────────────────────────────────────────────────────────────────────────

import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { Map as MlMap, GeoJSONSource, Marker, StyleSpecification, ExpressionSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { KIND_EMOJI, count, num, tie, wash, type PlaceRow, type PlacesData } from '@/lib/japan';
import type { PlacesPick } from '@/content/japan';
import { lockPage, unlockPage } from '@/components/useSheetDismiss';

type Copy = {
  ideas: string; startOver: string; startFrom: string; howFar: string; whatKind: string;
  search: string; allMap: string; toCome: string; ctx: string;
  /** The shared Google My Maps link, or null while it's still to come. */
  allMapUrl: string | null;
};

// "Sights" is three groups at once (g = -2 in the state, kind=sights in the
// address); Near me groups its results by these four.
const SIGHT_KEYS = ['temples', 'museums', 'parks'];
const NEAR_GROUPS: [string, string[]][] = [['Food', ['restaurants']], ['Coffee and tea', ['coffee']], ['Bars', ['bars']], ['Sights', SIGHT_KEYS]];
const GROUP_EMOJI = ['🍽️', '☕', '🥐', '🍺', '⛩️', '🏛️', '🌳', '🛍️', '🏘️'];
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const WALK_M_PER_MIN = 80; // about 3 mph
const COUNTRY_ZOOM = 7.5;  // below this, a cluster is a city: tapping it starts there
// Fit padding: room for a whole cluster circle (radius 22 plus its halo) at
// every edge and for the Near me button on top; on a walk, also for the
// "Starting from" label in the bottom corner. The country view on a wide map
// keeps room on the right for the city names, which sit right of their
// circles when there's space; a phone's 260px map can't spare that, and
// there the names fit as is.
const PAD = { top: 70, bottom: 50, left: 36, right: 36 };
const padAll = (w: number) => (w >= 600 ? { top: 72, bottom: 32, left: 36, right: 100 } : { top: 60, bottom: 44, left: 30, right: 30 });

// ── the phone's country view (map narrower than 600px) ──────────────────────
// Twenty city circles bunch up on a phone, so below GROUP_ZOOM each city
// joins the nearest big city (by straight-line distance, not by region:
// travellers know Osaka, not Kansai) and each big city draws one circle with
// the group's count and its own name. A tap fits the group's cities, which
// then show one by one. All of Japan opens on Kyushu to Tokyo; Hokkaido is a
// pan away. Desktop keeps one circle per city and the whole country.
const GROUP_ZOOM = 5.5; // the phone's first fit lands near 4.5; a fit to Tokyo's cities near 5.9
const BIG_CITIES = ['Tokyo', 'Osaka', 'Kyoto', 'Hiroshima', 'Fukuoka', 'Kanazawa', 'Sapporo', 'Nagoya'];
// Where the nearest big city reads wrong to a traveller: Naoshima is a hair
// nearer Osaka but belongs with the other Seto Inland Sea towns.
const GROUP_OVERRIDE: Record<string, string> = { Naoshima: 'Hiroshima' };
// Osaka and Kyoto as one circle, "Osaka · Kyoto", when two don't fit.
const MERGE_OSAKA_KYOTO = false;
const HOKKAIDO_LAT = 41; // north of this is Hokkaido
const PAD_PHONE_ALL = { top: 50, bottom: 26, left: 20, right: 20 };
// With no places at all, the map shows the whole country ([[w, s], [e, n]]).
const JAPAN_BOX: [[number, number], [number, number]] = [[129.4, 31.0], [145.8, 45.5]];

const START: St = { a: 'japan', pc: 'Tokyo', cut: 30, g: -1, k: null, q: '', sel: -1, me: null, meCity: null, local: false, started: false };
/** A readable, stable id for a place in the address: "Kyoto Station" → "kyoto-station". */
const slugify = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Start from labels (the picker, the fold line and "Starting from" only;
// places.json keeps its names).
const LABEL_FIX: Record<string, string> = {
  'OMOTESANDO CROSSING PARK': 'Omotesando',
  'Akihabara Electric Town': 'Akihabara',
  'Kanda Jinbocho': 'Jimbocho',
  'Nakameguro': 'Naka-Meguro',
  'Shinjuku City': 'Shinjuku',
  'Susukino St': 'Susukino',
  'Higashi Chaya District': 'Higashi Chaya',
  'Nipponbashi Denden Town': 'Den Den Town',
};
// A place name keeps its last two words together (tie(), lib/japan; an
// inline block in japan.css) so a row never ends on one word ("… Design /
// Café"). tie() counts characters, but kana and kanji set about twice as
// wide as Latin letters: they count double here, so a long Japanese word
// isn't pulled down a line on its own ("Cafe クーラーバースポーツカフェ").
const WIDE = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/g;
function tieName(name: string) {
  const pair = name.trim().split(/\s+/).slice(-2).join(' ');
  return pair.replace(WIDE, 'xx').length > 18 ? name : tie(name);
}
function spotLabel(name: string, city: string) {
  if (LABEL_FIX[name]) return LABEL_FIX[name];
  let l = name.replace(/ (Station|Sta\.)$/, '');
  if (l === city) l = name.replace(/ Sta\.$/, ' Station'); // "Kyoto Station" stays, beside "All of Kyoto"
  if (/[A-Z]/.test(l) && l === l.toUpperCase()) l = l.toLowerCase().replace(/(^|[\s-])\p{L}/gu, c => c.toUpperCase());
  // A long name keeps the part a traveller would say: no aside in brackets,
  // no "and …" tail, no "Upper"/"Lower" left from a station name
  // ("Hachimanyama Ropeway Upper Station" → "Hachimanyama Ropeway").
  if (l.length > 22) {
    const short = l.replace(/\s*\([^)]*\)$/, '').replace(/ and .+$/, '').replace(/ (Upper|Lower)$/, '');
    if (short.length >= 4) l = short;
  }
  return l;
}
const SPOT_SHOW = 6; // starting places shown before "All N places"

type AnchorKind = 'all' | 'city' | 'place';
interface Anchor { id: string; label: string; kind: AnchorKind; city?: string; la?: number; lo?: number; n15?: number }
interface St {
  a: string; pc: string; cut: 0 | 15 | 20 | 30; g: number; k: string | null; q: string;
  sel: number; me: [number, number] | null; meCity: string | null; local: boolean; started: boolean;
}
interface Row { r: PlaceRow; i: number; d: number; area: boolean; txt: boolean; kind: boolean; self: boolean }

function dist(la1: number, lo1: number, la2: number, lo2: number) {
  const p = Math.PI / 180, a = Math.sin((la2 - la1) * p / 2), b = Math.sin((lo2 - lo1) * p / 2);
  return 12742000 * Math.asin(Math.sqrt(a * a + Math.cos(la1 * p) * Math.cos(la2 * p) * b * b));
}
const fold = (s: string) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const emo = (r: PlaceRow) => KIND_EMOJI[r[5]] || GROUP_EMOJI[r[4]];
function tokyoHour() {
  try { return +new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Tokyo' }).format(new Date()); }
  catch { return new Date().getHours(); }
}

// ── the basemap, softened ────────────────────────────────────────────────────
// OpenFreeMap's Positron, recoloured to the mockup's paper map: warm land,
// pale water, light green parks, pale lanes; English names; most labels and
// every shield, POI and airport turned off. Place names give way below city
// zoom, where the cluster names take over.
const LAND = '#F5EDDD', WATER = '#D6E8EE', PARK = '#DFEACB', LANE = '#FBF6EC';
function soften(style: StyleSpecification): StyleSpecification {
  const name: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];
  const keep: StyleSpecification['layers'] = [];
  for (const l of style.layers) {
    const id = l.id;
    const L = l as unknown as { paint?: Record<string, unknown>; layout?: Record<string, unknown>; minzoom?: number };
    L.paint = L.paint ?? {};
    if (/shield|airport|aeroway|boundary|label_country|label_state|highway-name-path|waterway_line_label/.test(id)) continue;
    if (id === 'background') L.paint['background-color'] = LAND;
    else if (id === 'water') L.paint['fill-color'] = WATER;
    else if (id === 'waterway') L.paint['line-color'] = '#C9DFE7';
    else if (id === 'park') L.paint['fill-color'] = PARK;
    else if (id === 'landcover_wood') L.paint['fill-color'] = '#E4ECD2';
    else if (/landcover_(ice|glacier)/.test(id)) L.paint['fill-color'] = '#F8F3EA';
    else if (id === 'landuse_residential') L.paint['fill-color'] = '#F1E8D6';
    else if (id === 'building') { L.paint['fill-color'] = '#EEE4D1'; L.paint['fill-outline-color'] = '#E6DBC6'; }
    else if (/casing/.test(id)) L.paint['line-color'] = '#E9DFCB';
    else if (/^(highway|tunnel|road)/.test(id) && l.type === 'line') L.paint['line-color'] = id.includes('motorway') || id.includes('major') ? '#FFFDF8' : LANE;
    else if (/^road_area/.test(id)) L.paint['fill-color'] = LAND;
    else if (/railway/.test(id)) L.paint['line-color'] = /dash/.test(id) ? LANE : '#E3D9C6';
    if (l.type === 'symbol') {
      L.layout = L.layout ?? {};
      if ('text-field' in L.layout) L.layout['text-field'] = name;
      if ('icon-image' in L.layout) L.layout['icon-image'] = '';
      L.paint['text-color'] = /water/.test(id) ? '#6A8996' : '#6B6760';
      L.paint['text-halo-color'] = LAND;
      L.paint['text-halo-width'] = 1.5;
      L.paint['text-halo-blur'] = 0;
      if (/^label_(city|town|village)/.test(id)) L.minzoom = Math.max(L.minzoom ?? 0, COUNTRY_ZOOM);
      if (/highway-name/.test(id)) L.minzoom = Math.max(L.minzoom ?? 0, 15);
    }
    keep.push(l);
  }
  return { ...style, layers: keep };
}

// ── badge images, drawn on demand ────────────────────────────────────────────
// A pin is the list's badge: the group's wash, a ring in its colour, the
// kind's emoji; favorites a size up with a small ★. Drawn to a canvas at 2x
// the first time the map asks for it (setMissingStyleImageResolver).
function pinImage(gi: number, emoji: string, fav: boolean, color: string) {
  const pr = 2, rr = fav ? 16 : 13, size = fav ? 46 : 32;
  const c = document.createElement('canvas');
  c.width = c.height = size * pr;
  const x = c.getContext('2d')!;
  x.scale(pr, pr);
  const cx = size / 2, cy = size / 2;
  x.beginPath(); x.arc(cx, cy + 2, rr + 1.5, 0, Math.PI * 2); x.fillStyle = 'rgba(60,40,20,.13)'; x.fill();
  x.beginPath(); x.arc(cx, cy, rr, 0, Math.PI * 2); x.fillStyle = wash(color); x.fill();
  x.lineWidth = 2; x.strokeStyle = color; x.stroke();
  x.font = `${fav ? 16 : 13}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(emoji, cx, cy + 1);
  if (fav) {
    const sx = cx + rr - 3, sy = cy - rr + 3;
    x.beginPath(); x.arc(sx, sy, 6.5, 0, Math.PI * 2); x.fillStyle = '#9A5B00'; x.fill();
    x.lineWidth = 1.5; x.strokeStyle = '#FFFFFF'; x.stroke();
    x.fillStyle = '#FFFFFF'; x.font = 'bold 8px sans-serif'; x.fillText('★', sx, sy + 0.5);
  }
  void gi;
  return { width: c.width, height: c.height, data: new Uint8Array(x.getImageData(0, 0, c.width, c.height).data.buffer) };
}

/** "Bounds" of a set of points, as [[w, s], [e, n]]. */
function bbox(pts: [number, number][]): [[number, number], [number, number]] {
  let w = 180, s = 90, e = -180, n = -90;
  for (const [la, lo] of pts) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < s) s = la; if (la > n) n = la; }
  // A single point (or a tight pair) still needs a sensible box.
  const minSpan = 0.004;
  if (e - w < minSpan) { const m = (e + w) / 2; w = m - minSpan / 2; e = m + minSpan / 2; }
  if (n - s < minSpan) { const m = (n + s) / 2; s = m - minSpan / 2; n = m + minSpan / 2; }
  return [[w, s], [e, n]];
}

// ── city circles for the country view ────────────────────────────────────────
// One DOM marker per city: a white circle with a ring in its main group's
// colour, a halo, the count inside and the name beside it. layoutCities runs
// on every map move below COUNTRY_ZOOM: it nudges overlapping circles apart in
// screen space (the smaller city moves more), draws a thin line back to the
// real spot when a circle moved further than its own radius, and places each
// name right, left, above or below its circle wherever it overlaps no circle,
// no other name and stays inside the map; otherwise the name is hidden.
interface CityMark {
  city: string; la: number; lo: number; n: number; r: number;
  mk: Marker; el: HTMLDivElement; disc: HTMLButtonElement; cnt: HTMLSpanElement; lab: HTMLSpanElement; lead: HTMLElement; lw: number;
  /** A big city's group circle (phones): the spots of its cities with places. */
  reg?: [number, number][]; regCity?: string;
}
// A phone's map is about 370x260, where Kyoto, Osaka and Nara sit a few
// pixels apart; smaller circles there keep the nudges short.
const cityRadius = (n: number, w: number) => (w < 600 ? Math.min(18, 7.5 + Math.sqrt(n) * 1.2) : Math.min(22, 11 + Math.sqrt(n) * 1.3));

function syncCities(map: MlMap, lib: typeof import('maplibre-gl'), data: PlacesData, shown: Row[], marks: Map<string, CityMark>, onTap: (c: string) => void, groups = false, onGroup: (pts: [number, number][]) => void = () => {}) {
  const count = new Map<string, number[]>();
  for (const x of shown) {
    if (x.r[7] === 'Elsewhere') continue;
    const g = count.get(x.r[7]) ?? data.groups.map(() => 0);
    g[x.r[4]]++;
    count.set(x.r[7], g);
  }
  const make = (key: string, name: string, la: number, lo: number, tap: () => void) => {
    let m = marks.get(key);
    if (!m) {
      const el = document.createElement('div');
      el.className = 'jp-city';
      const lead = document.createElement('i'); lead.className = 'lead';
      const disc = document.createElement('button'); disc.type = 'button'; disc.className = 'disc';
      const cnt = document.createElement('span'); disc.appendChild(cnt);
      const lab = document.createElement('span'); lab.className = 'nm'; lab.textContent = name; lab.setAttribute('aria-hidden', 'true');
      disc.addEventListener('click', e => { e.stopPropagation(); tap(); });
      el.append(lead, disc, lab);
      m = { city: name, la, lo, n: 0, r: 0, mk: new lib.Marker({ element: el, anchor: 'center' }).setLngLat([lo, la]).addTo(map), el, disc, cnt, lab, lead, lw: 0 };
      marks.set(key, m);
    }
    return m;
  };
  const paint = (m: CityMark, g: number[] | undefined, n: number) => {
    if (g) {
      let gi = 0; g.forEach((v, i) => { if (v > g[gi]) gi = i; });
      const c = data.groups[gi][2];
      m.disc.style.setProperty('--c', c);
      m.disc.style.setProperty('--h', wash(c));
    }
    m.cnt.textContent = String(n);
    m.disc.setAttribute('aria-label', `${m.city}, ${n} ${n === 1 ? 'place' : 'places'}`);
    // Bigger cities underneath, so a small one nudged onto it stays tappable.
    m.el.style.zIndex = String(1000 - Math.min(n, 999));
  };
  const live: { city: string; la: number; lo: number; n: number; g: number[] }[] = [];
  data.cities.forEach(([city, [la, lo]]) => {
    if (city === 'Elsewhere') return;
    const g = count.get(city);
    const n = g ? g.reduce((a, b) => a + b, 0) : 0;
    const m = make(city, city, la, lo, () => onTap(city));
    if (g && n) live.push({ city, la, lo, n, g });
    m.n = n; m.la = la; m.lo = lo;
    m.mk.setLngLat([lo, la]);
    paint(m, g, n);
  });
  // Groups: every city with places joins the nearest big city that has some.
  const regs = new Map<string, { g: number[]; n: number; la: number; lo: number; pts: [number, number][]; cities: string[] }>();
  const bigs = live.filter(c => BIG_CITIES.includes(c.city));
  if (groups && bigs.length) {
    for (const c of live) {
      let home = bigs.find(b => b.city === GROUP_OVERRIDE[c.city]), best = Infinity;
      if (!home) for (const b of bigs) { const d = dist(c.la, c.lo, b.la, b.lo); if (d < best) { best = d; home = b; } }
      if (!home) continue;
      let key = home.city, la = home.la, lo = home.lo;
      if (MERGE_OSAKA_KYOTO && (key === 'Osaka' || key === 'Kyoto')) {
        const o = bigs.find(b => b.city === 'Osaka'), k = bigs.find(b => b.city === 'Kyoto');
        if (o && k) { key = 'Osaka · Kyoto'; la = (o.la + k.la) / 2; lo = (o.lo + k.lo) / 2; }
      }
      const R = regs.get(key) ?? { g: data.groups.map(() => 0), n: 0, la, lo, pts: [], cities: [] };
      c.g.forEach((v, i) => { R.g[i] += v; });
      R.n += c.n; R.pts.push([c.la, c.lo]); R.cities.push(c.city);
      regs.set(key, R);
    }
  }
  for (const m of marks.values()) if (m.reg) m.n = 0;
  regs.forEach((R, name) => {
    const { la, lo } = R;
    const m = make('R:' + name, name, la, lo, () => {
      const cur = marks.get('R:' + name)!;
      if (cur.reg && cur.reg.length > 1) onGroup(cur.reg);
      else if (cur.regCity) onTap(cur.regCity);
    });
    m.reg = R.pts; m.n = R.n; m.la = la; m.lo = lo;
    m.mk.setLngLat([lo, la]);
    paint(m, R.g, R.n);
    m.regCity = R.cities[0];
  });
}

function layoutCities(map: MlMap, marks: Map<string, CityMark>) {
  const z = map.getZoom();
  const show = z < COUNTRY_ZOOM;
  const box = map.getContainer(), W = box.clientWidth, H = box.clientHeight;
  const phone = W < 600;
  const regOn = phone && z < GROUP_ZOOM;
  const live = (m: CityMark) => m.n > 0 && (m.reg ? regOn : !regOn);
  // Under the groups, the loose "Elsewhere" dots wait for the city view too.
  {
    const v = show && regOn ? 'none' : 'visible';
    for (const id of ['elsew-dot', 'elsew-hit']) if (map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== v) map.setLayoutProperty(id, 'visibility', v);
  }
  const all = [...marks.values()];
  for (const m of all) m.el.style.display = show && live(m) ? '' : 'none';
  if (!show) return;
  const vis = all.filter(live).sort((a, b) => b.n - a.n);
  for (const m of vis) {
    const r = cityRadius(m.n, W);
    if (r !== m.r) { m.r = r; m.disc.style.width = m.disc.style.height = `${r * 2}px`; m.disc.classList.toggle('sm', r < 11); }
  }
  const P = vis.map(m => { const p = map.project([m.lo, m.la]); return { m, x0: p.x, y0: p.y, x: p.x, y: p.y }; });
  const GAP = W < 600 ? 3 : 4, EDGE = 4;
  for (let it = 0; it < 120; it++) {
    const pull = it < 90 ? 0.04 : 0;
    for (const p of P) { p.x += (p.x0 - p.x) * pull; p.y += (p.y0 - p.y) * pull; }
    for (let i = 0; i < P.length; i++) {
      for (let j = i + 1; j < P.length; j++) {
        const a = P[i], b = P[j];
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        const min = a.m.r + b.m.r + GAP;
        if (d >= min) continue;
        if (d < 0.01) { dx = 0.7; dy = 0.7; d = 1; }
        const wa = (b.m.r * b.m.r) / (a.m.r * a.m.r + b.m.r * b.m.r); // the smaller one moves more
        const push = min - d;
        a.x -= dx / d * push * wa; a.y -= dy / d * push * wa;
        b.x += dx / d * push * (1 - wa); b.y += dy / d * push * (1 - wa);
      }
    }
    for (const p of P) {
      // Only hold circles inside the map when their spot is inside it.
      if (p.x0 > 0 && p.x0 < W) p.x = Math.max(p.m.r + EDGE, Math.min(W - p.m.r - EDGE, p.x));
      if (p.y0 > 0 && p.y0 < H) p.y = Math.max(p.m.r + EDGE, Math.min(H - p.m.r - EDGE, p.y));
    }
  }
  // Keep names off the Near me button too.
  const nb = box.parentElement?.querySelector<HTMLElement>('.near-me');
  const bb = box.getBoundingClientRect();
  const rects: [number, number, number, number][] = [];
  if (nb) { const r = nb.getBoundingClientRect(); rects.push([r.left - bb.left, r.top - bb.top, r.right - bb.left, r.bottom - bb.top]); }
  const hitsCircle = (x1: number, y1: number, x2: number, y2: number) => P.some(q => {
    const cx = Math.max(x1, Math.min(q.x, x2)), cy = Math.max(y1, Math.min(q.y, y2));
    return Math.hypot(q.x - cx, q.y - cy) < q.m.r + 3;
  });
  const hitsRect = (x1: number, y1: number, x2: number, y2: number) => rects.some(([a, b, c, d]) => x1 < c && x2 > a && y1 < d && y2 > b);
  for (const p of P) {
    const m = p.m, dx = p.x - p.x0, dy = p.y - p.y0, len = Math.hypot(dx, dy);
    m.mk.setOffset([dx, dy]);
    if (len > m.r + 4) {
      m.lead.style.display = '';
      m.lead.style.width = `${len}px`;
      m.lead.style.transform = `rotate(${Math.atan2(-dy, -dx)}rad)`;
    } else m.lead.style.display = 'none';
    if (!m.lw) { m.lab.style.visibility = 'hidden'; m.lab.style.display = ''; m.lw = m.lab.offsetWidth; }
    const w = m.lw, h = 18, r = m.r;
    const o = r * 0.75; // the diagonal spots, just off the circle
    const spots: [number, number][] = [
      [p.x + r + 4, p.y - h / 2], [p.x - r - 4 - w, p.y - h / 2], [p.x - w / 2, p.y - r - 4 - h], [p.x - w / 2, p.y + r + 4],
      [p.x + o + 4, p.y - o - 2 - h], [p.x + o + 4, p.y + o + 2], [p.x - o - 4 - w, p.y - o - 2 - h], [p.x - o - 4 - w, p.y + o + 2],
    ];
    const fit = spots.find(([x, y]) => x >= 2 && y >= 2 && x + w <= W - 2 && y + h <= H - 2 && !hitsCircle(x, y, x + w, y + h) && !hitsRect(x, y, x + w, y + h));
    if (fit) {
      rects.push([fit[0], fit[1], fit[0] + w, fit[1] + h]);
      m.lab.style.display = '';
      m.lab.style.visibility = '';
      m.lab.style.transform = `translate(${fit[0] - p.x}px, ${fit[1] - p.y}px)`;
    } else m.lab.style.display = 'none';
  }
}

type RowMode = 'walk' | 'all' | '';
/** One row of the list. Memoized: selecting a row re-renders that row and the
 *  one it left, not all of them (2,000 at the far end). */
const PlaceItem = memo(function PlaceItem({ x, sel, mode, city, color, bg, onOpen }: {
  x: Row; sel: boolean; mode: RowMode; city?: string; color?: string; bg?: string; onOpen: (i: number) => void;
}) {
  const r = x.r, m = Math.round(x.d / WALK_M_PER_MIN);
  let pill = '';
  if (mode === 'walk') pill = m < 1 ? 'right here' : m <= 90 ? `${m} min walk` : `${(x.d / 1609).toFixed(1)} mi`;
  else if (mode === 'all') pill = r[7] === 'Elsewhere' ? 'elsewhere' : r[7];
  return (
    <li data-i={x.i} className={sel ? 'sel' : undefined}>
      <button type="button" className="row" aria-haspopup="dialog" onClick={() => onOpen(x.i)}>
        <span className="bd" style={{ '--c': color, background: bg } as React.CSSProperties} aria-hidden="true">{emo(r)}</span>
        <span className="nm">{r[8] ? <span className="st" aria-label="One of our favorites">★ </span> : null}{tieName(r[0])}</span>
        {pill && <span className="walk">{pill}</span>}
        <span className="kd">{r[5]}{mode === 'walk' && r[7] !== city && r[7] !== 'Elsewhere' ? ` · ${r[7]}` : ''}</span>
        {r[6] && <span className="nt">{r[6]}</span>}
      </button>
    </li>
  );
});

export function PlacesApp({ picks: pickDefs, copy, src = '/japan/places.json' }: { picks: PlacesPick[]; copy: Copy; src?: string }) {
  const [data, setData] = useState<PlacesData | null>(null);
  const [st, setSt] = useState<St>(START);
  const [msg, setMsg] = useState('');
  const [zoomed, setZoomed] = useState(false);
  const [mh, setMh] = useState(260);
  const [allSpots, setAllSpots] = useState(false); // E1: the grid shows every starting place
  const [open, setOpen] = useState(false); // A1: the folded controls, opened by "Change"
  // Arriving on ?from=me: no list until the phone says where it is (or can't).
  const [finding, setFinding] = useState(false);
  const findCold = useRef(false);
  // The location timed out or wasn't available (not refused): offer to ask again.
  const [retry, setRetry] = useState(false);

  useEffect(() => {
    let gone = false;
    fetch(src).then(r => r.json()).then(j => { if (!gone) setData(j); }).catch(() => {});
    return () => { gone = true; };
  }, []);

  const PL = useMemo(() => data?.places ?? [], [data]);
  const PG = useMemo(() => data?.groups ?? [], [data]);
  const WASH = useMemo(() => PG.map(g => wash(g[2])), [PG]);
  const CITIES = useMemo<Anchor[]>(() => (data?.cities ?? []).map(([c, [la, lo]]) => ({ id: 'c:' + c, label: c, kind: 'city', city: c, la, lo })), [data]);
  // Neighborhoods and stations, one per label in a city: where two end up
  // with the same label (Kanda Jinbocho, Jimbocho Station) the Neighborhood
  // row stays and the other's address goes to it (SPOT_ALIAS).
  const [SPOTS, SPOT_ALIAS] = useMemo(() => {
    const keep = new Map<string, number>(), alias: Record<string, string> = {};
    PL.forEach((r, i) => {
      if (r[5] !== 'Neighborhood' && r[5] !== 'Station') return;
      const key = r[7] + '|' + spotLabel(r[0], r[7]), j = keep.get(key);
      if (j === undefined) { keep.set(key, i); return; }
      const win = PL[j][5] !== 'Neighborhood' && r[5] === 'Neighborhood' ? i : j;
      alias['p:' + (win === i ? j : i)] = 'p:' + win;
      keep.set(key, win);
    });
    const out: Anchor[] = [];
    keep.forEach(i => {
      const r = PL[i];
      // How many saved places sit within a 15 minute walk: the six busiest show first.
      const n15 = PL.reduce((n, x, k) => n + (k !== i && x[5] !== 'Neighborhood' && x[5] !== 'Station' && dist(r[1], r[2], x[1], x[2]) <= 15 * WALK_M_PER_MIN ? 1 : 0), 0);
      out.push({ id: 'p:' + i, label: spotLabel(r[0], r[7]), kind: 'place', city: r[7], la: r[1], lo: r[2], n15 });
    });
    return [out.sort((a, b) => a.label.localeCompare(b.label)), alias] as const;
  }, [PL]);
  const cityCounts = useMemo(() => {
    const c: Record<string, number> = {};
    PL.forEach(r => { c[r[7]] = (c[r[7]] || 0) + 1; });
    return c;
  }, [PL]);

  const byId = useCallback((id: string): Anchor | undefined => {
    if (id === 'japan') return { id: 'japan', label: 'Japan', kind: 'all' };
    const hit = CITIES.find(a => a.id === id) ?? SPOTS.find(a => a.id === id);
    if (hit) return hit;
    // Any place can be a start ("Walk from here").
    const m = /^p:(\d+)$/.exec(id), r = m ? PL[+m[1]] : undefined;
    return r ? { id, label: r[0], kind: 'place', city: r[7], la: r[1], lo: r[2] } : undefined;
  }, [CITIES, SPOTS, PL]);
  const sightIdx = useMemo(() => SIGHT_KEYS.map(k => PG.findIndex(g => g[0] === k)).filter(i => i >= 0), [PG]);
  // By saved name; a respelling (Todai-ji → Tōdai-ji) still finds it.
  const byName = useCallback((n: string) => {
    let i = PL.findIndex(r => r[0] === n);
    if (i < 0) { const f = fold(n); i = PL.findIndex(r => fold(r[0]) === f); }
    return i < 0 ? null : 'p:' + i;
  }, [PL]);

  const anchorOf = useCallback((s: St): Anchor => {
    if (s.a === 'me' && s.me) return { id: 'me', label: 'you', kind: 'place', la: s.me[0], lo: s.me[1], city: s.meCity ?? undefined };
    return byId(s.a) ?? { id: 'japan', label: 'Japan', kind: 'all' };
  }, [byId]);

  const rowsFor = useCallback((s: Pick<St, 'a' | 'cut' | 'g' | 'k' | 'q'> & Partial<St>): Row[] => {
    const A = anchorOf({ ...START, ...s } as St);
    const q = fold(s.q || '');
    return PL.map((r, i) => {
      const d = A.kind === 'all' ? 0 : dist(A.la!, A.lo!, r[1], r[2]);
      const area = A.kind === 'all' ? true
        : s.cut === 0 ? (A.city && A.city !== 'Elsewhere' ? r[7] === A.city : d <= 10000)
        : d <= s.cut * WALK_M_PER_MIN;
      const txt = !q || fold(r[0]).includes(q) || fold(r[5]).includes(q) || fold(r[6]).includes(q) || fold(r[7]).includes(q);
      const kind = (s.g === -1 || r[4] === s.g || (s.g === -2 && sightIdx.includes(r[4]))) && (!s.k || r[5] === s.k);
      return { r, i, d, area, txt, kind, self: A.kind === 'place' && d < 1 };
    });
  }, [PL, anchorOf, sightIdx]);

  const pickState = useCallback((p: PlacesPick) => ({
    a: p.city ? 'c:' + p.city : (p.anchor ? byName(p.anchor) : null), cut: p.cut, g: p.group, k: p.kind ?? null, q: '',
  }), [byName]);
  const picks = useMemo(() => {
    if (!PL.length) return [];
    return pickDefs.map(p => {
      const s = pickState(p);
      const n = s.a ? rowsFor(s as St).filter(x => x.area && x.txt && x.kind && !x.self).length : 0;
      const city = p.city ?? (s.a ? byId(s.a)?.city : undefined);
      return { p, n, city: city && city !== 'Elsewhere' ? city : '' };
    }).filter(x => x.n >= 5).slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [PL, pickDefs]);

  const A = anchorOf(st);
  // The list follows the search a beat behind the typing (the box itself
  // updates at once), and only the fields that change it recompute it, so
  // hovering a row (which selects it) doesn't rebuild 2,000 rows.
  const dq = useDeferredValue(st.q);
  const query = useMemo(() => ({ a: st.a, cut: st.cut, g: st.g, k: st.k, q: dq, me: st.me, meCity: st.meCity }),
    [st.a, st.cut, st.g, st.k, dq, st.me, st.meCity]);
  const rows = useMemo(() => rowsFor(query), [rowsFor, query]);
  const area = useMemo(() => rows.filter(x => x.area && x.txt && !x.self), [rows]);
  const shown = useMemo(() => {
    const s = rows.filter(x => x.area && x.txt && x.kind && !x.self);
    if (A.kind === 'all' || A.kind === 'city') s.sort((a, b) => (b.r[8] - a.r[8]) || (A.kind === 'all' ? a.r[7].localeCompare(b.r[7]) : 0) || a.r[0].localeCompare(b.r[0]));
    else s.sort((a, b) => a.d - b.d);
    return s;
  }, [rows, A.kind]);

  // ── heading, in a sentence ──
  const kindName = st.k || (st.g === -2 ? 'Sights' : st.g >= 0 && PG[st.g] ? PG[st.g][1] : null);
  let heading: string;
  {
    const from = A.id === 'me' ? 'you' : A.label;
    if (A.kind === 'all') heading = kindName ? `${kindName} all over Japan` : 'All over Japan';
    else if (st.cut === 0 && A.city && A.city !== 'Elsewhere') heading = kindName ? `${kindName} all over ${A.city}` : (A.kind === 'city' ? `All over ${A.city}` : `All over ${A.city}, starting from ${from}`);
    else if (st.cut === 0) heading = `${kindName ? `${kindName} within` : 'Within'} 6 miles of ${from}`;
    else {
      const where = st.cut === 30 ? `a 30 minute wander from ${from}` : `a ${st.cut} minute walk from ${from}`;
      heading = kindName ? `${kindName} within ${where}` : where.charAt(0).toUpperCase() + where.slice(1);
    }
    if (dq) heading += `, matching “${dq}”`;
    heading += `: ${count(shown.length, 'place')}`;
  }
  const walking = A.kind === 'place';
  const note = walking ? 'Walking times are rough: straight lines at an easy pace.'
    : A.kind === 'all' ? '★ marks one of our favorites.' : 'Favorites first. Pick a neighborhood or station to see walking times.';

  // ── state changes ──
  const go = useCallback((patch: Partial<St>) => { setZoomed(false); setSt(s => ({ ...s, ...patch, sel: -1 })); }, []);
  const setAnchor = useCallback((id: string, extra: Partial<St> = {}) => {
    const a = id === 'me' ? null : byId(id);
    setZoomed(false);
    setSt(s => {
      const base = { ...s, ...extra, started: true, local: id === 'me', sel: -1 };
      if (a && a.kind === 'city') return { ...base, a: id, pc: a.city!, cut: 0 };
      if (a && a.kind === 'place') return { ...base, a: id, pc: a.city!, cut: base.cut || 15 };
      return { ...base, a: id };
    });
  }, [byId]);

  const scroller = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const lhRef = useRef<HTMLParagraphElement>(null);

  /** `cold`: the page opened on ?from=me, so it shows "Finding where you are…"
   *  instead of the all-of-Japan list while it waits. */
  function nearMe(done?: () => void, cold = false) {
    setMsg('');
    setRetry(false);
    findCold.current = cold;
    if (cold) setFinding(true);
    const end = () => { setFinding(false); done?.(); };
    if (!navigator.geolocation) { setMsg('This browser can’t share your location.'); end(); return; }
    navigator.geolocation.getCurrentPosition(pos => {
      end();
      const la = pos.coords.latitude, lo = pos.coords.longitude;
      let best: { d: number; c: string } | null = null;
      for (const r of PL) { const d = dist(la, lo, r[1], r[2]); if (!best || d < best.d) best = { d, c: r[7] }; }
      if (!best || best.d > 20000) { setMsg('You’re not near any of these yet. This works once you’re in Japan.'); return; }
      const city = best.c;
      setZoomed(false);
      setSt(s => ({ ...s, me: [la, lo], meCity: city, pc: city, cut: s.cut || 15, a: 'me', started: true, local: true, sel: -1 }));
    }, err => {
      end();
      // Refused is one thing; a timeout or no fix is another, worth a retry.
      if (err.code === err.PERMISSION_DENIED) { setMsg('Location is off, so pick a place to start from instead.'); return; }
      setMsg('Couldn’t find where you are.');
      setRetry(true);
    }, { timeout: 10000 });
  }

  // ── where you were, in the address ────────────────────────────────────────
  // The choice is mirrored into the query string with replaceState, so a tab
  // iOS reloads (coming back from Google Maps) opens on the same list:
  //   ?from=c:Kyoto | p:<place slug> | me | japan  &walk=15|30|0
  //   &kind=<group key> &sub=<kind> &q=<search> &towns=1  (&back= is kept as is)
  // Places go by a slug of their name, never an array index, and "me" never
  // stores where you are (the page asks for your location again). The plain
  // /japan/places, before any choice, is the ideas view.
  const slugs = useMemo(() => {
    const seen = new Map<string, number>();
    return PL.map(r => { const b = slugify(r[0]) || 'place'; const n = (seen.get(b) ?? 0) + 1; seen.set(b, n); return n > 1 ? `${b}-${n}` : b; });
  }, [PL]);
  const restored = useRef(false);
  const restoredAt = useRef(0);
  const holdUrl = useRef(true); // don't write the address until it has been read
  useEffect(() => {
    if (!data || restored.current) return;
    restored.current = true;
    restoredAt.current = performance.now();
    const p = new URLSearchParams(window.location.search);
    const from = p.get('from');
    if (!from) { holdUrl.current = false; return; }
    let g = p.get('kind') === 'sights' ? -2 : PG.findIndex(x => x[0] === p.get('kind'));
    const sub = p.get('sub');
    if (sub && g < 0) { const r = PL.find(x => x[5] === sub); if (r) g = r[4]; }
    const k = sub && g >= 0 && PL.some(x => x[4] === g && x[5] === sub) ? sub : null;
    const w = p.get('walk'), cut = (w === '0' ? 0 : w === '30' ? 30 : w === '20' ? 20 : 15) as St['cut'];
    const base = { g, k, q: p.get('q') ?? '', started: true, sel: -1 };
    if (from === 'me') {
      setSt(s => ({ ...s, ...base, cut: cut || 15 }));
      nearMe(() => { holdUrl.current = false; }, true);
      return;
    }
    holdUrl.current = false;
    if (from.startsWith('c:') && byId(from)) { const a = byId(from)!; setSt(s => ({ ...s, ...base, a: from, pc: a.city!, cut: 0, local: false })); return; }
    if (from.startsWith('p:')) {
      const i = slugs.indexOf(from.slice(2)), a = i >= 0 ? byId(SPOT_ALIAS['p:' + i] ?? 'p:' + i) : undefined;
      if (a) { setSt(s => ({ ...s, ...base, a: a.id, pc: a.city!, cut, local: false })); return; }
    }
    setSt(s => ({ ...s, ...base, a: 'japan', pc: p.get('towns') === '1' ? 'Elsewhere' : s.pc }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  useEffect(() => {
    if (!data || holdUrl.current) return;
    const p: string[] = [];
    if (st.started) {
      const from = st.a.startsWith('p:') ? 'p:' + slugs[+st.a.slice(2)] : st.a;
      p.push('from=' + encodeURIComponent(from).replace('%3A', ':'));
      if (st.a === 'me' || st.a.startsWith('p:')) p.push('walk=' + st.cut);
      if (st.g === -2) p.push('kind=sights');
      else if (st.g >= 0 && PG[st.g]) p.push('kind=' + encodeURIComponent(PG[st.g][0]));
      if (st.k) p.push('sub=' + encodeURIComponent(st.k));
      if (st.q) p.push('q=' + encodeURIComponent(st.q));
      if (st.pc === 'Elsewhere' && !st.a.startsWith('p:')) p.push('towns=1');
    }
    // Where the back link goes (?back=, MapBackLink) is not a choice made
    // here: it rides along untouched, so a reload or a new filter keeps it.
    const back = new URLSearchParams(window.location.search).get('back');
    if (back) p.push('back=' + encodeURIComponent(back));
    // Dev only: keep the break-ui ?data= switch (src/lib/japan-data.ts).
    if (process.env.NODE_ENV === 'development') { const d = new URLSearchParams(window.location.search).get('data'); if (d) p.push('data=' + encodeURIComponent(d)); }
    const next = window.location.pathname + (p.length ? '?' + p.join('&') : '') + window.location.hash;
    if (next !== window.location.pathname + window.location.search + window.location.hash) window.history.replaceState(window.history.state, '', next);
  }, [st, data, slugs, PG]);


  // ── the map ───────────────────────────────────────────────────────────────
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const libRef = useRef<typeof import('maplibre-gl') | null>(null);
  const [ready, setReady] = useState(false);
  const [fitNonce, setFitNonce] = useState(0);
  const userMoved = useRef(false);
  const instantFit = useRef(false);
  const startMarker = useRef<Marker | null>(null);
  const tagMarker = useRef<Marker | null>(null);
  const clickRef = useRef<{ cluster: (f: GeoJSON.Feature, src: string) => void; pin: (i: number) => void; city: (c: string) => void; group: (pts: [number, number][]) => void }>({ cluster: () => {}, pin: () => {}, city: () => {}, group: () => {} });
  const layoutRef = useRef<() => void>(() => {});
  const cityMk = useRef<Map<string, CityMark>>(new Map());

  useEffect(() => {
    if (!data || !mapEl.current || mapRef.current) return;
    let gone = false;
    (async () => {
      const [lib, style] = await Promise.all([
        import('maplibre-gl'),
        fetch(STYLE_URL).then(r => r.json() as Promise<StyleSpecification>),
      ]);
      if (gone || !mapEl.current) return;
      libRef.current = lib;
      lib.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);
      const phone0 = mapEl.current.clientWidth < 600;
      const pts0 = data.places.filter(p => !phone0 || p[1] < HOKKAIDO_LAT).map(p => [p[1], p[2]] as [number, number]);
      const all = pts0.length ? bbox(pts0) : JAPAN_BOX;
      const map = new lib.Map({
        container: mapEl.current,
        style: soften(style),
        bounds: all,
        fitBoundsOptions: { padding: phone0 ? PAD_PHONE_ALL : padAll(mapEl.current.clientWidth) },
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxZoom: 18,
      });
      map.touchZoomRotate.disableRotation();
      for (const ev of ['dragstart', 'zoomstart'] as const) {
        map.on(ev, e => { if ((e as { originalEvent?: Event }).originalEvent) userMoved.current = true; });
      }
      mapRef.current = map;
      // The compact attribution opens itself on load; start it folded to its (i).
      map.once('load', () => {
        mapEl.current?.querySelectorAll('.maplibregl-compact-show').forEach(el => el.classList.remove('maplibregl-compact-show'));
      });

      map.on('error', e => console.warn('map:', e.error?.message));
      map.setMissingStyleImageResolver(id => {
        const m = /^pin\|(\d+)\|(.+)\|([01])$/.exec(id);
        if (m) {
          const gi = +m[1];
          map.addImage(id, pinImage(gi, m[2], m[3] === '1', data.groups[gi][2]), { pixelRatio: 2 });
        } else if (id === 'cbox') {
          map.addImage('cbox', { width: 2, height: 2, data: new Uint8Array(16) }, { pixelRatio: 1 });
        }
      });

      map.once('style.load', () => { // not 'load', which waits for every basemap tile
        const groups = data.groups;
        const clusterProperties: Record<string, unknown> = { fav: ['+', ['get', 'fav']] };
        groups.forEach((_, gi) => { clusterProperties['g' + gi] = ['+', ['case', ['==', ['get', 'g'], gi], 1, 0]]; });
        const argmax = (keys: string[], vals: unknown[], none: unknown): ExpressionSpecification => {
          const out: unknown[] = ['case'];
          keys.forEach((k, i) => {
            out.push(['all', ['>', ['get', k], 0], ...keys.filter((_, j) => j !== i).map(o => ['>=', ['get', k], ['get', o]])], vals[i]);
          });
          out.push(none);
          return out as ExpressionSpecification;
        };
        const gKeys = groups.map((_, i) => 'g' + i);
        const ringColor = argmax(gKeys, groups.map(g => g[2]), '#55637F');
        const haloColor = argmax(gKeys, groups.map(g => wash(g[2])), '#E8ECF3');
        const rad: ExpressionSpecification = ['min', 22, ['+', 14, ['/', ['get', 'point_count'], 2]]];

        // From city zoom in, MapLibre's clusters; below it, the city circles
        // (DOM markers, see layoutCities) and the "Elsewhere" dots.
        const empty = { type: 'FeatureCollection' as const, features: [] };
        map.addSource('elsew', { type: 'geojson', data: empty });
        map.addSource('pl', { type: 'geojson', data: empty, cluster: true, clusterRadius: 32, clusterMaxZoom: 15, clusterProperties: clusterProperties as never });
        map.addSource('faint', { type: 'geojson', data: empty });
        map.addSource('start', { type: 'geojson', data: empty });
        map.addSource('selp', { type: 'geojson', data: empty });
        const SRC = [['pl', { minzoom: COUNTRY_ZOOM }]] as const;
        const isClu: ExpressionSpecification = ['has', 'point_count'];

        map.addLayer({ id: 'glow', type: 'circle', source: 'start', paint: { 'circle-color': '#8CC9A0', 'circle-opacity': 0.42, 'circle-blur': 0.55, 'circle-radius': 0 } });
        map.addLayer({ id: 'faint', type: 'circle', source: 'faint', paint: { 'circle-radius': 3.5, 'circle-color': ['get', 'color'], 'circle-opacity': 0.28 } });
        for (const [src, z] of SRC) {
          map.addLayer({ id: `clu-halo-${src}`, type: 'circle', source: src, ...z, filter: isClu, paint: { 'circle-radius': ['+', rad, 4], 'circle-color': haloColor, 'circle-opacity': 0.8 } });
          map.addLayer({ id: `clu-${src}`, type: 'circle', source: src, ...z, filter: isClu, paint: { 'circle-radius': rad, 'circle-color': '#FFFFFF', 'circle-stroke-width': 2.5, 'circle-stroke-color': ringColor } });
        }
        map.addLayer({ id: 'elsew-dot', type: 'circle', source: 'elsew', maxzoom: COUNTRY_ZOOM, paint: { 'circle-radius': 5, 'circle-color': ['get', 'color'], 'circle-stroke-width': 1.5, 'circle-stroke-color': '#FFFFFF' } });
        // A bigger, invisible target, so a fingertip can hit a 5px dot.
        map.addLayer({ id: 'elsew-hit', type: 'circle', source: 'elsew', maxzoom: COUNTRY_ZOOM, paint: { 'circle-radius': 13, 'circle-color': '#000000', 'circle-opacity': 0 } });
        for (const [src, z] of SRC) {
          map.addLayer({
            id: `pins-${src}`, type: 'symbol', source: src, ...z, filter: ['!', isClu],
            layout: {
              'icon-image': ['concat', 'pin|', ['to-string', ['get', 'g']], '|', ['get', 'e'], '|', ['to-string', ['get', 'fav']]],
              'icon-allow-overlap': true, 'icon-ignore-placement': false,
              'symbol-sort-key': ['-', 0, ['get', 'fav']],
            },
          });
        }
        map.addLayer({ id: 'sel', type: 'circle', source: 'selp', paint: { 'circle-radius': ['case', ['==', ['get', 'fav'], 1], 17, 14], 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-width': 3, 'circle-stroke-color': '#1C1A16' } });
        for (const [src, z] of SRC) {
          map.addLayer({
            id: `clu-count-${src}`, type: 'symbol', source: src, ...z, filter: isClu,
            layout: {
              'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 12.5,
              'text-allow-overlap': true, 'text-ignore-placement': false,
              // An invisible box the size of the circle and its halo, so other
              // labels keep off the circle, not just off its number.
              'icon-image': 'cbox', 'icon-size': ['/', ['*', 2, ['+', rad, 5]], 2],
              'icon-allow-overlap': true, 'icon-ignore-placement': false,
            },
            paint: { 'text-color': '#1C1A16' },
          });
        }

        for (const [src] of SRC) {
          for (const id of [`clu-${src}`, `clu-halo-${src}`, `clu-count-${src}`]) {
            map.on('click', id, e => { const f = e.features?.[0]; if (f) clickRef.current.cluster(f as unknown as GeoJSON.Feature, src); });
          }
          map.on('click', `pins-${src}`, e => { const f = e.features?.[0]; if (f) clickRef.current.pin(Number(f.properties?.i)); });
          for (const id of [`clu-${src}`, `pins-${src}`]) {
            map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
            map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
          }
        }
        map.on('click', 'elsew-hit', e => { const f = e.features?.[0]; if (f) clickRef.current.pin(Number(f.properties?.i)); });
        map.on('mouseenter', 'elsew-hit', () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', 'elsew-hit', () => { map.getCanvas().style.cursor = ''; });
        map.on('move', () => layoutRef.current());
        map.on('resize', () => layoutRef.current());
        setReady(true);
      });
    })().catch(() => setMsg('The map couldn’t load. You can still browse the places list.'));
    return () => { gone = true; };
  }, [data]);

  useEffect(() => () => { cityMk.current.forEach(m => m.mk.remove()); cityMk.current.clear(); mapRef.current?.remove(); mapRef.current = null; }, []);

  // Keep the canvas sized to its box (the sheet handle changes it on phones).
  useEffect(() => {
    const el = mapEl.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // A new size (a phone turned sideways, the sheet handle dragged) refits
    // the view, unless someone has moved the map by hand since the last fit.
    const ro = new ResizeObserver(() => {
      mapRef.current?.resize();
      if (!userMoved.current) { instantFit.current = true; setFitNonce(n => n + 1); }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Clicks need the current state; the map's handlers were bound once.
  clickRef.current.pin = (i: number) => {
    setSt(s => ({ ...s, sel: i }));
    setCard(i);
    requestAnimationFrame(() => {
      const li = listRef.current?.querySelector<HTMLElement>(`li[data-i="${i}"]`);
      const sc = scroller.current;
      if (li && sc) sc.scrollTo({ top: li.offsetTop - sc.offsetTop - 60, behavior: 'smooth' });
    });
  };
  clickRef.current.city = (c: string) => setAnchor('c:' + c);
  // A big city's group (phones): fit its cities, held between the group and
  // country zooms so they show as city circles.
  clickRef.current.group = (pts: [number, number][]) => {
    const map = mapRef.current;
    if (!map) return;
    const cam = map.cameraForBounds(bbox(pts), { padding: padAll(map.getContainer().clientWidth) });
    if (!cam?.center) return;
    const zoom = Math.max(GROUP_ZOOM + 0.3, Math.min(COUNTRY_ZOOM - 0.15, cam.zoom ?? GROUP_ZOOM + 0.3));
    map.easeTo({ center: cam.center, zoom, duration: 600 });
    setZoomed(true);
    userMoved.current = true;
  };
  clickRef.current.cluster = (f: GeoJSON.Feature, srcId: string) => {
    const map = mapRef.current;
    if (!map) return;
    const p = f.properties as Record<string, number>;
    const src = map.getSource(srcId) as GeoJSONSource;
    src.getClusterExpansionZoom(p.cluster_id).then(z => {
      map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: Math.min(z + 0.3, 17), duration: 500 });
      setZoomed(true);
      userMoved.current = true;
    }).catch(() => {});
  };

  // Data on the map: the places in view, faint dots for the same kind outside
  // the walk, the starting point and its glow.
  const fitKey = `${st.a}|${st.cut}|${st.g}|${st.k}|${dq}|${fitNonce}|${data ? 1 : 0}`;
  const lastFit = useRef('');
  const fineRadius = useRef(32);
  useEffect(() => {
    const map = mapRef.current, lib = libRef.current;
    if (!ready || !map || !lib) return;
    const feats = shown.map(x => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [x.r[2], x.r[1]] },
      properties: { i: x.i, g: x.r[4], e: emo(x.r), fav: x.r[8], city: x.r[7] },
    }));
    // On a walk the places are few and close, so they cluster less: a
    // neighbourhood should read as pins, a city as circles.
    const radius = A.kind === 'place' ? 22 : 32;
    if (fineRadius.current !== radius) {
      fineRadius.current = radius;
      void (map.getSource('pl') as GeoJSONSource).setClusterOptions({ cluster: true, clusterRadius: radius, clusterMaxZoom: 15 });
    }
    (map.getSource('pl') as GeoJSONSource).setData({ type: 'FeatureCollection', features: feats });
    (map.getSource('elsew') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: shown.filter(x => x.r[7] === 'Elsewhere').map(x => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [x.r[2], x.r[1]] }, properties: { i: x.i, color: PG[x.r[4]][2] } })),
    });
    syncCities(map, lib, data!, shown, cityMk.current, c => clickRef.current.city(c), true, pts => clickRef.current.group(pts));
    layoutRef.current = () => layoutCities(map, cityMk.current);
    layoutRef.current();
    const faint = A.kind === 'place' ? rows.filter(x => !x.area && x.kind && x.txt) : [];
    (map.getSource('faint') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: faint.map(x => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [x.r[2], x.r[1]] }, properties: { color: PG[x.r[4]][2] } })),
    });

    // Start marker and its glow (a real radius: the walk in metres at that latitude).
    startMarker.current?.remove(); startMarker.current = null;
    if (A.kind === 'place' && A.la != null && A.lo != null) {
      const el = document.createElement('div');
      el.className = A.id === 'me' ? 'jp-start me' : 'jp-start';
      startMarker.current = new lib.Marker({ element: el }).setLngLat([A.lo, A.la]).addTo(map);
      (map.getSource('start') as GeoJSONSource).setData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [A.lo, A.la] }, properties: {} }] });
      const metres = (st.cut || 0) * WALK_M_PER_MIN * 1.15;
      const r0 = metres / (40075016.686 * Math.cos(A.la * Math.PI / 180) / 512);
      map.setPaintProperty('glow', 'circle-radius', st.cut ? ['interpolate', ['exponential', 2], ['zoom'], 0, r0, 24, r0 * 2 ** 24] : 0);
    } else {
      (map.getSource('start') as GeoJSONSource).setData({ type: 'FeatureCollection', features: [] });
    }

    if (lastFit.current !== fitKey) {
      lastFit.current = fitKey;
      let pts: [number, number][] = (shown.length ? shown : rows.filter(x => x.area)).map(x => [x.r[1], x.r[2]]);
      if (A.kind === 'city' && pts.length >= 20) {
        // Fit the city's middle 84%, so a few outlying day-trip places don't
        // zoom the whole city out until it's one circle. The outliers sit
        // past the edge, where a pan or "Zoom out" finds them.
        const las = pts.map(p => p[0]).sort((a, b) => a - b), los = pts.map(p => p[1]).sort((a, b) => a - b);
        const q = (arr: number[], f: number) => arr[Math.round((arr.length - 1) * f)];
        pts = [[q(las, 0.08), q(los, 0.08)], [q(las, 0.92), q(los, 0.92)]];
      }
      if (A.kind === 'place' && A.la != null && A.lo != null) {
        pts.push([A.la, A.lo]);
        // Fit the places, so they open as pins rather than one circle. With
        // fewer than three, fit half the walk instead so the view still shows
        // its reach.
        if (st.cut && shown.length < 3) {
          const dLa = st.cut * WALK_M_PER_MIN / 2 / 111320;
          const dLo = dLa / Math.cos(A.la * Math.PI / 180);
          pts.push([A.la - dLa, A.lo - dLo], [A.la + dLa, A.lo + dLo]);
        }
      }
      const instant = instantFit.current; instantFit.current = false; userMoved.current = false;
      let pad: typeof PAD = A.kind === 'all' ? padAll(map.getContainer().clientWidth) : PAD;
      // On a phone, All of Japan opens on Kyushu to Tokyo; Hokkaido is a pan away.
      if (A.kind === 'all' && map.getContainer().clientWidth < 600) {
        const south = pts.filter(p => p[0] < HOKKAIDO_LAT);
        if (south.length) pts = south;
        pad = PAD_PHONE_ALL;
      }
      map.fitBounds(pts.length ? bbox(pts) : JAPAN_BOX, { padding: pad, maxZoom: 16, duration: !instant && map.loaded() ? 600 : 0 });
    }
  }, [ready, shown, rows, A.kind, A.la, A.lo, A.id, A.label, st.cut, fitKey, PG]);

  // The selected place: a ring on its pin and its name above it.
  useEffect(() => {
    const map = mapRef.current, lib = libRef.current;
    if (!ready || !map || !lib) return;
    tagMarker.current?.remove(); tagMarker.current = null;
    const r = st.sel >= 0 ? PL[st.sel] : null;
    (map.getSource('selp') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: r ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [r[2], r[1]] }, properties: { fav: r[8] } }] : [],
    });
    if (!r) return;
    const el = document.createElement('div');
    el.className = 'jp-tag';
    const chars = Array.from(r[0]); // by character, so an emoji is never cut in half
    el.textContent = chars.length > 30 ? chars.slice(0, 29).join('') + '…' : r[0];
    const lift = r[8] ? 22 : 18;
    const mk = new lib.Marker({ element: el, anchor: 'bottom', offset: [0, -lift] }).setLngLat([r[2], r[1]]).addTo(map);
    tagMarker.current = mk;
    // Keep the name inside the map: slide it in from a side edge, and drop it
    // under the pin when there's no room above.
    const keepIn = () => {
      const box = map.getContainer(), W = box.clientWidth;
      const pt = map.project([r[2], r[1]]), w = el.offsetWidth, h = el.offsetHeight;
      const left = pt.x - w / 2, E = 6;
      const dx = left < E ? E - left : left + w > W - E ? W - E - left - w : 0;
      const dy = pt.y - lift - h < E ? lift + h : -lift;
      mk.setOffset([Math.round(dx), dy]);
    };
    keepIn();
    map.on('move', keepIn);
    map.on('resize', keepIn);
    return () => { map.off('move', keepIn); map.off('resize', keepIn); };
  }, [ready, st.sel, PL]);

  function zoomOut() {
    lastFit.current = '';
    setZoomed(false);
    setSt(s => ({ ...s }));
  }

  // ── the sheet ─────────────────────────────────────────────────────────────
  // The grab bar under the map resizes it: drag to follow the finger (110 to
  // 440px), let go to snap to 130 or 260; a tap toggles between the two.
  // Touches use touch events with a non-passive touchmove that calls
  // preventDefault: iOS cancels pointer events once it decides a touch is a
  // scroll, and then the page or the list moved instead (Nathan, 2026-11-29;
  // same fix as useSheetDismiss). Pointer events are left to the mouse and pen.
  const grab = useRef<{ y0: number; h0: number; moved: boolean } | null>(null);
  const grabBtn = useRef<HTMLButtonElement>(null);
  const draggedAt = useRef(0);
  const mapBox = useRef<HTMLDivElement>(null);
  const mhRef = useRef(mh);
  mhRef.current = mh;

  const grabStart = useCallback((y: number) => {
    grab.current = { y0: y, h0: mapBox.current?.offsetHeight ?? mhRef.current, moved: false };
  }, []);
  const grabMove = useCallback((y: number) => {
    const g = grab.current;
    if (!g) return;
    if (Math.abs(y - g.y0) > 6) g.moved = true;
    if (g.moved) setMh(Math.max(110, Math.min(440, g.h0 + y - g.y0)));
  }, []);
  const grabEnd = useCallback((t: number) => {
    const g = grab.current;
    grab.current = null;
    if (!g?.moved) return; // a tap: the click toggles
    draggedAt.current = t;
    const h = mapBox.current?.offsetHeight ?? mhRef.current;
    setMh(h < 200 ? 130 : 260);
  }, []);

  useEffect(() => {
    const el = grabBtn.current;
    if (!el) return;
    const start = (e: TouchEvent) => { if (e.touches.length === 1) grabStart(e.touches[0].clientY); else grab.current = null; };
    const move = (e: TouchEvent) => {
      if (!grab.current) return;
      e.preventDefault(); // the page and the list stay put
      grabMove(e.touches[0].clientY);
    };
    const end = (e: TouchEvent) => grabEnd(e.timeStamp);
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [grabStart, grabMove, grabEnd]);

  let hint: { text: string; g: number; k: string | null } | null = null;
  if (!st.started) {
    const hr = st.local ? new Date().getHours() : tokyoHour(), where = st.local ? 'where you are' : 'in Japan';
    if (hr >= 6 && hr < 11) hint = { text: `It’s morning ${where}. Coffee first?`, g: 1, k: null };
    else if (hr >= 11 && hr < 14) hint = { text: `It’s lunchtime ${where}. Noodles?`, g: 0, k: 'Ramen and noodles' };
    else if (hr >= 17 && hr < 23) hint = { text: `It’s evening ${where}. A drink?`, g: 3, k: null };
  }

  const here = SPOTS.filter(p => p.city === st.pc);
  useEffect(() => { setAllSpots(false); }, [st.pc]);
  const onSpot = (id: string) => st.a === id || SPOT_ALIAS[st.a] === id;
  // Six busiest (ties A to Z), shown A to Z; the chosen one is added after
  // them if it isn't one of the six. "All N places" shows the lot, A to Z.
  const top = here.length > SPOT_SHOW && !allSpots
    ? here.slice().sort((a, b) => (b.n15 ?? 0) - (a.n15 ?? 0) || a.label.localeCompare(b.label)).slice(0, SPOT_SHOW).sort((a, b) => a.label.localeCompare(b.label))
    : here;
  const spotCells = top.some(p => onSpot(p.id)) ? top : [...top, ...here.filter(p => onSpot(p.id))];
  const cityValue = st.pc === 'Elsewhere' && A.kind !== 'city' ? 'towns' : A.kind === 'all' ? 'japan' : 'c:' + st.pc;
  const cityLabel = cityValue === 'towns' ? 'Smaller towns' : cityValue === 'japan' ? 'All of Japan' : st.pc;
  const kindCounts = useMemo(() => { const c = PG.map(() => 0); for (const x of area) c[x.r[4]]++; return c; }, [PG, area]);
  const subCounts: Record<string, number> = {};
  if (st.g >= 0) area.forEach(x => { if (x.r[4] === st.g) subCounts[x.r[5]] = (subCounts[x.r[5]] || 0) + 1; });
  const subNames = Object.keys(subCounts).sort((a, b) => subCounts[b] - subCounts[a] || a.localeCompare(b));

  const badge = (e: string, gi: number, sm = false) => (
    <span className={sm ? 'bd sm' : 'bd'} style={{ '--c': PG[gi]?.[2], background: WASH[gi] } as React.CSSProperties} aria-hidden="true">{e}</span>
  );
  // ── A1: on phones, the controls fold into one line once anything is chosen;
  // "Change" opens them in place and the next choice folds them again.
  // ── B: a tapped pin or row opens a card over the map.
  const [card, setCard] = useState(-1);

  // ── D: on phones, the map can open over the whole screen. Not kept in the
  // address; the page behind is locked (as useSheetDismiss locks it) and
  // comes back where it was.
  const [fs, setFs] = useState(false);
  useEffect(() => {
    if (!fs) return;
    lockPage();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setFs(false); };
    const wide = window.matchMedia('(min-width: 900px)');
    const onWide = () => { if (wide.matches) setFs(false); };
    window.addEventListener('keydown', esc);
    wide.addEventListener('change', onWide);
    return () => { window.removeEventListener('keydown', esc); wide.removeEventListener('change', onWide); unlockPage(); };
  }, [fs]);
  const fsSeen = useRef(false);
  useEffect(() => {
    if (!fs && !fsSeen.current) return;
    fsSeen.current = true;
    const id = requestAnimationFrame(() => mapRef.current?.resize());
    return () => cancelAnimationFrame(id);
  }, [fs]);
  useEffect(() => { setOpen(false); setCard(-1); }, [st.a, st.cut, st.g, st.k]);
  useEffect(() => { setCard(-1); }, [st.q]);
  const folded = st.started && !open;
  const fromCity = A.city && A.city !== 'Elsewhere' && A.city !== A.label ? `, ${A.city}` : '';
  let foldTitle = kindName ?? (A.id === 'me' ? 'Near you' : 'Everything');
  let foldWalk = A.kind === 'all' ? 'all of Japan'
    : A.kind === 'city' ? `all of ${A.city}`
    : st.cut === 30 ? '30 min wander' : st.cut ? `${st.cut} min walk`
    : A.city && A.city !== 'Elsewhere' ? `all of ${A.city}` : 'within 6 miles';
  let foldFrom = A.id === 'me' ? (kindName ? `near you${A.city && A.city !== 'Elsewhere' ? `, ${A.city}` : ''}` : (A.city && A.city !== 'Elsewhere' ? A.city : ''))
    : A.kind === 'place' ? `from ${A.label}${fromCity}` : '';
  if (A.id === 'me' && !kindName) { foldTitle = 'Near you'; foldWalk = st.cut === 30 ? 'within a 30 min wander' : st.cut ? `within a ${st.cut} min walk` : foldWalk; }
  if (st.q) foldFrom = [foldFrom, `matching “${st.q}”`].filter(Boolean).join(', ');
  if (finding) { foldTitle = 'Near you'; foldWalk = st.cut === 30 ? 'within a 30 min wander' : `within a ${st.cut || 15} min walk`; foldFrom = ''; }
  const foldGi = st.g === -2 ? (sightIdx[0] ?? 4) : st.g;
  const foldEmoji = st.g === -2 ? '⛩️' : st.k && KIND_EMOJI[st.k] ? KIND_EMOJI[st.k] : GROUP_EMOJI[st.g];

  // ── C: Near me, a city or All of Japan (everything, no search) answers by
  // kind: two of each, favorites first, then the nearest (Near me) or A to Z,
  // and "More" for that kind's whole list. Neighborhoods and stations aren't
  // in these groups; they stay on the map and as starting points.
  const byKind = A.id === 'me' || A.kind === 'city' || A.kind === 'all';
  const nearOn = byKind && st.g === -1 && !st.k && !dq;
  const nearGroups = useMemo(() => nearOn
    ? NEAR_GROUPS.map(([title, keys]) => {
      const gis = keys.map(k => PG.findIndex(g => g[0] === k)).filter(i => i >= 0);
      const all = shown.filter(x => gis.includes(x.r[4]));
      const top = all.slice().sort((a, b) => (b.r[8] - a.r[8]) || (A.id === 'me' ? a.d - b.d : a.r[0].localeCompare(b.r[0]))).slice(0, 2);
      return { title, g: gis.length === 1 ? gis[0] : -2, gi: gis[0], n: all.length, top };
    }).filter(x => x.n > 0)
    : null, [nearOn, shown, PG, A.id]);

  const cardRow = card >= 0 ? PL[card] : null;
  const cardX = cardRow ? rows[card] : null;
  const walkFrom = (i: number) => { setCard(-1); setAnchor('p:' + i, { cut: 15, g: -1, k: null, q: '' }); };

  const openRow = useCallback((i: number) => { setCard(i); setSt(s => ({ ...s, sel: i })); }, []);
  const rowMode: RowMode = walking ? 'walk' : A.kind === 'all' ? 'all' : '';
  const rowEl = (x: Row) => (
    <PlaceItem key={x.i} x={x} sel={x.i === st.sel} mode={rowMode} city={A.city} color={PG[x.r[4]]?.[2]} bg={WASH[x.r[4]]} onOpen={openRow} />
  );
  // Hovering a row selects it (desktop): at most once a frame.
  const hoverTo = useRef(-1);
  const hoverRaf = useRef(0);
  const onListHover = (e: React.MouseEvent) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('li[data-i]');
    if (!li || !window.matchMedia('(hover: hover)').matches) return;
    hoverTo.current = +li.dataset.i!;
    if (hoverRaf.current) return;
    hoverRaf.current = requestAnimationFrame(() => {
      hoverRaf.current = 0;
      const i = hoverTo.current;
      setSt(s => (s.sel === i ? s : { ...s, sel: i }));
    });
  };
  useEffect(() => () => cancelAnimationFrame(hoverRaf.current), []);

  const chipCls = (on: boolean, extra = '') => [on ? 'on' : '', extra].filter(Boolean).join(' ') || undefined;

  // What sits along the bottom of the map: the start label, the message and
  // the place card. In full screen they stack above the summary bar.
  const mapLower = <>
    {A.kind === 'place' && !cardRow && <span className="startlab" aria-hidden="true">{A.id === 'me' ? 'You’re here' : `Starting from ${A.label}`}</span>}
    <p className={msg ? 'msg on' : 'msg'} role="status">{msg}{msg && retry && <button className="restart" type="button" onClick={() => nearMe(undefined, findCold.current)}>Try again</button>}</p>
    {cardRow && (() => {
      const m = cardX ? Math.round(cardX.d / WALK_M_PER_MIN) : 0;
      const where = walking && cardX
        ? (m < 1 ? `right by ${A.id === 'me' ? 'you' : A.label}` : m <= 90 ? `${m} min walk from ${A.id === 'me' ? 'you' : A.label}` : `${(cardX.d / 1609).toFixed(1)} mi from ${A.id === 'me' ? 'you' : A.label}`)
        : cardRow[7] === 'Elsewhere' ? 'elsewhere in Japan' : cardRow[7];
      return (
        <div className="pcard" role="dialog" aria-label={cardRow[0]}>
          <div className="pbody">
          <div className="top">
            {badge(emo(cardRow), cardRow[4])}
            <div className="tx">
              <h3>{cardRow[8] ? <span className="st" aria-label="One of our favorites">★ </span> : null}{tieName(cardRow[0])}</h3>
              <div className="meta">{cardRow[5]} · {where}</div>
            </div>
            <button type="button" className="x" aria-label="Close" onClick={() => setCard(-1)}>×</button>
          </div>
          {cardRow[6] && <p className="nt">{cardRow[6]}</p>}
          </div>
          <div className="btns">
            <a className="btn pri" href={cardRow[3]} target="_blank" rel="noopener noreferrer">Open in Google Maps</a>
            <button type="button" className="btn" onClick={() => walkFrom(card)}>Walk from here</button>
          </div>
        </div>
      );
    })()}
  </>;

  return (
    <div className="ev-app">
      <div className={fs ? 'mapw fs' : 'mapw'} ref={mapBox} style={{ '--mh': `${mh}px` } as React.CSSProperties} aria-label="Map of the places">
        <div className="ml" ref={mapEl} />
        <div className="tl">
          {fs
            ? <button className="fs-list" type="button" onClick={() => setFs(false)}>‹ List</button>
            : <button className="fs-open" type="button" aria-label="Full-screen map" onClick={() => setFs(true)}>
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8V3h5M12 3h5v5M17 12v5h-5M8 17H3v-5" /></svg>
              </button>}
          {zoomed && <button className="zoomout" type="button" onClick={zoomOut}>‹ Zoom out</button>}
        </div>
        <button className="near-me" type="button" onClick={() => nearMe()}>Near me</button>
        {fs ? (
          <div className="fsbot">
            {mapLower}
            <div className="fsbar">
              {st.g !== -1 && foldEmoji ? badge(foldEmoji, foldGi, true) : null}
              <div className="what"><b>{foldTitle}</b> · {foldWalk}<small>{[foldFrom, count(shown.length, 'place')].filter(Boolean).join(' · ')}</small></div>
              <button type="button" className="chg" onClick={() => { setFs(false); setOpen(true); if (scroller.current) scroller.current.scrollTop = 0; }}>Change</button>
            </div>
          </div>
        ) : mapLower}
      </div>
      <div className="sheet">
        <button className="grab" type="button" ref={grabBtn} aria-label="Show more of the list or more of the map"
          onPointerDown={e => {
            if (e.pointerType === 'touch' || e.button !== 0) return;
            grabStart(e.clientY);
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
          }}
          onPointerMove={e => { if (e.pointerType !== 'touch') grabMove(e.clientY); }}
          onPointerUp={e => { if (e.pointerType !== 'touch') grabEnd(e.timeStamp); }}
          onPointerCancel={e => { if (e.pointerType !== 'touch') grabEnd(e.timeStamp); }}
          onClick={e => {
            // The click a browser may send right after a drag doesn't toggle.
            if (draggedAt.current && e.timeStamp - draggedAt.current < 400) { draggedAt.current = 0; return; }
            const h = mapBox.current?.offsetHeight ?? mh;
            setMh(h > 200 ? 130 : 260);
          }} />
        <div className={folded ? 'scroll folded' : 'scroll'} ref={scroller}>
          {st.started && (
            <div className="fold">
              {st.g !== -1 && foldEmoji ? badge(foldEmoji, foldGi, true) : null}
              <div className="what"><b>{foldTitle}</b> · {foldWalk}{foldFrom && <small>{foldFrom}</small>}</div>
              <button type="button" className="chg" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Done' : 'Change'}</button>
            </div>
          )}
          <div className="ctl">
          {!st.started && <>
          <p className="ctx">{copy.ctx}</p>
          {picks.length > 0 && <div className="ideas">
            <>
              <h3>{copy.ideas}</h3>
              <div className="picks">
                {picks.map(({ p, n, city }, idx) => {
                  const gi = p.tint ?? (p.group >= 0 ? p.group : 8);
                  return (
                    <button key={idx} type="button" style={{ '--cw': WASH[gi] } as React.CSSProperties}
                      onClick={() => {
                        const s = pickState(p); if (!s.a) return;
                        const a = byId(s.a);
                        setZoomed(false);
                        setSt(o => ({ ...o, a: s.a!, pc: a?.city ?? o.pc, cut: s.cut, g: s.g, k: s.k, q: '', started: true, sel: -1 }));
                        requestAnimationFrame(() => { const sc = scroller.current, lh = lhRef.current; if (sc && lh) sc.scrollTop = lh.offsetTop - sc.offsetTop - 6; });
                      }}>
                      {badge(p.emoji, gi)}<b>{p.title}</b><small>{city ? `${city} · ` : ''}{count(n, 'place')}</small>
                    </button>
                  );
                })}
              </div>
              {hint && (
                <button className="hint" type="button" onClick={() => { const h = hint!; setZoomed(false); setSt(s => ({ ...s, started: true, g: h.g, k: h.k, sel: -1 })); }}>
                  {hint.text} ›<small>Just the time of day. Check opening hours in Google Maps.</small>
                </button>
              )}
            </>
          </div>}
          </>}

          <h3>{copy.startFrom}</h3>
          <div className="from2">
            <button type="button" className={st.a === 'me' ? 'on' : undefined} onClick={() => nearMe()}><i aria-hidden="true" />Near me</button>
            {/* A native select laid over the button: the iOS picker, reliably. */}
            <label className="citysel">
              <span>{cityLabel}</span><small aria-hidden="true">▾</small>
              <select aria-label="City" value={cityValue} onChange={e => {
                const v = e.target.value;
                if (v === 'towns') setSt(s => ({ ...s, a: 'japan', pc: 'Elsewhere', started: true, sel: -1 }));
                else setAnchor(v);
              }}>
                <option value="japan">All of Japan</option>
                {CITIES.slice().sort((a, b) => (cityCounts[b.city!] ?? 0) - (cityCounts[a.city!] ?? 0) || a.label.localeCompare(b.label)).map(c => (
                  <option key={c.id} value={c.id}>{c.label} ({num(cityCounts[c.city!] ?? 0)})</option>
                ))}
                {cityCounts.Elsewhere ? <option value="towns">Smaller towns ({num(cityCounts.Elsewhere)})</option> : null}
              </select>
            </label>
          </div>
          {here.length > 0 && (A.kind !== 'all' || st.pc === 'Elsewhere') && (
            <div className="spots">
              {st.pc !== 'Elsewhere' && <button type="button" className={A.kind === 'city' ? 'on' : undefined} onClick={() => setAnchor('c:' + st.pc)}>All of {st.pc}</button>}
              {spotCells.map(p => (
                <button key={p.id} type="button" className={onSpot(p.id) ? 'on' : undefined} onClick={() => setAnchor(p.id)}>{p.label}</button>
              ))}
              {here.length > SPOT_SHOW && !allSpots && <button type="button" className="more" onClick={() => setAllSpots(true)}>All {num(here.length)} places ›</button>}
            </div>
          )}

          <h3>{copy.howFar}</h3>
          <div className="walks">
            {([[15, 'A short walk', '15 min'], [30, 'A longer wander', '30 min'], [0, 'The whole city', null]] as const).map(([cut, b, sm]) => {
              const disabled = A.kind === 'all' || (A.kind === 'city' && cut !== 0);
              const wc = A.city && A.city !== 'Elsewhere' ? `all of ${A.city}` : (A.kind === 'all' ? 'all of it' : '6 miles around');
              return (
                <button key={cut} type="button" disabled={disabled} className={st.cut === cut && A.kind !== 'all' ? 'on' : undefined}
                  onClick={() => { if (!disabled) go({ cut, started: true }); }}>
                  <b>{b}</b><small className={cut === 0 ? 'wc' : undefined}>{sm ?? wc}</small>
                </button>
              );
            })}
          </div>

          <h3>{copy.whatKind}</h3>
          <div className="chips kinds">
            <button type="button" className={chipCls(st.g === -1)} onClick={() => go({ g: -1, k: null, started: true })}>Everything <em>{num(area.length)}</em></button>
            {st.g === -2 && <button type="button" className="on">{badge('⛩️', foldGi)}Sights <em>{num(area.filter(x => sightIdx.includes(x.r[4])).length)}</em></button>}
            {PG.map((g, gi) => kindCounts[gi] ? (
              <button key={gi} type="button" className={chipCls(st.g === gi)} onClick={() => go({ g: gi, k: null, started: true })}>
                {badge(GROUP_EMOJI[gi], gi)}{g[1]} <em>{num(kindCounts[gi])}</em>
              </button>
            ) : null)}
          </div>
          {st.g >= 0 && subNames.length > 1 && (
            <div className="chips subk" style={{ marginTop: 8 }}>
              <button type="button" className={chipCls(!st.k)} onClick={() => go({ k: null })}>Any</button>
              {subNames.map(k => (
                <button key={k} type="button" className={chipCls(st.k === k)} onClick={() => go({ k })}>
                  {KIND_EMOJI[k] ? `${KIND_EMOJI[k]} ` : ''}{k} <em>{num(subCounts[k])}</em>
                </button>
              ))}
            </div>
          )}
          <input type="search" placeholder={copy.search} aria-label="Search" value={st.q}
            onChange={e => { const q = e.target.value; setZoomed(false); setSt(s => ({ ...s, q: q.trim() ? q : '', started: s.started || !!q.trim(), sel: -1 })); }} />
          {st.started && <button className="restart" type="button" onClick={() => { setMsg(''); setZoomed(false); setOpen(false); setSt(START); if (scroller.current) scroller.current.scrollTop = 0; }}>{copy.startOver}</button>}
          </div>

          <p className="lh" ref={lhRef}>{data && !finding ? <><span className="long">{heading}</span><span className="short">{count(shown.length, 'place')}</span></> : ' '}</p>
          <p className="lh-note">{data && !finding ? note : ''}</p>
          <ul className="plist" ref={listRef} onMouseOver={onListHover}>
            {finding ? <li className="empty" role="status">Finding where you are…</li>
            : nearGroups ? (nearGroups.length ? nearGroups.map(ng => (
              <li key={ng.title} className="grp">
                <h4>{ng.title} {ng.n > ng.top.length && <button type="button" className="more" onClick={() => go({ g: ng.g, k: null })}>More ({num(ng.n)}) ›</button>}</h4>
                <ul className="plist">{ng.top.map(rowEl)}</ul>
              </li>
            )) : A.id === 'me' && st.cut === 15
              // Near you, nothing within 15 minutes: one step out, as the
              // "A longer wander" button does.
              ? <li className="empty">Nothing to eat, drink or see within a 15-minute walk.<button className="restart" type="button" onClick={() => go({ cut: 30, started: true })}>Try a 30-minute walk</button></li>
              : A.id === 'me' && st.cut === 30
              ? <li className="empty">Nothing to eat, drink or see within a 30-minute walk.<button className="restart" type="button" onClick={() => { setOpen(true); if (scroller.current) scroller.current.scrollTop = 0; }}>Pick a city</button></li>
              : <li className="empty">Nothing to eat, drink or see within this walk. Try a longer one.</li>)
            : shown.length ? shown.map(rowEl)
            // A search that finds nothing offers to clear just the search: the
            // city, starting point, walk and kind stay as they were.
            : data && dq ? <li className="empty">Nothing here matches “{dq}”.<button className="restart" type="button" onClick={() => { setZoomed(false); setSt(s => ({ ...s, q: '', sel: -1 })); }}>Clear search</button></li>
            : data ? <li className="empty">Nothing here yet. Try a longer walk, or another kind.</li> : null}
          </ul>
        </div>
        <div className="ev-foot">
          {copy.allMapUrl
            ? <a className="allmap live" href={copy.allMapUrl} target="_blank" rel="noopener noreferrer">{copy.allMap} ›</a>
            : <><span className="allmap" aria-disabled="true">{copy.allMap}</span><span className="tbc-tag">{copy.toCome}</span></>}
        </div>
      </div>
    </div>
  );
}
