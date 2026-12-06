import { notFound } from 'next/navigation';
import { getStopPhotos, getTripBySlug, getTripPartParams } from '@/lib/supabase';
import { findPart, partEnds, slicePart } from '@/lib/parts';
import { familyDays, showFinished } from '@/lib/finished';
import { TripView } from '@/components/TripView';

export const revalidate = 60;

// One page per part, prerendered like the whole trip. Saved to an iPhone home
// screen from here, the icon opens straight to this part.
export async function generateStaticParams() {
  return getTripPartParams();
}

export default async function TripPartPage({
  params,
}: {
  params: Promise<{ slug: string; part: string }>;
}) {
  const { slug, part: key } = await params;
  const data = await getTripBySlug(slug);
  if (!data) notFound();
  const part = findPart(data.trip, key);
  if (!part) notFound();

  const { trip, logistics, days, stays, reserved } = slicePart(data, part);

  // The first and last lines of a dressed trip (itte kimasu / tadaima) belong
  // to the trip's own first and last days, so a part shows them only if it
  // contains those days.
  const ends = partEnds(data.trip, data.days.length, part);

  // A finished trip's part is the family version of those days, like the
  // whole trip's link (lib/finished): no flights, bookings or logistics.
  if (showFinished(data.trip)) {
    return (
      <TripView trip={trip} logistics={[]} days={familyDays(days, await getStopPhotos(data.trip.id))} stays={stays}
        part={{ key: part.key, label: part.label, wholeHref: `/trips/${slug}`, ...ends }}
        finished={{ mode: 'family', planOpen: !!data.trip.plan_title, albumUrl: data.trip.album_url ?? null }} />
    );
  }

  return (
    <TripView
      trip={trip}
      logistics={logistics}
      days={days}
      stays={stays}
      reserved={reserved}
      part={{ key: part.key, label: part.label, wholeHref: `/trips/${slug}`, ...ends }}
    />
  );
}
