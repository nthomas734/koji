import type { Metadata } from 'next';
// Fraunces 500 and Manrope 700/800 under their own names, for these pages only
// (scripts/fetch-fonts.mjs). Then the pages' own styles, scoped under .jp-root.
import '../fonts/japan.css';
import './japan.css';

// Public pages for friends, sent by link. Kept out of search engines like the
// rest of koji, and said again here so nobody removes it from the root layout
// and opens these up by accident.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function JapanLayout({ children }: { children: React.ReactNode }) {
  // Dev only: the break-ui data switch (src/lib/japan-data.ts). The import sits
  // in a branch a production build drops, so none of it ships.
  const DevToggle = process.env.NODE_ENV === 'development'
    ? (await import('@/components/japan/DevDataToggle')).DevDataToggle
    : null;
  return <div className="jp-root">{children}{DevToggle && <DevToggle />}</div>;
}
