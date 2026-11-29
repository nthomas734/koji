'use client';

// ─────────────────────────────────────────────────────────────────────────────
// /japan/places: every saved place on a real street map, built for "what's
// near me, or near where I'm going". The logic is the approved mockup's
// (ready-made picks, Start from, How far, kind chips, search, Near me); the
// map is MapLibre over OpenFreeMap vector tiles (no key, no account), loaded
// only here, after the list has rendered.
//
// Map rules (from the owner's review of the mockup's All of Japan view):
// - Clusters are MapLibre's own, with a radius wide enough that neighbouring
//   cities merge instead of touching. The count sits inside the circle; the
//   city name is a symbol beside it with collision on, so a name that would
//   overlap a circle, a pin or another name is dropped, never drawn on top.
//   Each cluster also places a transparent box the size of its circle, which
//   is what keeps names (ours and the basemap's) off it.
// - Pins and clusters share one scale (radius 13 to 22, favorites 16).
// - Every fit pads clear of the Near me button and the edges.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Map as MlMap, GeoJSONSource, Marker, StyleSpecification, ExpressionSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { KIND_EMOJI, wash, type PlaceRow, type PlacesData } from '@/lib/japan';
import type { PlacesPick } from '@/content/japan';

type Copy = {
  ideas: string; ideasBack: string; startFrom: string; howFar: string; whatKind: string;
  search: string; allMap: string; toCome: string; ctx: string; ctxLink: string;
  /** The shared Google My Maps link, or null while it's still to come. */
  allMapUrl: string | null;
};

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
const padAll = (w: number) => (w >= 600 ? { top: 72, bottom: 32, left: 36, right: 100 } : { top: 70, bottom: 26, left: 30, right: 30 });

