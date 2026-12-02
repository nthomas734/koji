'use client';

// The back link at the top of /japan/places. It says where it goes and goes
// there: the itinerary stay the map was opened from, the Japan guide, or
// Favorites, read from `?back=` (mapBack in lib/japan). The page is static, so
// the value is read in the browser; until then the link holds its place
// unseen rather than showing the wrong label for a moment. With no value, or
// one that doesn't parse, it goes to the guide.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { mapBack, type MapBack } from '@/lib/japan';

export function MapBackLink({ labels }: { labels: Record<MapBack['to'], string> }) {
  const [back, setBack] = useState<MapBack | null>(null);
  useEffect(() => {
    setBack(mapBack(new URLSearchParams(window.location.search).get('back')) ?? { to: 'guide', href: '/japan' });
  }, []);
  const b = back ?? { to: 'guide' as const, href: '/japan' };
  return (
    <Link className="back" href={b.href} style={back ? undefined : { visibility: 'hidden' }}>
      {labels[b.to]}
    </Link>
  );
}
