import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getTripBySlug } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// DEV ONLY (break-ui on the trip pages, 2026-11-30). The owner overlays for a
// ?data= fixture: verdict stamps, koma shots and Book ahead rows keyed to the
// fixture's stop ids (src/dev/trip-fixtures.ts). Read-only: it never writes and
// never reads a private table. 404 in production.
export async function GET(req: Request) {
  if (process.env.NODE_ENV !== 'development') return new NextResponse(null, { status: 404 });
  // Same gate as /api/verdicts and /api/koma/shots: a guest gets 401 and sees no overlay.
  if ((await cookies()).get('koji_admin')?.value !== process.env.ADMIN_PASSWORD) return new NextResponse(null, { status: 401 });
  const u = new URL(req.url);
  const set = u.searchParams.get('set') ?? '';
  const slug = u.searchParams.get('slug') ?? '';
  const kind = u.searchParams.get('kind') ?? '';
  const real = await getTripBySlug(slug);
  if (!real) return new NextResponse(null, { status: 404 });
  const { tripFixture, ownerFixture } = await import('@/dev/trip-fixtures');
  const fx = tripFixture(set as 'worst', real);
  const own = ownerFixture(set as 'worst', fx);
  if (kind === 'verdicts') return NextResponse.json({ verdicts: own.verdicts });
  if (kind === 'koma') return NextResponse.json({ shots: own.shots, carry: own.carry });
  if (kind === 'book') return NextResponse.json({ rows: own.book });
  return new NextResponse(null, { status: 400 });
}
