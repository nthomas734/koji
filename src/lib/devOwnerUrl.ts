// Dev only (break-ui on the trip pages, 2026-11-30). Kept apart from
// lib/trip-data.ts, which imports the Supabase client: the client hooks import
// this, and must never pull lib/supabase.ts into the trip page bundle.

/** Dev only: where the owner hooks (verdicts, koma, book ahead) fetch from while
 *  a fixture is showing, so the private overlays match the fixture's stops.
 *  Returns null in production and whenever the page shows real data. */
export function devOwnerUrl(kind: 'verdicts' | 'koma' | 'book'): string | null {
  if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return null;
  const set = new URLSearchParams(window.location.search).get('data');
  if (!set || set === 'demo') return null;
  const m = window.location.pathname.match(/^\/trips\/([^/]+)/);
  if (!m) return null;
  return `/api/dev-trip-owner?set=${encodeURIComponent(set)}&slug=${encodeURIComponent(m[1])}&kind=${kind}`;
}
