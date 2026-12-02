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
 *  (globals.css) and free to wrap under that (200% zoom). A number and its
 *  unit are joined by a no-break space. */
export function tieLabel(s: string, max = 18): ReactNode {
  // A number keeps its unit ("≈140 km", "3½ h"): no line ends on the number.
  s = s.replace(/([\d½¼¾])\s+(km|mi|m|h|hr|min)(?![\p{L}])/gu, '$1\u00a0$2');
  const t = s.trim();
  if (/^\S+\s+\S+$/.test(t) && t.length <= max) return createElement('span', { className: 'tie' }, t);
  return tie(s, max);
}

// ── CJK words ───────────────────────────────────────────────────────────────
// Chinese and Japanese have no spaces, so the browser breaks between any two
// characters: "可以用支 / 付宝吗？" splits 支付宝 (Alipay), a driver card
// reads "安达 / 仕". On the cards held up to someone (Show it, the driver
// card) lines break only between words: Intl.Segmenter finds them, and each
// goes in a `.cjk-w` span (globals.css: an inline block no wider than its
// line, so it moves whole and only a word longer than the line wraps inside).

/** Can't start a line: closing brackets and quotes, 。，、！？：；, small kana, ー. */
const LEAD_BAN = /^[\p{Pe}\p{Pf}\p{Po}々〻ゝゞヽヾーぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ]/u;
/** Can't end a line: opening brackets and quotes. */
const TRAIL_BAN = /[\p{Ps}\p{Pi}]$/u;
/** A number stays whole, with its block numbers ("2-7-2", "〒160-0023"), a
 *  train's letter ("G1307") and the unit after it ("88号", "18號", "3楼"). */
const NUMBER = /((?:〒|[A-Za-z]+)?[0-9０-９]+(?:[-－‐ー][0-9０-９]+)*(?:丁目|番地|[号號楼樓层層室座栋棟幢弄番階])?)/;
const CJK = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/u;
const KATA = /^[\p{sc=Katakana}ー]+$/u;
const HIRA = /^[\p{sc=Hiragana}ー]+$/u;
/** One character the dictionary left alone that belongs to the word before
 *  it (黄浦|区, 嵩山|路, を) or after it (请, 大都会, お会計). */
const JOINS_LEFT = new Set([...'区區市省县縣镇鎮乡鄉村路街道巷号號楼樓层層室座店馆館寺站园園门門畔了们們的个個位份都府県町郡をはがでにのもとへやねよか']);
const JOINS_RIGHT = new Set([...'请請第不大小新老おご']);
/** Question and mood particles stand as their own word (with their
 *  punctuation), so "支付宝 / 吗？" can go to a third line at 200% zoom. */
const STANDS_ALONE = new Set([...'吗嗎呢吧啊']);
const PARTICLE = /^[もはがをにでとへやか]/u;

const isSpace = (s: string) => /^\s+$/.test(s);
const len = (s: string) => [...s].length;

/** The text cut into unbreakable words, punctuation held to its word, spaces
 *  as their own items. Null where the browser has no Intl.Segmenter.
 *  The browsers' dictionary cuts some words short (支付|宝, 安达|仕, 黄浦|区,
 *  くだ|さい), so a character left on its own joins a neighbour: by the lists
 *  above, else the shorter side; and katakana runs and Japanese verb endings
 *  are put back together. */
export function cjkWords(text: string, lang: string): string[] | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Seg = (Intl as any).Segmenter;
  if (typeof Seg !== 'function') return null;
  let seg: { segment: (s: string) => Iterable<{ segment: string }> };
  try { seg = new Seg(lang, { granularity: 'word' }); } catch { return null; }
  const ja = lang.startsWith('ja');

  type Piece = { s: string; num?: boolean };
  const raw: Piece[] = [];
  text.split(NUMBER).forEach((part, i) => {
    if (!part) return;
    if (i % 2) { raw.push({ s: part, num: true }); return; }
    for (const { segment } of seg.segment(part)) {
      const last = raw[raw.length - 1];
      const tail = last && !last.num ? last.s : '';
      if (KATA.test(tail) && KATA.test(segment)) last.s += segment;
      else if (ja && /\p{sc=Hiragana}$/u.test(tail) && len(tail) > 1 && HIRA.test(segment)
        && !PARTICLE.test(segment) && len(tail + segment) <= 7) last.s += segment;
      else raw.push({ s: segment });
    }
  });

  const lone = (p?: Piece) => !!p && !p.num && len(p.s) === 1 && CJK.test(p.s);
  const word = (p?: Piece) => !!p && !isSpace(p.s) && !LEAD_BAN.test(p.s) && !TRAIL_BAN.test(p.s);
  const out: string[] = [];
  let glue = false, carry = false;
  raw.forEach((p, i) => {
    const s = p.s;
    if (isSpace(s)) { out.push(s); glue = carry = false; return; }
    let dir = 0;
    if (lone(p)) {
      const prev = raw[i - 1], next = raw[i + 1];
      const prevLen = out.length ? len(out[out.length - 1]) : 0;
      if (STANDS_ALONE.has(s)) dir = 0;
      else if (JOINS_LEFT.has(s) && word(prev)) dir = -1;
      else if (JOINS_RIGHT.has(s) && word(next)) dir = 1;
      else if (!word(prev) || carry) dir = word(next) ? 1 : 0;
      else if (!word(next)) dir = -1;
      else if (lone(next) && (JOINS_LEFT.has(next!.s) || STANDS_ALONE.has(next!.s))) dir = -1;
      else dir = len(next!.s) < prevLen ? 1 : -1;
    }
    const last = out.length - 1;
    if (last >= 0 && !isSpace(out[last]) && (glue || carry || LEAD_BAN.test(s) || dir === -1)) out[last] += s;
    else out.push(s);
    carry = dir === 1;
    glue = TRAIL_BAN.test(out[out.length - 1]);
  });
  return out;
}

/** Characters in the longest word (at least 1). */
export function longestWordChars(words: string[] | null, text: string): number {
  const list = words ?? text.split(/\s+/);
  return Math.max(1, ...list.filter(w => !isSpace(w)).map(w => [...w].length));
}

/** The words as `.cjk-w` spans; the plain text where there is no segmenter. */
export function cjkWordSpans(text: string, words: string[] | null): ReactNode {
  if (!words) return text;
  return words.map((w, i) => (isSpace(w) ? w : createElement('span', { key: i, className: 'cjk-w' }, w)));
}

/** The narrowest line, in characters, that sets the words in `lines` lines or
 *  fewer (at least the longest word). Used to size the Show it characters. */
export function lineWidthFor(words: string[], lines: number): number {
  const lens = words.map(w => [...w].length);
  const total = lens.reduce((a, b) => a + b, 0);
  for (let w = Math.max(1, ...lens); w < total; w++) {
    let n = 1, cur = 0;
    for (let i = 0; i < words.length; i++) {
      if (isSpace(words[i])) { if (cur) cur += lens[i]; continue; }
      if (cur && cur + lens[i] > w) { n++; cur = 0; }
      cur += lens[i];
    }
    if (n <= lines) return w;
  }
  return Math.max(1, total);
}
