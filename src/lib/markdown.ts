import { marked } from 'marked';

// marked v12 enables GFM strikethrough by default, which treats a single ~
// as strikethrough once two of them appear in one string ("~8:20am ... ~7:45am"
// rendered as "8:20am ... 7:45am"). Escape every lone tilde before parsing;
// a real ~~strike~~ still works.
function escapeLoneTildes(md: string): string {
  return md.replace(/(^|[^~\\])~(?!~)/g, '$1\\~');
}

/**
 * Every link opens in a new tab — except an in-page anchor, which must not.
 * The reference shelf cross-links its own sections (`#close-focus`), and
 * `target="_blank"` on those opened a second copy of the page instead of
 * scrolling.
 */
function externalise(html: string): string {
  return html.replace(/<a href="([^"]*)"/g, (whole, href: string) =>
    href.startsWith('#')
      ? whole
      : `<a target="_blank" rel="noopener noreferrer" href="${href}"`);
}

/**
 * The last two words of each paragraph, line and list item go in a `.tie`
 * span (globals.css: one line from 300px up), so a body never ends on one
 * word alone where `text-wrap: pretty` still leaves one. Only plain words:
 * a paragraph that ends in a link or other markup is left as it is. Narrower
 * than 300px (200% zoom) the pair wraps freely and never overflows its box.
 */
function tieTails(html: string): string {
  return html.replace(/(^|[\s>])([^\s<>]+) ([^\s<>]+)(?=\s*(?:<br\s*\/?>|<\/li>|<ul\b|$))/g,
    (whole, pre: string, a: string, b: string) => (a.length + b.length > 20 ? whole : `${pre}<span class="tie">${a} ${b}</span>`));
}

/**
 * A short hyphenated word ("Mid-Levels", "HKG-7QX2M9PLR4TB") goes in a `.nbh`
 * span (globals.css), so it never breaks at its hyphen into "Mid- / Levels".
 * Text only, never inside a tag or a URL. Up to 12 characters it holds at
 * every width; 13 to 24 (`.nbh-long`) from 300px up, free to wrap under that
 * (200% zoom) so it never overflows. Longer ones are left alone.
 */
const HYPHENATED = /(?<![\p{L}\p{N}/.:@#=_&-])[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)+(?![\p{L}\p{N}/_-])/gu;
function keepHyphens(html: string): string {
  return html.split(/(<[^>]*>)/).map((part, i) => (i % 2 ? part : part.replace(HYPHENATED,
    w => (w.length > 24 ? w : `<span class="${w.length > 12 ? 'nbh nbh-long' : 'nbh'}">${w}</span>`)))).join('');
}

const inline = (md: string) => keepHyphens(tieTails(marked.parseInline(escapeLoneTildes(md)) as string));
const BULLET = /^[-*•]\s+/;

/**
 * Inline markdown, plus one block: a run of bullet lines ("- x", or the older
 * "<br>• x" bodies) becomes a real <ul>, so a "pick one" list reads as a list
 * and wraps under its own text instead of under the bullet.
 */
export function renderMd(md: string): string {
  if (!md) return '';
  const lines = md.replace(/<br>\s*•\s*/g, '\n• ').split('\n');
  if (!lines.some(l => BULLET.test(l.trim()))) return externalise(inline(md));
  let html = '';
  let para: string[] = [];
  let items: string[] = [];
  const flushPara = () => {
    const text = para.join('\n').replace(/(<br>\s*)+$/, '').trim();
    if (text) html += inline(text);
    para = [];
  };
  const flushList = () => {
    if (items.length) html += `<ul class="md-list">${items.map(i => `<li>${inline(i)}</li>`).join('')}</ul>`;
    items = [];
  };
  for (const raw of lines) {
    const l = raw.trim();
    if (BULLET.test(l)) { flushPara(); items.push(l.replace(BULLET, '')); }
    else { flushList(); para.push(raw); }
  }
  flushPara();
  flushList();
  return externalise(html);
}

/**
 * Block-level markdown — paragraphs, lists, headings.
 *
 * `renderMd` is deliberately inline-only: koji's bodies are single paragraphs
 * that use `<br><br>` for spacing, and wrapping them in <p> would double it.
 * koma's carry notes are the exception — they argue a case in several
 * paragraphs and a bullet list, so they get a real block parse.
 */
export function renderBlockMd(md: string): string {
  if (!md) return '';
  return externalise(marked.parse(escapeLoneTildes(md), { async: false }) as string);
}