type AnchorKind = 'all' | 'city' | 'place';
interface Anchor { id: string; label: string; kind: AnchorKind; city?: string; la?: number; lo?: number; sub?: string }
interface St {
  a: string; pc: string; cut: 0 | 15 | 30; g: number; k: string | null; q: string;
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

export function PlacesApp({ picks: pickDefs, copy }: { picks: PlacesPick[]; copy: Copy }) {
  const [data, setData] = useState<PlacesData | null>(null);
  const [st, setSt] = useState<St>({ a: 'japan', pc: 'Tokyo', cut: 30, g: -1, k: null, q: '', sel: -1, me: null, meCity: null, local: false, started: false });
  const [msg, setMsg] = useState('');
  const [zoomed, setZoomed] = useState(false);
  const [mh, setMh] = useState(260);
  const [rowEnd, setRowEnd] = useState(false);

  useEffect(() => {
    let gone = false;
    fetch('/japan/places.json').then(r => r.json()).then(j => { if (!gone) setData(j); }).catch(() => {});
    return () => { gone = true; };
  }, []);

  const PL = useMemo(() => data?.places ?? [], [data]);
  const PG = useMemo(() => data?.groups ?? [], [data]);
  const WASH = useMemo(() => PG.map(g => wash(g[2])), [PG]);
  const CITIES = useMemo<Anchor[]>(() => (data?.cities ?? []).map(([c, [la, lo]]) => ({ id: 'c:' + c, label: c, kind: 'city', city: c, la, lo })), [data]);
  const SPOTS = useMemo<Anchor[]>(() => {
    const out: Anchor[] = [];
    PL.forEach((r, i) => {
      if (r[5] === 'Neighborhood' || r[5] === 'Station') {
        out.push({ id: 'p:' + i, label: r[0].replace(/ St$/, '').replace(/ Sta\.$/, ' Station'), sub: r[5] === 'Station' ? 'station' : 'area', kind: 'place', city: r[7], la: r[1], lo: r[2] });
      }
    });
    return out.sort((a, b) => a.label.localeCompare(b.label));
  }, [PL]);

  const byId = useCallback((id: string): Anchor | undefined => {
    if (id === 'japan') return { id: 'japan', label: 'Japan', kind: 'all' };
    return CITIES.find(a => a.id === id) ?? SPOTS.find(a => a.id === id);
  }, [CITIES, SPOTS]);
  const byName = useCallback((n: string) => { const i = PL.findIndex(r => r[0] === n); return i < 0 ? null : 'p:' + i; }, [PL]);

  const anchorOf = useCallback((s: St): Anchor => {
    if (s.a === 'me' && s.me) return { id: 'me', label: 'you', kind: 'place', la: s.me[0], lo: s.me[1], city: s.meCity ?? undefined };
    return byId(s.a) ?? { id: 'japan', label: 'Japan', kind: 'all' };
  }, [byId]);

  const rowsFor = useCallback((s: Pick<St, 'a' | 'cut' | 'g' | 'k' | 'q'> & Partial<St>): Row[] => {
    const A = anchorOf({ ...st, ...s } as St);
    const q = fold(s.q || '');
    return PL.map((r, i) => {
      const d = A.kind === 'all' ? 0 : dist(A.la!, A.lo!, r[1], r[2]);
      const area = A.kind === 'all' ? true
        : s.cut === 0 ? (A.city && A.city !== 'Elsewhere' ? r[7] === A.city : d <= 10000)
        : d <= s.cut * WALK_M_PER_MIN;
      const txt = !q || fold(r[0]).includes(q) || fold(r[5]).includes(q) || fold(r[6]).includes(q) || fold(r[7]).includes(q);
      const kind = (s.g < 0 || r[4] === s.g) && (!s.k || r[5] === s.k);
      return { r, i, d, area, txt, kind, self: A.kind === 'place' && d < 1 };
    });
  }, [PL, anchorOf, st]);

  const pickState = useCallback((p: PlacesPick) => ({
    a: p.city ? 'c:' + p.city : (p.anchor ? byName(p.anchor) : null), cut: p.cut, g: p.group, k: p.kind ?? null, q: '',
  }), [byName]);
  const picks = useMemo(() => {
    if (!PL.length) return [];
    return pickDefs.map(p => {
      const s = pickState(p);
      const n = s.a ? rowsFor(s as St).filter(x => x.area && x.txt && x.kind && !x.self).length : 0;
      return { p, n };
    }).filter(x => x.n >= 5).slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [PL, pickDefs]);

  const A = anchorOf(st);
  const rows = useMemo(() => rowsFor(st), [rowsFor, st]);
  const area = useMemo(() => rows.filter(x => x.area && x.txt && !x.self), [rows]);
  const shown = useMemo(() => {
    const s = rows.filter(x => x.area && x.txt && x.kind && !x.self);
    if (A.kind === 'all' || A.kind === 'city') s.sort((a, b) => (b.r[8] - a.r[8]) || (A.kind === 'all' ? a.r[7].localeCompare(b.r[7]) : 0) || a.r[0].localeCompare(b.r[0]));
    else s.sort((a, b) => a.d - b.d);
    return s;
  }, [rows, A.kind]);

  // ── heading, in a sentence ──
  const kindName = st.k || (st.g >= 0 && PG[st.g] ? PG[st.g][1] : null);
  let heading: string;
  {
    const from = A.id === 'me' ? 'you' : A.label;
    if (A.kind === 'all') heading = kindName ? `${kindName} all over Japan` : 'All over Japan';
    else if (st.cut === 0 && A.city && A.city !== 'Elsewhere') heading = kindName ? `${kindName} all over ${A.city}` : (A.kind === 'city' ? `All over ${A.city}` : `All over ${A.city}, starting from ${from}`);
    else if (st.cut === 0) heading = `${kindName ? `${kindName} within` : 'Within'} 6 miles of ${from}`;
    else {
      const where = st.cut === 15 ? `a 15 minute walk from ${from}` : `a 30 minute wander from ${from}`;
      heading = kindName ? `${kindName} within ${where}` : where.charAt(0).toUpperCase() + where.slice(1);
    }
    if (st.q) heading += `, matching “${st.q}”`;
    heading += `: ${shown.length} ${shown.length === 1 ? 'place' : 'places'}`;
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

  function nearMe() {
    setMsg('');
    if (!navigator.geolocation) { setMsg('This browser can’t share your location.'); return; }
    navigator.geolocation.getCurrentPosition(pos => {
      const la = pos.coords.latitude, lo = pos.coords.longitude;
      let best: { d: number; c: string } | null = null;
      for (const r of PL) { const d = dist(la, lo, r[1], r[2]); if (!best || d < best.d) best = { d, c: r[7] }; }
      if (!best || best.d > 20000) { setMsg('You’re not near any of these yet. This works once you’re in Japan.'); return; }
      const city = best.c;
      setZoomed(false);
      setSt(s => ({ ...s, me: [la, lo], meCity: city, pc: city, cut: s.cut || 15, a: 'me', started: true, local: true, sel: -1 }));
    }, () => setMsg('Location is off, so pick a place to start from instead.'), { timeout: 10000 });
  }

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
  const clickRef = useRef<{ cluster: (f: GeoJSON.Feature, src: string) => void; pin: (i: number) => void }>({ cluster: () => {}, pin: () => {} });

  const cityNames = useMemo(() => (data?.cities ?? []).map(c => c[0]), [data]);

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
      const all = bbox(data.places.map(p => [p[1], p[2]]));
      const map = new lib.Map({
        container: mapEl.current,
        style: soften(style),
        bounds: all,
        fitBoundsOptions: { padding: padAll(mapEl.current.clientWidth) },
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
        const cities = data.cities.map(c => c[0]);
        const clusterProperties: Record<string, unknown> = { fav: ['+', ['get', 'fav']] };
        groups.forEach((_, gi) => { clusterProperties['g' + gi] = ['+', ['case', ['==', ['get', 'g'], gi], 1, 0]]; });
        cities.forEach((c, ci) => { clusterProperties['c' + ci] = ['+', ['case', ['==', ['get', 'city'], c], 1, 0]]; });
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
        const cityName = argmax(cities.map((_, i) => 'c' + i), cities, '');
        const rad: ExpressionSpecification = ['min', 22, ['+', 14, ['/', ['get', 'point_count'], 2]]];

        // Two clusterings of the same places: a wide one for the country view,
        // where neighbouring cities must merge rather than touch, and a tighter
        // one from city zoom in, so a city isn't one big circle.
        const empty = { type: 'FeatureCollection' as const, features: [] };
        map.addSource('plc', { type: 'geojson', data: empty, cluster: true, clusterRadius: 58, clusterMaxZoom: 8, clusterProperties: clusterProperties as never });
        map.addSource('pl', { type: 'geojson', data: empty, cluster: true, clusterRadius: 32, clusterMaxZoom: 15, clusterProperties: clusterProperties as never });
        map.addSource('faint', { type: 'geojson', data: empty });
        map.addSource('start', { type: 'geojson', data: empty });
        map.addSource('selp', { type: 'geojson', data: empty });
        const SRC = [['plc', { maxzoom: COUNTRY_ZOOM }], ['pl', { minzoom: COUNTRY_ZOOM }]] as const;
        const isClu: ExpressionSpecification = ['has', 'point_count'];

        map.addLayer({ id: 'glow', type: 'circle', source: 'start', paint: { 'circle-color': '#8CC9A0', 'circle-opacity': 0.42, 'circle-blur': 0.55, 'circle-radius': 0 } });
        map.addLayer({ id: 'faint', type: 'circle', source: 'faint', paint: { 'circle-radius': 3.5, 'circle-color': ['get', 'color'], 'circle-opacity': 0.28 } });
        for (const [src, z] of SRC) {
          map.addLayer({ id: `clu-halo-${src}`, type: 'circle', source: src, ...z, filter: isClu, paint: { 'circle-radius': ['+', rad, 4], 'circle-color': haloColor, 'circle-opacity': 0.8 } });
          map.addLayer({ id: `clu-${src}`, type: 'circle', source: src, ...z, filter: isClu, paint: { 'circle-radius': rad, 'circle-color': '#FFFFFF', 'circle-stroke-width': 2.5, 'circle-stroke-color': ringColor } });
        }
        map.addLayer({
          id: 'clu-name', type: 'symbol', source: 'plc', filter: isClu, maxzoom: COUNTRY_ZOOM,
          layout: {
            'text-field': cityName, 'text-font': ['Noto Sans Regular'], 'text-size': 13.5,
            'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
            'text-radial-offset': ['/', ['+', rad, 9], 13.5],
            'text-justify': 'auto', 'text-allow-overlap': false, 'text-ignore-placement': false, 'text-padding': 3,
            // the bigger city wins a contested spot
            'symbol-sort-key': ['-', 0, ['get', 'point_count']],
          },
          paint: { 'text-color': '#3A3730', 'text-halo-color': LAND, 'text-halo-width': 2 },
        });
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
        setReady(true);
      });
    })().catch(() => setMsg('The map couldn’t load. The list below still works.'));
    return () => { gone = true; };
  }, [data]);

  useEffect(() => () => { mapRef.current?.remove(); mapRef.current = null; }, []);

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
    requestAnimationFrame(() => {
      const li = listRef.current?.querySelector<HTMLElement>(`li[data-i="${i}"]`);
      const sc = scroller.current;
      if (li && sc) sc.scrollTo({ top: li.offsetTop - sc.offsetTop - 60, behavior: 'smooth' });
    });
  };
  clickRef.current.cluster = (f: GeoJSON.Feature, srcId: string) => {
    const map = mapRef.current;
    if (!map) return;
    const p = f.properties as Record<string, number>;
    if (st.a === 'japan' && map.getZoom() < COUNTRY_ZOOM && !zoomed) {
      // A whole city: start from it, as the mockup's city circles did.
      let best = -1, bi = -1;
      cityNames.forEach((_, ci) => { if ((p['c' + ci] ?? 0) > best) { best = p['c' + ci] ?? 0; bi = ci; } });
      if (bi >= 0 && best > 0) { setAnchor('c:' + cityNames[bi]); return; }
    }
    const src = map.getSource(srcId) as GeoJSONSource;
    src.getClusterExpansionZoom(p.cluster_id).then(z => {
      map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: Math.min(z + 0.3, 17), duration: 500 });
      setZoomed(true);
      userMoved.current = true;
    }).catch(() => {});
  };

  // Data on the map: the places in view, faint dots for the same kind outside
  // the walk, the starting point and its glow.
  const fitKey = `${st.a}|${st.cut}|${st.g}|${st.k}|${st.q}|${fitNonce}|${data ? 1 : 0}`;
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
    for (const id of ['plc', 'pl']) (map.getSource(id) as GeoJSONSource).setData({ type: 'FeatureCollection', features: feats });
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
      if (!pts.length) pts.push([35.68, 139.76]);
      const instant = instantFit.current; instantFit.current = false; userMoved.current = false;
      map.fitBounds(bbox(pts), { padding: A.kind === 'all' ? padAll(map.getContainer().clientWidth) : PAD, maxZoom: 16, duration: !instant && map.loaded() ? 600 : 0 });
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
    if (r) {
      const el = document.createElement('div');
      el.className = 'jp-tag';
      el.textContent = r[0].length > 30 ? r[0].slice(0, 29) + '…' : r[0];
      tagMarker.current = new lib.Marker({ element: el, anchor: 'bottom', offset: [0, r[8] ? -22 : -18] }).setLngLat([r[2], r[1]]).addTo(map);
    }
  }, [ready, st.sel, PL]);

  function zoomOut() {
    lastFit.current = '';
    setZoomed(false);
    setSt(s => ({ ...s }));
  }

  // ── the sheet ─────────────────────────────────────────────────────────────
  const grab = useRef<{ y0: number; h0: number } | null>(null);
  const mapBox = useRef<HTMLDivElement>(null);

  let hint: { text: string; g: number; k: string | null } | null = null;
  if (!st.started) {
    const hr = st.local ? new Date().getHours() : tokyoHour(), where = st.local ? 'where you are' : 'in Japan';
    if (hr >= 6 && hr < 11) hint = { text: `It’s morning ${where}. Coffee first?`, g: 1, k: null };
    else if (hr >= 11 && hr < 14) hint = { text: `It’s lunchtime ${where}. Noodles?`, g: 0, k: 'Ramen and noodles' };
    else if (hr >= 17 && hr < 23) hint = { text: `It’s evening ${where}. A drink?`, g: 3, k: null };
  }

  const here = SPOTS.filter(p => p.city === st.pc);
  const kindCounts = PG.map((_, gi) => area.filter(x => x.r[4] === gi).length);
  const subCounts: Record<string, number> = {};
  if (st.g >= 0) area.forEach(x => { if (x.r[4] === st.g) subCounts[x.r[5]] = (subCounts[x.r[5]] || 0) + 1; });
  const subNames = Object.keys(subCounts).sort((a, b) => subCounts[b] - subCounts[a] || a.localeCompare(b));

  const badge = (e: string, gi: number, sm = false) => (
    <span className={sm ? 'bd sm' : 'bd'} style={{ '--c': PG[gi]?.[2], background: WASH[gi] } as React.CSSProperties} aria-hidden="true">{e}</span>
  );
  const chipCls = (on: boolean, extra = '') => [on ? 'on' : '', extra].filter(Boolean).join(' ') || undefined;

  return (
    <div className="ev-app">
      <div className="mapw" ref={mapBox} style={{ '--mh': `${mh}px` } as React.CSSProperties} aria-label="Map of the places">
        <div className="ml" ref={mapEl} />
        <button className="near-me" type="button" onClick={nearMe}>Near me</button>
        {zoomed && <button className="zoomout" type="button" onClick={zoomOut}>‹ Zoom out</button>}
        {A.kind === 'place' && <span className="startlab" aria-hidden="true">{A.id === 'me' ? 'You’re here' : `Starting from ${A.label}`}</span>}
        <p className={msg ? 'msg on' : 'msg'} role="status">{msg}</p>
      </div>
      <div className="sheet">
        <button className="grab" type="button" aria-label="Show more of the list or more of the map"
          onPointerDown={e => { grab.current = { y0: e.clientY, h0: mapBox.current?.offsetHeight ?? mh }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
          onPointerMove={e => { const g = grab.current; if (!g) return; setMh(Math.max(110, Math.min(440, g.h0 + e.clientY - g.y0))); }}
          onPointerUp={e => {
            const g = grab.current; grab.current = null; if (!g) return;
            const moved = Math.abs(e.clientY - g.y0) > 6, h = mapBox.current?.offsetHeight ?? mh;
            setMh(moved ? (h < 200 ? 130 : 260) : (h > 200 ? 130 : 260));
          }} />
        <div className="scroll" ref={scroller}>
          <p className="ctx">{copy.ctx} <a href="/japan#trips">{copy.ctxLink}</a></p>
          <div className="ideas">
            {!st.started ? <>
              <h3>{copy.ideas}</h3>
              <div className="picks">
                {picks.map(({ p, n }, idx) => {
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
                      {badge(p.emoji, gi)}<b>{p.title}</b><small>{n} places</small>
                    </button>
                  );
                })}
              </div>
              {hint && (
                <button className="hint" type="button" onClick={() => { const h = hint!; setZoomed(false); setSt(s => ({ ...s, started: true, g: h.g, k: h.k, sel: -1 })); }}>
                  {hint.text} ›<small>Just the time of day. Check opening hours in Google Maps.</small>
                </button>
              )}
            </> : (
              <button className="ideas-back" type="button" onClick={() => { setSt(s => ({ ...s, started: false })); if (scroller.current) scroller.current.scrollTop = 0; }}>{copy.ideasBack}</button>
            )}
          </div>

          <h3>{copy.startFrom}</h3>
          <div className={rowEnd ? 'chips row cities end' : 'chips row cities'} onScroll={e => { const t = e.currentTarget; setRowEnd(t.scrollLeft + t.clientWidth >= t.scrollWidth - 4); }}>
            <button type="button" className={chipCls(st.a === 'me', 'me')} onClick={nearMe}>Near me</button>
            <button type="button" className={chipCls(st.a === 'japan')} onClick={() => setAnchor('japan')}>All of Japan</button>
            {CITIES.map(c => (
              <button key={c.id} type="button" className={chipCls(st.a === c.id || (st.a.startsWith('p:') && st.pc === c.city))} onClick={() => setAnchor(c.id)}>{c.label}</button>
            ))}
            <button type="button" className={chipCls(st.pc === 'Elsewhere' && st.a.startsWith('p:'))} onClick={() => setSt(s => ({ ...s, pc: 'Elsewhere', started: true }))}>Smaller towns</button>
          </div>
          {here.length > 0 && (A.kind !== 'all' || st.pc === 'Elsewhere') && (
            <div className="chips anchors" style={{ marginTop: 8 }}>
              {here.map(p => (
                <button key={p.id} type="button" className={chipCls(st.a === p.id)} onClick={() => setAnchor(p.id)}>
                  {p.label} <small>{st.pc === 'Elsewhere' ? 'town' : p.sub}</small>
                </button>
              ))}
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
            <button type="button" className={chipCls(st.g < 0)} onClick={() => go({ g: -1, k: null, started: true })}>Everything <em>{area.length}</em></button>
            {PG.map((g, gi) => kindCounts[gi] ? (
              <button key={gi} type="button" className={chipCls(st.g === gi)} onClick={() => go({ g: gi, k: null, started: true })}>
                {badge(GROUP_EMOJI[gi], gi)}{g[1]} <em>{kindCounts[gi]}</em>
              </button>
            ) : null)}
          </div>
          {st.g >= 0 && subNames.length > 1 && (
            <div className="chips subk" style={{ marginTop: 8 }}>
              <button type="button" className={chipCls(!st.k)} onClick={() => go({ k: null })}>Any</button>
              {subNames.map(k => (
                <button key={k} type="button" className={chipCls(st.k === k)} onClick={() => go({ k })}>
                  {KIND_EMOJI[k] ? `${KIND_EMOJI[k]} ` : ''}{k} <em>{subCounts[k]}</em>
                </button>
              ))}
            </div>
          )}
          <input type="search" placeholder={copy.search} aria-label="Search" value={st.q}
            onChange={e => { const q = e.target.value; setZoomed(false); setSt(s => ({ ...s, q: q.trim() ? q : '', started: s.started || !!q.trim(), sel: -1 })); }} />

          <p className="lh" ref={lhRef}>{data ? heading : ' '}</p>
          <p className="lh-note">{data ? note : ''}</p>
          <ul className="plist" ref={listRef} onMouseOver={e => {
            const li = (e.target as HTMLElement).closest<HTMLElement>('li[data-i]');
            if (li && +li.dataset.i! !== st.sel && window.matchMedia('(hover: hover)').matches) setSt(s => ({ ...s, sel: +li.dataset.i! }));
          }}>
            {shown.length ? shown.map(x => {
              const r = x.r, m = Math.round(x.d / WALK_M_PER_MIN);
              let pill = '';
              if (walking) pill = m < 1 ? 'right here' : m <= 90 ? `${m} min walk` : `${(x.d / 1609).toFixed(1)} mi`;
              else if (A.kind === 'all') pill = r[7] === 'Elsewhere' ? 'elsewhere' : r[7];
              return (
                <li key={x.i} data-i={x.i} className={x.i === st.sel ? 'sel' : undefined}>
                  <a href={r[3]} target="_blank" rel="noopener noreferrer" aria-label={`${r[0]}, open in Google Maps`}>
                    {badge(emo(r), r[4])}
                    <span className="nm">{r[8] ? <span className="st" aria-label="One of our favorites">★ </span> : null}{r[0]}</span>
                    {pill && <span className="walk">{pill}</span>}
                    <span className="kd">{r[5]}{walking && r[7] !== A.city && r[7] !== 'Elsewhere' ? ` · ${r[7]}` : ''}</span>
                    {r[6] && <span className="nt">{r[6]}</span>}
                  </a>
                </li>
              );
            }) : data ? <li className="empty">Nothing here yet. Try a longer walk, or another kind.</li> : null}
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
