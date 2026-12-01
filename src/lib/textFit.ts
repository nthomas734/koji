// Rough width, in em, of the widest word in a Latin string set in the serif
// (Fraunces). Used to size a line so its longest word always fits its box
// instead of being cut or ellipsized ("Kanaza…", "onegaishima"). It errs a
// little wide on purpose: measured Fraunces runs 0.44–0.62em a letter.
import { createElement, type ReactNode } from 'react';
import { tie } from './japan';

const NARROW = /[iljtfrI.,'’:;!|]/;
const WIDE = /[mwMW]/;

function wordEm(w: string): number {
  let em = 0;
  for (const ch of w) {
    if (NARROW.test(ch)) em += 0.33;
    else if (WIDE.test(ch)) em += 0.85;
    else if (/\p{Lu}/u.test(ch)) em += 0.7;
    else em += 0.58;
  }
  return em;
}

/** The widest word across all the strings, in em (at least 1). */
export function longestWordEm(...texts: string[]): number {
  let max = 1;
  for (const t of texts) for (const w of t.split(/\s+/)) max = Math.max(max, wordEm(w));
  return +max.toFixed(2);
}

/** `tie()` for trip-page labels, which also holds a two-word label whole
 *  ("Odakyu line", "limited express"): a `.tie` span, one line from 300px up
 *  (globals.css) and free to wrap under that (200% zoom). */
export function tieLabel(s: string, max = 18): ReactNode {
  const t = s.trim();
  if (/^\S+\s+\S+$/.test(t) && t.length <= max) return createElement('span', { className: 'tie' }, t);
  return tie(s, max);
}
