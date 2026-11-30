// Shared by the Japan pages (server) and the places map (client). No supabase
// import here: client code imports this file.

import { createElement, Fragment, type ReactNode } from 'react';
import type { Hue } from '@/content/japan';

/** One saved place, as public/japan/places.json stores it (see scripts/japan-places.py). */
export type PlaceRow = [
  name: string, lat: number, lng: number, url: string,
  group: number, kind: string, note: string, city: string, fav: 0 | 1,
];
export interface PlacesData {
  /** [file key, label, color] in group order. */
  groups: [string, string, string][];
  /** [city, [lat, lng]] (median of its places), most places first. */
  cities: [string, [number, number]][];
  places: PlaceRow[];
}

/** A place's emoji: its finer kind's where it has one, else its group's. */
export const KIND_EMOJI: Record<string, string> = {
  'Ramen and noodles': '🍜', 'Sushi': '🍣', 'Pizza': '🍕', 'Curry': '🍛', 'Yakitori': '🍢', 'Kushikatsu': '🍢', 'Dumplings': '🥟',
  'Seafood': '🦐', 'Tonkatsu': '🐖', 'Street food': '🍡', 'Steak': '🥩', 'Rice bowls': '🍚', 'Unagi': '🐟',
  'Hamburg steak': '🍔', 'Tacos': '🌮', 'Bao': '🥟', 'Chicken': '🍗', 'Onigiri': '🍙', 'Coffee': '☕',
  'Tea and boba': '🧋', 'Drinks': '🧃', 'Bakery': '🥐', 'Sweets': '🍰', 'Bar': '🍺', 'Sake bar': '🍶',
  'Temple or shrine': '⛩️', 'Mosque': '🕌', 'Museum': '🏛️', 'Theater': '🎭', 'Park': '🌳', 'Photo spot': '📷',
  'Amusement park': '🎡', 'Hot spring': '♨️', 'Shop': '🛍️', 'Market': '🐟', 'Bookstore': '📚',
  'Ceramics': '🏺', 'Konbini': '🏪', 'Neighborhood': '🏘️', 'Station': '🚉', 'Stadium': '🏟️',
};

/** The group color mixed 84% toward white: the badge fill on the map and its list. */
export function wash(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(c + (255 - c) * 0.84);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** CSS custom properties for a hue: --c fill, --ci ink, --cw wash. */
export function hueVars(h: Hue): Record<string, string> {
  const fill = h === 'indigo' ? 'indigo-h' : h;
  return { '--c': `var(--${fill})`, '--ci': `var(--${h}-ink)`, '--cw': `var(--${h}-wash)` };
}

export function mapsSearch(q: string): string {
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q).replace(/%20/g, '+');
}

/** "{fav} favorites" → "52 favorites". */
export function fill(s: string, vals: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
}

/** The total place count as visible text: exact under 500, then rounded down
 *  to the hundred with a plus ("500+"), so adding a place needs no copy edit.
 *  Per-group and per-city counts stay exact and don't use this. */
export function placeTotal(n: number): string {
  return n >= 500 ? `${Math.floor(n / 100) * 100}+` : String(n);
}

/** Keeps the last two words on one line (a no-wrap span, so a hyphenated
 *  address like "4-15-3 Jingumae" can't split either), so a line never ends
 *  with one word alone. A fallback for where `text-wrap: pretty` still leaves
 *  one (Chrome skips it on some short blocks); the words are unchanged. */
export function tieLast(s: string, opts?: { hyphenBreak?: boolean }): ReactNode {
  const m = /^(.*\S)\s+(\S+\s+\S+)\s*$/.exec(s);
  if (!m || s.split(/\s+/).length < 4) return s;
  const nowrap = (t: string) => createElement('span', { style: { whiteSpace: 'nowrap' } }, t);
  // hyphenBreak: the pair goes in a `.tie` span (no-wrap in japan.css) with a
  // break point after the last hyphen of its first word ("once-in-a-|lifetime
  // experience."). Where the pair is wider than its column (the favorites
  // card's narrow desktop picks), the CSS lets `.tie` wrap there instead of
  // running past the edge; the last word still never sits alone.
  const cut = opts?.hyphenBreak ? m[2].split(/\s+/)[0].lastIndexOf('-') : -1;
  if (cut > 0) return createElement(Fragment, null, m[1] + ' ', createElement('span', { className: 'tie' }, nowrap(m[2].slice(0, cut + 1)), nowrap(m[2].slice(cut + 1))));
  return createElement(Fragment, null, m[1] + ' ', nowrap(m[2]));
}
