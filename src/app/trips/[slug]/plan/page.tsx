import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTripBySlug } from '@/lib/supabase';
import { FinishedTrip } from '@/components/FinishedTrip';
import { showFinished } from '@/lib/finished';
import { wholeTripStays } from '@/lib/parts';
import { isOwner } from '@/lib/owner';

// The planner version of a finished trip: the itinerary as it ran. Public once
// the trip has a plan_title (the switch and the name in one); until then only
// the owner can open it, so this page renders per request (it reads the cookie).
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getTripBySlug(slug);
  // Named by where it went, never the trip's own (family) title.
  return { title: data?.trip.plan_title || 'koji', robots: { index: false } };
}

export default async function TripPlanPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getTripBySlug(slug);
  if (!data || !showFinished(data.trip)) notFound();
  if (!data.trip.plan_title && !(await isOwner())) notFound();

  const stays = wholeTripStays(data.trip, data.stays);
  return <FinishedTrip mode="plan" trip={data.trip} days={data.days} stays={stays} />;
}
