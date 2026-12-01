import { notFound } from 'next/navigation';
import { getTripSlugs } from '@/lib/supabase';
import { getTripData } from '@/lib/trip-data';
import { TripView } from '@/components/TripView';

export const revalidate = 60;

// Without this the segment cannot be prerendered and `revalidate` does nothing:
// every load ran five sequential Supabase queries and an outage gave an error
// page rather than the last good copy.
export async function generateStaticParams() {
  return (await getTripSlugs()).map(slug => ({ slug }));
}

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  // searchParams is read only in development (?data= fixtures, lib/trip-data.ts).
  const data = await getTripData(slug, searchParams);
  if (!data) notFound();

  const { trip, logistics, days, stays, reserved } = data;

  // Dev only: the break-ui data switch. A production build drops this branch.
  const DevToggle = process.env.NODE_ENV === 'development'
    ? (await import('@/components/japan/DevDataToggle')).DevDataToggle
    : null;

  return (
    <>
      <TripView trip={trip} logistics={logistics} days={days} stays={stays} reserved={reserved} />
      {DevToggle && <DevToggle hugeLabel="30 days" />}
    </>
  );
}
