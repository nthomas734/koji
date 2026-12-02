import type { Metadata } from 'next';
import { Fragment } from 'react';
import Link from 'next/link';
import { GUIDE_PAGE, GUIDE_STRIP, SHARE, type GuideRow, type GuideSection } from '@/content/japan';
import { getJapanData } from '@/lib/japan-data';
import { count, fill, hasLongWord, hueVars, tie } from '@/lib/japan';
import { SectionStrip, ShareButtons, Speaker } from '@/components/japan/JapanBits';
import { STUDY_GUIDE_180, homeScreen } from '../icon-data';

export const metadata: Metadata = {
  title: 'Japanese study guide',
  description: 'The phrases for a trip, with how to say each one and when to use it.',
  openGraph: { title: 'Japanese study guide', description: 'The phrases for a trip, with how to say each one and when to use it.', type: 'website' },
  robots: { index: false, follow: false },
  ...homeScreen('Study Guide', '/japan-study-guide.webmanifest?v=1', STUDY_GUIDE_180),
};

/** `___` drawn as a quiet blank. With `whole`, hyphenated words stay on one
 *  line ("nan-ji"), so a syllable is never read across two lines. */
function Blanks({ s, whole = false }: { s: string; whole?: boolean }) {
  const parts = s.split(/(_{2,})/);
  return <>{parts.map((p, i) => (/^_{2,}$/.test(p) ? <span key={i} className="bl">{p}</span> : whole ? <NoBreakHyphens key={i} s={p} /> : p))}</>;
}

/** `phrase` (the romaji) names the button for VoiceOver, so every row's
 *  button is told apart; a `___` blank is read as "blank". */
