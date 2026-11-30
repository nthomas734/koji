// ─────────────────────────────────────────────────────────────────────────────
// Nathan's other place maps, listed in the switcher under the title on
// /japan/places (MapSwitcher). One line per map, shown in this order.
//
// count: places on that map, hotels left out.
// href:  a Google My Maps viewer link (opens in a new tab, marked ↗), or an
//        internal path starting with "/" for a country that has its own page
//        here (opens in the same tab, no ↗).
// ─────────────────────────────────────────────────────────────────────────────

export type OtherMap = { name: string; count: number; href: string };

export const OTHER_MAPS: OtherMap[] = [
  { name: 'England', count: 189, href: 'https://www.google.com/maps/d/viewer?mid=1gMb86y_zVIRCXEmBsOadIHzCrMrFo9Y' },
  { name: 'Italy', count: 63, href: 'https://www.google.com/maps/d/viewer?mid=19MuWN_pY08Ksz52Mp9LfLsLQEKhPH8Y' },
  { name: 'Hawaii', count: 58, href: 'https://www.google.com/maps/d/viewer?mid=1wUCgNbf7eoaisKVIalAUhaSxC8nEM64' },
  { name: 'Portugal', count: 43, href: 'https://www.google.com/maps/d/viewer?mid=1j_abIlyFq4TVj02qw_ui4ItAcmfOZws' },
  { name: 'Mexico City', count: 34, href: 'https://www.google.com/maps/d/viewer?mid=14S_M6gk-SjxzOa8UVIX5m-ks_8RPRcA' },
  { name: 'Spain', count: 33, href: 'https://www.google.com/maps/d/viewer?mid=1Uai0hLCjeLNRANx4O03orJxFglQUPrw' },
  { name: 'Canada', count: 7, href: 'https://www.google.com/maps/d/viewer?mid=1E7qW8bTwkAuo4TCDqsoHp0IepwShajI' },
];
