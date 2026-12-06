import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getStopPhotos, getTripBySlug } from '@/lib/supabase';
import { TripView } from '@/components/TripView';
import { planShape, showFinished } from '@/lib/finished';
import { findPart, partEnds, slicePart } from '@/lib/parts';
import { isOwner } from '@/lib/owner';

// The planner version of one part of a finished trip (/trips/<slug>/plan/<part>):
// the part's days as they ran, shaped like /trips/<slug>/plan. Open on the
// same switch as the whole planner (plan_title); owner only until then.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getTripBySlug(slug);
  return { title: data?.trip.plan_title || 'koji', robots: { index: false } };
}

export default async function TripPartPlanPage({ params }: { params: Promise<{ slug: string; part: string }> }) {
  const { slug, part: key } = await params;
  const data = await getTripBySlug(slug);
  if (!data || !showFinished(data.trip)) notFound();
  if (!data.trip.plan_title && !(await isOwner())) notFound();
  const part = findPart(data.trip, key);
  if (!part) notFound();

  const sliced = slicePart(data, part);
  const plan = planShape(sliced.trip, sliced.days, sliced.stays, await getStopPhotos(data.trip.id));
  return (
    <TripView trip={plan.trip} logistics={[]} days={plan.days} stays={plan.stays}
      part={{ key: part.key, label: part.label, wholeHref: `/trips/${slug}/plan`, ...partEnds(data.trip, data.days.length, part) }}
      finished={{ mode: 'plan', planOpen: !!data.trip.plan_title, albumUrl: null }} />
  );
}
