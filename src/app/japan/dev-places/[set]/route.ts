// DEV ONLY: the stress-test places for /japan/places?data=worst|empty|one|huge
// (see src/lib/japan-data.ts). A 404 in production; the fixture import sits in
// a branch a production build drops.

import placesJson from '../../../../../public/japan/places.json';
import type { PlacesData } from '@/lib/japan';
import { DATA_SETS, type DataSet } from '@/lib/japan-data';

export async function GET(_req: Request, { params }: { params: Promise<{ set: string }> }) {
  if (process.env.NODE_ENV === 'development') {
    const { set } = await params;
    if ((DATA_SETS as readonly string[]).includes(set)) {
      const { placesFixture } = await import('@/dev/japan-fixtures');
      return Response.json(placesFixture(set as DataSet, placesJson as unknown as PlacesData));
    }
  }
  return new Response('Not found', { status: 404 });
}
