// ─────────────────────────────────────────────────────────────────────────────
// The saved Japan places as KML, one file per group, for the one shared
// Google My Maps map: /japan/places/restaurants.kml, coffee.kml, … areas.kml.
//
// My Maps takes at most 10 layers and each imported file becomes one, so the
// nine groups are nine files. Import each once at mymaps.google.com (Create a
// new map → Import, one layer per file), share the map as "anyone with the
// link can view", and put its link in ONE_MAP_URL in src/content/japan.ts.
// When the places change, delete the changed layers and import them again.
//
// Same shape as /api/koma/kml (one style per colour, aabbggrr, a short note
// per pin), but it reads only public/japan/places.json. It never touches the
// koma tables or any database. Static: built once per deploy.
// ─────────────────────────────────────────────────────────────────────────────

import placesJson from '../../../../../public/japan/places.json';
import type { PlacesData } from '@/lib/japan';

export const dynamic = 'force-static';
export const dynamicParams = false;

const DATA = placesJson as unknown as PlacesData;

export function generateStaticParams() {
  return DATA.groups.map(([key]) => ({ group: `${key}.kml` }));
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** #C0391F → ff1f39c0, the aabbggrr KML wants. */
function kmlColor(hex: string): string {
  const h = hex.replace('#', '').toLowerCase();
  return `ff${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`;
}

export async function GET(_req: Request, { params }: { params: Promise<{ group: string }> }) {
  const { group } = await params;
  const key = group.replace(/\.kml$/, '');
  const gi = DATA.groups.findIndex(([k]) => k === key);
  if (gi < 0 || !group.endsWith('.kml')) return new Response('Not found', { status: 404 });
  const [, label, color] = DATA.groups[gi];

  const rows = DATA.places
    .filter(p => p[4] === gi)
    .sort((a, b) => (b[8] - a[8]) || a[7].localeCompare(b[7]) || a[0].localeCompare(b[0]));

  const placemark = (p: (typeof rows)[number]) => {
    const [name, lat, lng, url, , kind, note, city, fav] = p;
    const lines = [
      [kind, city === 'Elsewhere' ? null : city].filter(Boolean).join(' · '),
      fav ? 'One of our favorites.' : '',
      note,
      // The pin is a copy; the link is the real Google Maps place, for reviews,
      // photos and hours.
      url,
    ].filter(Boolean);
    return `
      <Placemark>
        <name>${esc(fav ? `★ ${name}` : name)}</name>
        <styleUrl>#${fav ? 'fav' : 'pin'}</styleUrl>
        <description>${esc(lines.join('\n'))}</description>
        <Point><coordinates>${lng},${lat},0</coordinates></Point>
      </Placemark>`;
  };

  const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${esc(label)}</name>
    <description>${esc(`${rows.length} places in Japan we saved.`)}</description>
    <Style id="pin"><IconStyle><color>${kmlColor(color)}</color></IconStyle></Style>
    <Style id="fav"><IconStyle><color>${kmlColor(color)}</color><scale>1.3</scale></IconStyle></Style>
    <Folder>
      <name>${esc(label)}</name>${rows.map(placemark).join('')}
    </Folder>
  </Document>
</kml>
`;

  return new Response(kml, {
    headers: {
      'Content-Type': 'application/vnd.google-earth.kml+xml; charset=utf-8',
      'Content-Disposition': `attachment; filename="japan-${key}.kml"`,
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'public, max-age=0, s-maxage=86400',
    },
  });
}
