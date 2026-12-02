// ─────────────────────────────────────────────────────────────────────────────
// Emergency numbers for Logistics → Good to know, chosen by where the trip's
// days actually are. Each day carries an IANA zone (`days.tz`); the zone names
// the country. A region with no entry here gets no numbers: never fall back to
// another country's (China 2027 used to show Japan's 119 for an ambulance).
//
// Add a region only with numbers checked against an official source, cited
// below with the date checked.
// ─────────────────────────────────────────────────────────────────────────────

type Region = 'japan' | 'china' | 'hongkong' | 'uk' | 'italy' | 'us';

const EMERGENCY: Record<Region, { place: string; md: string }> = {
  // The owner's wording, unchanged.
  japan: {
    place: 'Japan',
    md: '**110** police · **119** ambulance and fire · **#7119** is the non-emergency medical line in Tokyo and some other areas. Japan Visitor Hotline, 24 hours in English: **050-3816-2787**.',
  },
  // Checked 2026-12-02: Shanghai Municipal People's Government, "What to do in
  // an emergency" (english.shanghai.gov.cn/en-EmergencyNumbers/20241210/
  // cbc5280b9f96440a93234bfc5e0c1023.html): 110 police, 119 fire, 120 medical.
  // Same three on gov.uk/foreign-travel-advice/china/getting-help.
  china: {
    place: 'Mainland China',
    md: '**120** ambulance · **119** fire · **110** police.',
  },
  // Checked 2026-12-02: Hong Kong Fire Services Department, "How to call an
  // ambulance" (hkfsd.gov.hk/eng/source/safety/uambu.htm): "call the 999
  // Hotline". gov.uk/foreign-travel-advice/hong-kong/getting-help: "999
  // (ambulance, fire, police)".
  hongkong: {
    place: 'Hong Kong',
    md: '**999** police, fire and ambulance.',
  },
  // Checked 2026-12-02: gov.uk/guidance/get-urgent-help-and-report-a-crime-homes-for-ukraine:
  // "999 is the number to call in an emergency"; 112 "can be used instead of
  // 999 and will connect you to the same services".
  uk: {
    place: 'United Kingdom',
    md: '**999** or **112** police, fire and ambulance.',
  },
  // Checked 2026-12-02: Ministero dell'Interno, "Single European emergency
  // number 112" (sdg.interno.gov.it/en/f5-single-european-emergency-number-112):
  // 112 reaches police, fire brigade and medical services.
  // gov.uk/foreign-travel-advice/italy/getting-help: ambulance 118, fire 115,
  // police 112.
  italy: {
    place: 'Italy',
    md: '**112** police, fire and ambulance · **118** ambulance · **115** fire.',
  },
  // Checked 2026-12-02: gov.uk/foreign-travel-advice/usa/getting-help:
  // "911 (ambulance, fire, police)".
  us: {
    place: 'United States',
    md: '**911** police, fire and ambulance.',
  },
};

// Zone → region. Only zones listed here count; anything else (Taipei, Macau,
// Toronto, Paris…) has no entry and shows no numbers.
const ZONES: Record<string, Region> = {
  'Asia/Tokyo': 'japan',
  'Asia/Shanghai': 'china', 'Asia/Chongqing': 'china', 'Asia/Chungking': 'china',
  'Asia/Harbin': 'china', 'Asia/Urumqi': 'china', 'PRC': 'china',
  'Asia/Hong_Kong': 'hongkong', 'Hongkong': 'hongkong',
  'Europe/London': 'uk', 'GB': 'uk',
  'Europe/Rome': 'italy',
  'America/New_York': 'us', 'America/Detroit': 'us', 'America/Chicago': 'us',
  'America/Denver': 'us', 'America/Boise': 'us', 'America/Phoenix': 'us',
  'America/Los_Angeles': 'us', 'America/Anchorage': 'us', 'America/Juneau': 'us',
  'America/Indiana/Indianapolis': 'us', 'America/Kentucky/Louisville': 'us',
  'Pacific/Honolulu': 'us',
  'US/Eastern': 'us', 'US/Central': 'us', 'US/Mountain': 'us', 'US/Pacific': 'us',
  'US/Arizona': 'us', 'US/Alaska': 'us', 'US/Hawaii': 'us',
};

/** A zone with no region is its own key, so it still breaks a run. */
const regionKey = (tz: string | null | undefined): string | null => (tz ? ZONES[tz] ?? `?${tz}` : null);

/**
 * The emergency rows for a run of days, one per region in the order the days
 * first reach it, each labelled "Emergency", or "Emergency · <place>" when the
 * days cover more than one region (counting any region with no entry, so a
 * lone Japan row on a Japan-and-Taiwan trip still says it is Japan's).
 * `dayTzs` is each day's zone (null = the trip's). The first day is skipped when it is somewhere other than both the trip's own zone and
 * the next day (the flight out from home: Los Angeles on the Japan and China
 * trips, Chicago for Rome, Newark for London); likewise the last day.
 */
export function emergencyRows(dayTzs: (string | null | undefined)[], tripTz: string | null | undefined): { label: string; md: string }[] {
  const keys = dayTzs.map(tz => regionKey(tz || tripTz));
  const home = regionKey(tripTz);
  const n = keys.length;
  const outbound = (i: number, j: number) => n > 1 && keys[i] !== home && keys[i] !== keys[j];
  const from = outbound(0, 1) ? 1 : 0;
  const to = outbound(n - 1, n - 2) ? n - 1 : n;
  const seen = [...new Set(keys.slice(from, to).filter((k): k is string => !!k))];
  const known = seen.filter((k): k is Region => k in EMERGENCY);
  return known.map(r => ({
    label: seen.length > 1 ? `Emergency · ${EMERGENCY[r].place}` : 'Emergency',
    md: EMERGENCY[r].md,
  }));
}