function SpeakBtn({ say, phrase }: { say: string; phrase: string }) {
  const label = fill(GUIDE_PAGE.listen, { phrase: phrase.replace(/_{2,}/g, 'blank').replace(/\?$/, '') });
  return (
    <button className="speak" type="button" data-say={say} aria-label={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16.5 8.5a5 5 0 010 7" /></svg>
    </button>
  );
}

function Rows({ rows }: { rows: GuideRow[] }) {
  return (
    <ul className="rows">
      {rows.map((r, i) => (
        <li key={i}>
          <div className="tx">
            <span className="ph"><Tied s={r.ph} draw={t => <Blanks s={t} whole />} /></span>
            {r.pr && <span className="pr"><NoBreakHyphens s={r.pr} /></span>}
            <span className="en"><span>{tie(r.en, 20)}</span><span className="nat" lang="ja"><Blanks s={r.ja} /></span></span>
            {r.use && <span className="use">{tie(r.use, 22)}</span>}
          </div>
          <SpeakBtn say={r.ja} phrase={r.ph} />
        </li>
      ))}
    </ul>
  );
}

const FILL: Record<string, string> = { indigo: 'indigo-h' };

/** Keeps hyphenated words ("check-in") whole, so a narrow band never breaks them at the hyphen. */
function NoBreakHyphens({ s }: { s: string }) {
  return <>{s.split(/(\S*-\S*)/).map((p, i) => (p.includes('-') ? <span key={i} className="nobr">{p}</span> : p))}</>;
}

/** The last two words of a heading or phrase in a `.tie` span (one line from
 *  300px up, see tie() in lib/japan), each part drawn by `draw`. */
function Tied({ s, max = 16, draw }: { s: string; max?: number; draw: (t: string) => React.ReactNode }) {
  const m = /^(.*\S)\s+(\S+\s+\S+)\s*$/.exec(s);
  if (!m || m[2].length > max) return <>{draw(s)}</>;
  return <>{draw(m[1])} <span className="tie">{draw(m[2])}</span></>;
}

/** What a section holds, for its count: phrases, or the particles. */
function sectionCount(s: GuideSection): string {
  const n = s.particles?.length ?? s.rows?.length ?? 0;
  // The noun stays the one written in the content ("phrases", "example", "particles").
  const noun = s.count.replace(/^[\d,]+\s*/, '').replace(/s$/, '') || 'phrase';
  return count(n, noun);
}
const hasContent = (s: GuideSection) => !!(s.rows?.length || s.particles?.length || s.hear?.length);

export default async function StudyGuidePage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  // A section with nothing in it is left out, strip and all.
  const GUIDE_SECTIONS = (await getJapanData(searchParams)).GUIDE_SECTIONS.filter(hasContent);
  return (
    <div className="kp guide">
      <Speaker />
      <div className="kin">
        <Link className="back" href="/japan">‹ Japan</Link>
        <section className="cover small">
          <div className="nat" lang="ja">{GUIDE_PAGE.kanji}</div>
          <h1>{tie(GUIDE_PAGE.title)}</h1>
          <p>{GUIDE_PAGE.line}</p>
        </section>
        <SectionStrip className="line cities" label="Sections"
          items={GUIDE_SECTIONS.map(s => ({ id: s.id, label: GUIDE_STRIP[s.id] ?? s.title, color: `var(--${FILL[s.hue] ?? s.hue})` }))} />

        {GUIDE_SECTIONS.map(s => (
          <section key={s.id} className="city gs" id={s.id} style={hueVars(s.hue) as React.CSSProperties}>
            <header className="ch"><div className="chs"><h2 className={hasLongWord(s.title) ? 'long' : undefined}><Tied s={s.title} draw={t => <NoBreakHyphens s={t} />} /></h2><span className="ct">{sectionCount(s)}</span></div></header>
            <div className="cb">
              {s.id === 'sent' && <>
                <p className="lead">{GUIDE_PAGE.order.lead}</p>
                <div className="order">
                  {GUIDE_PAGE.order.parts.map((p, i) => <Fragment key={p}>{i > 0 && <i>+</i>}<span>{p}</span></Fragment>)}
                </div>
                <p className="lead">{GUIDE_PAGE.order.after}</p>
                <h4 className="exh">{GUIDE_PAGE.order.example}</h4>
              </>}
              {s.rows && s.rows.length > 0 && <Rows rows={s.rows} />}
              {s.particles && <>
                <table className="ptab">
                  <thead>
                    <tr>{GUIDE_PAGE.particleHead.map(h => <th key={h}>{h}</th>)}<th><span className="vh">Listen</span></th></tr>
                  </thead>
                  <tbody>
                    {s.particles.map(p => (
                      <tr key={p.kana}>
                        <td className="pj" lang="ja">{p.kana}</td>
                        <td lang="ja">{p.kana}</td>
                        <td className="pm">{p.reading}</td>
                        <td>{p.use}</td>
                        <td><span lang="ja">{p.exJa}</span> <span className="xr">({p.ex})</span></td>
                        <td className="sp"><SpeakBtn say={p.exJa} phrase={p.ex} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <ul className="pcards">
                  {s.particles.map(p => (
                    <li key={p.kana}>
                      <span className="pk" lang="ja">{p.kana}</span>
                      <span className="pm">{p.reading}</span>
                      <span className="pu">{p.use}</span>
                      <span className="px"><span className="ph2"><Blanks s={p.ex} whole /></span><span className="nat" lang="ja"><Blanks s={p.exJa} /></span></span>
                      <SpeakBtn say={p.exJa} phrase={p.ex} />
                    </li>
                  ))}
                </ul>
              </>}
              {s.hear && s.hear.length > 0 && (
                <div className="hear">
                  <h3>{GUIDE_PAGE.hear}</h3>
                  <Rows rows={s.hear} />
                </div>
              )}
            </div>
          </section>
        ))}

        <footer className="foot">
          <Link className="back" href="/japan">‹ Back to Japan</Link>
          <ShareButtons title="Japanese study guide" copy={SHARE.copy} copied={SHARE.copied} send={SHARE.send} />
        </footer>
      </div>
    </div>
  );
}
