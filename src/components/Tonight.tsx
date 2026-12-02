'use client';

import { useState } from 'react';
import type { Stay } from '@/lib/supabase';
import { stayTone } from './Stays';
import { appleDirectionsUrl, cjkDress, dressFor, driverLang, type CjkDress } from '@/lib/maps';
import { cjkFont } from '@/lib/dress';
import { useAppleMaps } from './MapsContext';
import { Placard, PlacardRule } from './Placard';
import { cjkWordSpans, cjkWords, longestWordChars, tieLabel } from '@/lib/textFit';

// Logistics opens on where you sleep tonight (review D), with the two things
// you need at a taxi rank: directions, and the address in Japanese to show.

const dirUrl = (q: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}&travelmode=transit`;

// What the driver card says, and the country code for the desk phone, by the
// script the card is in (China trips: Simplified on the mainland, Traditional
// in Hong Kong).
const DRIVER_ASK = { 'ja': 'ここまでお願いします', 'zh-Hans': '请带我去这里', 'zh-Hant': '請帶我去這裡' } as const;
const DIAL = { 'ja': '+81', 'zh-Hans': '+86', 'zh-Hant': '+852' } as const;

/** `tz` is the stay's (the time zone of its first night); it picks the card's language.
 *  `prev`/`next` are the neighbouring stays, shown on the platform sign (Japan and China only). */
export function TonightCard({ stay, label, tz, prev, next }: { stay: Stay; label: string; tz?: string | null; prev?: Stay | null; next?: Stay | null }) {
  const [driver, setDriver] = useState(false);
  const apple = useAppleMaps();
  const lang = driverLang(tz);
  const directions = apple
    ? appleDirectionsUrl(stay.hotel_ja || stay.hotel_query || stay.hotel || stay.address_en || stay.place)
    : dirUrl(stay.address_en || stay.hotel_query || stay.hotel || stay.place);
  const tone = stayTone(stay, null);
  // Japan and China only: an Italian stay keeps the plain eyebrow.
  const dress = cjkDress(dressFor(tz));
  const btn: React.CSSProperties = {
    flex: 1, textAlign: 'center', padding: '10px 8px', borderRadius: 10, fontSize: 14, fontWeight: 600,
    border: `1px solid color-mix(in srgb, ${tone} 45%, transparent)`, color: 'var(--ink)', background: 'var(--surface)',
    cursor: 'pointer', textDecoration: 'none', fontFamily: 'inherit',
  };
  return (
    <div style={{
      marginBottom: 16, padding: '14px 16px', borderRadius: 16,
      background: `color-mix(in srgb, ${tone} 14%, var(--surface))`,
      border: `1px solid color-mix(in srgb, ${tone} 40%, transparent)`,
    }}>
      {dress && stay.local_name
        ? <PlatformSign stay={stay} label={label} dress={dress} tone={tone} prev={prev} next={next} />
        : (
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: tone }}>
        {label} · {stay.place}
      </div>
        )}
      <div style={{ fontSize: 19, fontWeight: 600, marginTop: 4, color: 'var(--ink)', overflowWrap: 'anywhere' }}>{keepCjk(stay.hotel ?? '')}</div>
      {stay.address_en && <div style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 4, lineHeight: 1.45, textWrap: 'pretty' }}>{tieLabel(stay.address_en)}</div>}
      {stay.address_ja && <div style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 2 }} lang={lang}>{stay.address_ja}</div>}
      <div style={{ fontSize: 13, color: 'var(--ink-3)', marginTop: 6, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {stay.phone && <a href={`tel:${DIAL[lang]}${stay.phone.replace(/^0/, '').replace(/[-\s]/g, '')}`} style={{ color: 'inherit', textDecoration: 'underline' }}>{stay.phone}</a>}
        {stay.desk_hours && <span>{stay.desk_hours}</span>}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <a href={directions} target="_blank" rel="noopener noreferrer" style={btn}>Directions</a>
        {stay.address_ja && <button type="button" onClick={() => setDriver(true)} style={btn}>Show to driver</button>}
      </div>
      {driver && <DriverCard stay={stay} lang={lang} onClose={() => setDriver(false)} />}
    </div>
  );
}

// China's railway blue, the colour of the band on every station board there.
const RAILWAY_BLUE = '#2B5C9A';

/**
 * The station name board (destination dress, step 2): where you sleep in big
 * letters, where you came from on the left of the band and where you go next
 * on the right. Japan is round-cornered with the band in the stay colour;
 * China is square with railway blue. Replaces the mono eyebrow, whose wording
 * stays as the small line above the name.
 */
function PlatformSign({ stay, label, dress, tone, prev, next }: {
  stay: Stay; label: string; dress: CjkDress; tone: string; prev?: Stay | null; next?: Stay | null;
}) {
  const ja = dress === 'ja';
  const font = cjkFont(dress);
  // Each end is one line, the characters first in from the arrow. When the
  // English name won't fit beside them it drops to a second line that the
  // side clips, so the sign shows only the characters ("◀ 遇龙河"), never
  // "Yulong …": the characters are what you match on the platform, and the
  // English is in the card's title. (Right side: row-reverse, so the English
  // is still the item that drops.)
  const side = (st: Stay | null | undefined, dir: 'l' | 'r') => {
    if (!st) return <span />;
    const local = st.local_name && <b lang={dress} style={{ fontFamily: font, fontWeight: 700, fontSize: 14, margin: '0 4px' }}>{st.local_name}</b>;
    const latin = st.place && <span>{st.place}</span>;
    return (
      <span style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', minWidth: 0, height: 20, lineHeight: '20px', overflow: 'hidden',
        flexDirection: dir === 'l' ? 'row' : 'row-reverse', justifyContent: 'flex-start',
      }}>
        <span aria-hidden>{dir === 'l' ? '◀' : '▶'}</span>{local}{latin}
      </span>
    );
  };
  return (
    <div style={{
      background: '#FFFFFF', border: '1px solid var(--border-mid)', borderRadius: ja ? 10 : 3,
      textAlign: 'center', overflow: 'hidden', marginBottom: 10,
    }}>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase', color: tone, paddingTop: 10 }}>
        {label}
      </div>
      <div lang={dress} style={{
        fontFamily: font, fontSize: 38, lineHeight: 1.1, paddingTop: 2, color: 'var(--ink)',
        fontWeight: ja ? 700 : 900, letterSpacing: ja ? '0.14em' : '0.2em', paddingLeft: ja ? '0.14em' : '0.2em',
      }}>{stay.local_name}</div>
      <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: 14, letterSpacing: '0.04em', color: 'var(--ink-2)', padding: '2px 0 10px' }}>
        {stay.place}
      </div>
      {/* Under 260px (200% zoom) the two ends stack instead of cutting the names. */}
      <div className="sign-band" style={{
        background: ja ? tone : RAILWAY_BLUE, color: '#FFFFFF', display: 'grid', gridTemplateColumns: '1fr 1fr',
        gap: 8, padding: '7px 12px', fontSize: 12.5, whiteSpace: 'nowrap', minHeight: 18,
      }}>
        {side(prev, 'l')}{side(next, 'r')}
      </div>
    </div>
  );
}

/** The characters in a mixed name ("Hyatt Regency … 重庆解放碑凯悦酒店") move
 *  as one piece, breaking only at the space before them (anywhere if they
 *  alone are wider than the card). A name with none renders as before. */
function keepCjk(s: string): React.ReactNode {
  return s.split(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々・（）]+)/u).map((part, i) =>
    i % 2 ? <span key={i} style={{ wordBreak: 'keep-all' }}>{part}</span> : part);
}

/** Without the segmenter: block numbers and postcodes ("2-7-2", "〒160-0023")
 *  never split across lines. */
function keepNumbers(s: string): React.ReactNode {
  return s.split(/(〒?[0-9０-９]+(?:[-－‐ー][0-9０-９]+)+)/).map((part, i) =>
    i % 2 ? <span key={i} style={{ whiteSpace: 'nowrap' }}>{part}</span> : part);
}

/** The hotel's name and, when it has one, the bracketed part after it
 *  ("（豫园老街店）", "(Xintiandi)"), which goes on its own smaller line: the
 *  driver needs the hotel first and the building second. */
function splitBracket(s: string): [string, string] {
  const m = /^(.+?)\s*([（(].*)$/.exec(s);
  return m ? [m[1], m[2]] : [s, ''];
}

/** Full screen on the shared placard, big enough to hold up to a taxi window. */
export function DriverCard({ stay, lang = 'ja', onClose }: { stay: Stay; lang?: keyof typeof DRIVER_ASK; onClose: () => void }) {
  const font = cjkFont(lang);
  const [hotel, hotelSub] = splitBracket(stay.hotel_ja || stay.hotel || '');
  const address = stay.address_ja ?? '';
  // A driver reads the hotel whole: it breaks only between words
  // (cjkWords: "上海新天地 / 安达仕酒店", never "安达 / 仕"; a Japanese name
  // typed with spaces at its spaces), never with a small kana, ー or closing
  // punctuation first on a line. It is sized so its longest word fits the
  // card (76px of frame), but never under 24px: past that it wraps instead.
  // Counted per character, wide (CJK) or not, so Latin names are sized safely too.
  const hotelWords = cjkWords(hotel, lang);
  const subWords = hotelSub ? cjkWords(hotelSub, lang) : null;
  const addressWords = cjkWords(address, lang);
  const longest = longestWordChars(hotelWords, hotel);
  const strict: React.CSSProperties = { lineBreak: 'strict', overflowWrap: 'anywhere' };
  // Without the segmenter: the old rule, breaks only at spaces.
  const keepAll: React.CSSProperties = hotelWords ? {} : { wordBreak: 'keep-all' };
  return (
    <Placard label={`Show to driver\u00a0· ${stay.place}`} seal={lang === 'zh-Hans' ? '车' : '車'} sealLang={lang} sealFont={font} onClose={onClose}>
      <div style={{ fontSize: 17, opacity: 0.7, fontFamily: font }} lang={lang}>{DRIVER_ASK[lang]}</div>
      <div lang={lang} style={{
        fontFamily: font, fontWeight: 700, lineHeight: 1.25, ...strict, ...keepAll, textWrap: 'balance',
        fontSize: `max(24px, min(clamp(30px, 9vw, 52px), calc((100vw - 76px) / ${longest})))`,
      }}>
        {cjkWordSpans(hotel, hotelWords)}
        {hotelSub && (
          <span style={{ display: 'block', fontSize: 'max(18px, 0.62em)', lineHeight: 1.35, marginTop: 4, textWrap: 'balance', ...(subWords ? {} : { wordBreak: 'keep-all' }) }}>
            {cjkWordSpans(hotelSub, subWords)}
          </span>
        )}
      </div>
      <PlacardRule />
      {/* An address breaks between its words, its numbers whole with their unit
          ("上海市 / 黄浦区 / 嵩山路 / 88号"). */}
      <div lang={lang} style={{ fontFamily: font, fontSize: 'clamp(22px, 6.5vw, 36px)', lineHeight: 1.45, ...strict }}>{addressWords ? cjkWordSpans(address, addressWords) : keepNumbers(address)}</div>
      {stay.phone && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '0.16em', textTransform: 'uppercase', opacity: 0.45 }}>Tel</span>
          <span style={{ fontSize: 22, fontFamily: 'var(--font-mono)' }}>{stay.phone}</span>
        </div>
      )}
    </Placard>
  );
}
