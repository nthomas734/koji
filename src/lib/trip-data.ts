// The data a trip page renders, gathered in one place so a dev-only
// `?data=worst|empty|one|huge` can swap it for a stress-test fixture
// (src/dev/trip-fixtures.ts, the break-ui pass on the trip pages, 2026-11-30).
// Same pattern as src/lib/japan-data.ts.
//
// In production this always returns the real trip: the param is read only when
// NODE_ENV is 'development', and that branch (with the fixture import) is dead
// code in a production build. searchParams is only awaited inside that branch,
// so the page stays prerendered.

import { getTripBySlug } from '@/lib/supabase';

export const TRIP_DATA_SETS = ['demo', 'worst', 'empty', 'one', 'huge'] as const;
export type TripDataSet = (typeof TRIP_DATA_SETS)[number];

export type TripData = NonNullable<Awaited<ReturnType<typeof getTripBySlug>>>;

type SP = Promise<Record<string, string | string[] | undefined>> | undefined;

export async function getTripData(slug: string, searchParams?: SP): Promise<TripData | null> {
  const real = await getTripBySlug(slug);
  if (process.env.NODE_ENV === 'development' && searchParams && real) {
    const raw = (await searchParams).data;
    const set = (Array.isArray(raw) ? raw[0] : raw) as TripDataSet | undefined;
    if (set && set !== 'demo' && (TRIP_DATA_SETS as readonly string[]).includes(set)) {
      const { tripFixture } = await import('@/dev/trip-fixtures');
      return tripFixture(set, real);
    }
  }
  return real;
}
