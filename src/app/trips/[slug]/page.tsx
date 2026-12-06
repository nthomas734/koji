import { notFound } from 'next/navigation';
import { getStopPhotos, getTripBySlug, getTripSlugs } from '@/lib/supabase';
import { TripView } from '@/components/TripView';
import { familyDays, showFinished } from '@/lib/finished';
import { wholeTripStays } from '@/lib/parts';

export const revalidate = 60;

// Without this the segment cannot be prerendered and `revalidate` does nothing:
// every load ran five sequential Supabase queries and an outage gave an error
// page rather than the last good copy.
export async function generateStaticParams() {
  return (await getTripSlugs()).map(slug => ({ slug }));
}

export default async function TripPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getTripBySlug(slug);
  if (!data) notFound();

  const { trip, logistics, days, reserved } = data;
  // A stay for one traveller who has a part of their own shows on that part,
  // not here (lib/parts).
  const stays = wholeTripStays(trip, data.stays);

  // A finished trip with finished_view on opens on "what we did" (lib/finished).
  // Every other trip renders exactly as before.
  // The same page, with the planning taken out on the server: no flights,
  // options nobody took, shortlists, logistics, bookings or clock times.
  if (showFinished(trip)) {
    return (
      <TripView trip={trip} logistics={[]} days={familyDays(days, await getStopPhotos(trip.id))} stays={stays}
        finished={{ mode: 'family', planOpen: !!trip.plan_title, albumUrl: trip.album_url ?? null }} />
    );
  }

  return <TripView trip={trip} logistics={logistics} days={days} stays={stays} reserved={reserved} />;
}
