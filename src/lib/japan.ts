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

/** Where the map's back link goes, from its `back` query value:
 *    guide                     the Japan guide (/japan)
 *    fav                       Favorites
 *    t:<slug>[/<part>][@<id>]  a trip page (or one of its parts), at stay <id>
 *  Anything else is null and the caller uses its default. The href is built
 *  here from the matched pieces, never taken from the value, so the link can
 *  only ever point inside koji. */
export type MapBack = { to: 'guide' | 'fav' | 'trip'; href: string };
const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*';
const TRIP_BACK = new RegExp(`^t:(${SLUG})(?:/(${SLUG}))?(?:@(\\d{1,9}))?$`);
export function mapBack(v: string | null | undefined): MapBack | null {
  if (!v) return null;
  if (v === 'guide') return { to: 'guide', href: '/japan' };
  if (v === 'fav') return { to: 'fav', href: '/japan/favorites' };
  const m = v.length <= 120 ? TRIP_BACK.exec(v) : null;
  if (!m) return null;
  return { to: 'trip', href: `/trips/${m[1]}${m[2] ? `/${m[2]}` : ''}${m[3] ? `#stay-${m[3]}` : ''}` };
}

/** The map opened on Near me with the 15 minute walk, its back link going to
 *  `back` (a value mapBack reads: "t:<slug>" or "t:<slug>/<part>"). Today's
 *  day header on a Japan trip links here. */
export function nearMeHref(back: string): string {
  return `/japan/places?from=me&walk=15&back=${encodeURIComponent(back)}`;
}

/** "{fav} favorites" → "52 favorites". */
export function fill(s: string, vals: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
}

/** The total place count as visible text: exact under 500, then rounded down
 *  to the hundred with a plus ("500+"), so adding a place needs no copy edit.
 *  Per-group and per-city counts stay exact and don't use this. */
export function placeTotal(n: number): string {
  return n >= 500 ? `${num(Math.floor(n / 100) * 100)}+` : num(n);
}

/** A count as visible text, with thousands separators ("1,284"). */
export function num(n: number): string {
  return n.toLocaleString('en-US');
}

/** "1 place", "0 places", "1,284 places". */
export function count(n: number, noun: string, plural = noun + 's'): string {
  return `${num(n)} ${n === 1 ? noun : plural}`;
}

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** A small count spelled out in copy ("eight"), digits from 13 on. */
export function numberWord(n: number): string {
  return NUMBER_WORDS[n] ?? num(n);
}

/** Keeps the last two words on one line (a no-wrap span, so a hyphenated
 *  address like "4-15-3 Jingumae" can't split either), so a line never ends
 *  with one word alone. A fallback for where `text-wrap: pretty` still leaves
 *  one (Chrome skips it on some short blocks); the words are unchanged. */
export function tieLast(s: string): ReactNode {
  const m = /^(.*\S)\s+(\S+\s+\S+)\s*$/.exec(s);
  if (!m || s.split(/\s+/).length < 4) return s;
  return createElement(Fragment, null, m[1] + ' ', createElement('span', { style: { whiteSpace: 'nowrap' } }, m[2]));
}

/** True when a title holds a word too long for a side band at full size
 *  ("Aizuwakamatsu"): the band sets it a size down instead of cutting it. */
export function hasLongWord(s: string, max = 10): boolean {
  return s.split(/\s+/).some(w => w.length > max);
}

/** For short headings and labels, where `text-wrap: balance` still leaves one
 *  word alone ("Japanese for / travelers": balance evens the lines, it doesn't
 *  avoid orphans): the last two words go in a `.tie` span, kept on one line
 *  from 300px up (japan.css). Narrower than that (200% zoom) the words wrap
 *  freely, so a tie never pushes text out of its box. Skipped when the two
 *  words are too long to sit together (`max` characters). */
export function tie(s: string, max = 18): ReactNode {
  const m = /^(.*\S)\s+(\S+\s+\S+)\s*$/.exec(s);
  if (!m || m[2].length > max) return s;
  return createElement(Fragment, null, m[1] + ' ', createElement('span', { className: 'tie' }, m[2]));
}

