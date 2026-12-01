// ─────────────────────────────────────────────────────────────────────────────
// DEV ONLY. Worst-case data for a trip page (break-ui on japan-2027, 2026-11-30).
// Loaded by getTripData (src/lib/trip-data.ts) and /api/dev-trip-owner only
// when NODE_ENV is 'development' and the URL has ?data=worst|empty|one|huge.
// Never imported by a production code path.
//
// Every fixture is built from the real loaded trip, so the shapes are exactly
// what getTripBySlug returns: same trip row, same days with nested stops, same
// stays and logistics. Values are plausible for this trip: real Japanese place
// and station names, macrons, a one-letter bar, a pasted Maps link, emoji,
// yen and dollar prices, a 13-character confirmation code, missing fields.
// ─────────────────────────────────────────────────────────────────────────────

import type { Carry, Day, Logistics, Shot, Stay, Stop, Trip, Verdict } from '@/lib/supabase';
import type { TripData, TripDataSet } from '@/lib/trip-data';

const GM = (q: string) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q).replace(/%20/g, '+');

function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

let nextId = 900_000;
const id = () => ++nextId;

function stop(day: Day, sort: number, s: Partial<Stop> & Pick<Stop, 'title'>): Stop {
  return {
    id: id(), day_id: day.id, time_label: null, tag: 'Explore', tag_color: 'green',
    body_md: '', is_optional: false, sort_order: sort, duration_label: null, arrive_label: null,
    aircraft: null, fit_label: null, added: false, alert_md: null, alert_lead: null, alert_off: false,
    who: null, maybe_kind: null, replaces_stop_id: null, maybe_head: null,
    from_local: null, to_local: null, service_label: null, seat_label: null, from_name: null, to_name: null,
    say_local: null, say_reading: null, say_gloss: null, hop_mode: null, hop_line: null, line_color: null,
    ...s,
  } as Stop;
}

const LONG_NAME = 'Kanazawa Higashi Chaya District Traditional Gold Leaf Workshop Hakuichi';
const PASTED_URL = 'https://www.google.com/maps/place/Hakuichi+Higashiyama/@36.5721432,136.6667811,17z/data=!3m1!4b1!4m6!3m5!1s0x5ff83368b4c3b0a3:0x7e1c0c3b2b1a9f0e!8m2!3d36.5721432!4d136.669356!16s%2Fg%2F1tf8w8b2';

// ── worst ───────────────────────────────────────────────────────────────────

function worst(real: TripData): TripData {
  nextId = 900_000;
  const r = clone(real);
  const trip: Trip = {
    ...r.trip,
    title: 'Japan in winter: Tokyo, Hakone, Kurashiki and Fukuoka',
    subtitle: 'with Dez for ten days, then Nathan solo through Onomichi and Kanazawa',
    eyebrow: 'Winter 2027 - 16 nights - 9 stays',
    meta: 'Tokyo → Hakone → Kurashiki → Naoshima → Fukuoka → Nagasaki → Onomichi → Tomonoura → Ōmihachiman → Kanazawa',
  };
  const days = r.days;

  // Day 0, Los Angeles: a late departure that lands two calendar days later in
  // Japan (Thu 11:40pm PT → Sat 5:10am JST), across the date line.
  const d0 = days[0];
  const flight = d0.stops?.find(s => s.tag === 'Flight');
  if (flight) {
    flight.time_label = '11:40pm';
    flight.title = 'UA 39, Los Angeles to Tokyo Haneda';
    flight.arrive_label = '5:10am JST · Sat';
    flight.aircraft = '787-10';
    flight.service_label = 'United UA 39 · Boeing 787-10';
    flight.seat_label = 'Row 31, seats A and B';
    flight.body_md = 'Confirmation **K7QX2M9PLR4TB**. Two checked bags each. Lounge: United Club by gate 71A, opens 4:30am 🛫';
  }

  // Day 1: the 14-stop day. The real stops stay, worst ones fill it to 14.
  const d1 = days[1];
  const keep = (d1.stops ?? []).slice(0, 4);
  d1.label = 'Fri, Feb 12 - Land at Haneda before dawn, check in early, Ōmihachiman canal, Kanazawa gold leaf, and a long first night';
  d1.stops = [
    ...keep,
    stop(d1, 100, { title: 'Q', tag: 'Bar', tag_color: 'amber', time_label: null, body_md: 'Standing bar, six seats.' }),
    stop(d1, 110, { title: '喫茶ランブル', tag: 'Coffee', tag_color: 'emerald', time_label: '9:00am', body_md: '老舗の喫茶店。ブレンドとプリン。現金のみ。' }),
    stop(d1, 120, {
      title: LONG_NAME, tag: 'Sightseeing and gold leaf crafts', tag_color: 'navy', time_label: '10:00am–4:30pm',
      body_md: `Gild a chopstick case yourself, then gold leaf soft serve 🍦✨. Pasted from Maps: ${PASTED_URL}`,
    }),
    stop(d1, 130, {
      title: 'Ōmihachiman: the Hachiman-bori canal and the Vories houses', tag: 'Explore', tag_color: 'green', time_label: 'all day',
      body_md: 'Boats run every 30 minutes. [Hachiman-bori](' + GM('Hachimanbori Omihachiman') + ') then the Vories row.',
    }),
    stop(d1, 140, { title: 'Shopping in Kawaramachi', tag: 'Shopping', tag_color: 'pink', time_label: 'from 2pm', body_md: '' }),
    stop(d1, 150, {
      title: 'Hokuriku Shinkansen to Kanazawa', tag: 'Travel', tag_color: 'gray', time_label: '9:12am',
      duration_label: '2 h 31 · 1 change', service_label: 'Hokuriku Shinkansen Kagayaki 505 to Kanazawa via Toyama',
      from_name: 'Shin-Yurigaoka', to_name: 'Kanazawa', from_local: '新百合ヶ丘', to_local: '金沢',
      seat_label: '7号車 12番 D・E席 · Green Car, seats 12D and 12E', body_md: 'Reserved seats. Change at Omiya for the Kagayaki.',
      say_local: '金沢まで、グリーン車を二枚お願いします', say_reading: 'Kanazawa made, guriin-sha o nimai onegai shimasu', say_gloss: 'Two Green Car tickets to Kanazawa, please',
    }),
    stop(d1, 160, {
      title: 'Walk down from the Higashi Chaya teahouse district to the Asano River bridges', tag: 'Travel', tag_color: 'gray', time_label: '4:40pm',
      hop_mode: 'walk', duration_label: '12 min', hop_line: 'Down the stone lane past the gold leaf shops, then left along the river to the Ume-no-hashi bridge at dusk',
      body_md: 'Flat, about half a mile.',
    }),
    stop(d1, 170, {
      title: 'Kaiseki at the inn', tag: 'Dinner', tag_color: 'amber', time_label: '7:30pm',
      body_md: 'Eleven courses for two, ¥128,400 (about $1,284.50) with the sake pairing. Pay at the desk, cash or card. Conf **K7QX2M9PLR4TB**.',
      say_local: '金箔ソフトクリームを二つ、カップでお願いします', say_reading: 'Kinpaku sofuto kuriimu o futatsu, kappu de onegai shimasu', say_gloss: 'Two gold leaf soft serves in cups, please',
      who: 'Nathan',
    }),
    stop(d1, 180, {
      title: 'Sunrise Izumo sleeper', tag: 'Travel', tag_color: 'gray', time_label: '11:40pm', duration_label: '6 h 30',
      service_label: 'サンライズ出雲 Sunrise Izumo', from_name: 'Tokyo', to_name: 'Okayama', from_local: '東京', to_local: '岡山',
      seat_label: 'Car 5 · Berth 23 lower', body_md: 'Overnight, 11:40pm to 6:10am. Showers card from the vending machine in car 3, ¥330.',
    }),
    stop(d1, 190, {
      title: 'Ideas: a kissaten if it rains', tag: 'Coffee', tag_color: 'emerald', time_label: null, is_optional: true,
      fit_label: 'about 1½ h · fits after the museum if the rain holds off, closed Wednesdays and the third Thursday',
      body_md: 'Three to pick from, all within ten minutes of the hotel.',
    }),
  ].slice(0, 14);

  // Day 2: nothing planned.
  if (days[2]) { days[2].stops = []; days[2].label = 'Sat, Feb 13 - Nothing planned'; }

  // Every other stop: a long tag and an emoji note somewhere, a stop with no time.
  for (const d of days.slice(3)) {
    const s = d.stops?.[1];
    if (s) { s.time_label = null; s.body_md += ' 🍣'; }
  }

  // Stays: nine, one with a macron name and long hotel fields.
  const start = trip.date_start!;
  const PLACES: [string, string, number][] = [
    ['Tokyo', '東京', 2], ['Hakone', '箱根', 1], ['Kurashiki', '倉敷', 2], ['Naoshima', '直島', 1],
    ['Fukuoka', '福岡', 2], ['Ōmihachiman', '近江八幡', 2], ['Onomichi', '尾道', 2], ['Tomonoura', '鞆の浦', 2], ['Kanazawa', '金沢', 2],
  ];
  const tmpl = r.stays[0];
  let off = 1;
  const stays: Stay[] = PLACES.map(([place, local, nights], i) => {
    const s: Stay = {
      ...clone(tmpl), id: 800_000 + i, place, local_name: local, check_in: addDays(start, off), nights,
      color: (['blue', 'green', 'violet', 'rose', 'teal', 'red', 'amber', 'olive', 'blue'] as Stay['color'][])[i],
      hotel: i === 5 ? 'Hyatt Regency Hakone Resort and Spa, Deluxe King with Open-Air Bath' : (r.stays[i % r.stays.length]?.hotel ?? null),
      hotel_ja: i === 5 ? 'ハイアット リージェンシー 箱根 リゾート＆スパ デラックスキング' : (r.stays[i % r.stays.length]?.hotel_ja ?? null),
      address_en: i === 5 ? '1320 Gora, Hakone-machi, Ashigarashimo-gun, Kanagawa 250-0408, Japan' : (r.stays[i % r.stays.length]?.address_en ?? null),
      address_ja: i === 5 ? '〒250-0408 神奈川県足柄下郡箱根町強羅1320' : (r.stays[i % r.stays.length]?.address_ja ?? null),
      desk_hours: i === 6 ? 'desk 7am - 9pm, closed 1pm - 3pm on Wednesdays' : null,
      intro_md: i === 5 ? 'Two nights by the canal. ' + PASTED_URL : (r.stays[i % r.stays.length]?.intro_md ?? null),
      sort_order: i,
    };
    off += nights;
    return s;
  });
  // one stay with a missing hotel entirely
  stays[3].hotel = null; stays[3].hotel_ja = null; stays[3].address_ja = null; stays[3].address_en = null; stays[3].intro_md = null;

  // Logistics: long labels, a 13-character code, yen and dollars, a raw URL.
  const L = (o: Partial<Logistics>): Logistics => ({ id: id(), trip_id: trip.id, column_key: 'logistics', category: 'other', label: '', value_md: '', sort_order: 0, ...o });
  const logistics: Logistics[] = [
    ...r.logistics,
    L({ category: 'flight', label: 'Flight out, together, LAX to Haneda overnight', sort_order: 1, value_md: '**UA 39** - Thu, Feb 11 - LAX to HND - Departs 11:40pm - Arrives Sat 5:10am - Conf K7QX2M9PLR4TB' }),
    L({ category: 'train', label: 'Hokuriku Shinkansen', sort_order: 2, value_md: 'Kagayaki 505 - Thu, Feb 25 - Tokyo to Kanazawa - Departs 9:12am - Arrives 11:43am - ¥14,380 each' }),
    L({ category: 'hotel', label: 'Ōmihachiman', sort_order: 3, value_md: 'Feb 19-21 - [Hyatt Regency Hakone Resort and Spa, Deluxe King with Open-Air Bath](' + GM('Hyatt Regency Hakone') + ') - ¥128,400 ($1,284.50) for two nights - Conf K7QX2M9PLR4TB' }),
    L({ category: 'info', label: 'Emergency numbers and the embassy', sort_order: 4, value_md: 'Police 110, ambulance 119. Embassy: ' + PASTED_URL }),
    L({ category: 'info', label: 'Q', sort_order: 5, value_md: '' }),
  ];

  // Reserved corners on every stop of the 14-stop day.
  const reserved = { ...r.reserved };
  d1.stops!.forEach((s, i) => { reserved[s.id] = i % 2 ? 'booked' : 'needed'; });

  return { trip, days, stays, logistics, reserved };
}

// ── empty / one / huge ──────────────────────────────────────────────────────

function empty(real: TripData): TripData {
  const r = clone(real);
  return { trip: { ...r.trip, meta: '', eyebrow: '', subtitle: '' }, days: [], stays: [], logistics: [], reserved: {} };
}

function one(real: TripData): TripData {
  const r = clone(real);
  const d = r.days[1];
  d.stops = (d.stops ?? []).slice(0, 1);
  const st = { ...r.stays[0], check_in: r.trip.date_start!, nights: 1 };
  return {
    trip: { ...r.trip, date_end: r.trip.date_start, eyebrow: 'Winter 2027 - 1 night', parts: [] },
    days: [{ ...d, label: 'Thu, Feb 11 - Tokyo' }], stays: [st],
    logistics: r.logistics.slice(0, 1), reserved: {},
  };
}

function huge(real: TripData): TripData {
  nextId = 950_000;
  const r = clone(real);
  const src = r.days.slice(1);
  const days: Day[] = [];
  for (let i = 0; i < 30; i++) {
    const base = i === 0 ? r.days[0] : src[(i - 1) % src.length];
    const dayId = 970_000 + i;
    const stops = (base.stops ?? []).map(s => ({ ...clone(s), id: id(), day_id: dayId }));
    while (stops.length < 13 && i > 0) {
      const s = clone(stops[stops.length % Math.max(1, stops.length)] ?? stops[0]);
      if (!s) break;
      stops.push({ ...s, id: id(), day_id: dayId, sort_order: 500 + stops.length });
    }
    days.push({ ...clone(base), id: dayId, sort_order: (i + 1) * 10, stops });
  }
  const start = r.trip.date_start!;
  const stays: Stay[] = [];
  let off = 1;
  for (let i = 0; off < 30; i++) {
    const base = r.stays[i % r.stays.length];
    const nights = Math.min(3, 30 - off);
    stays.push({ ...clone(base), id: 880_000 + i, check_in: addDays(start, off), nights, sort_order: i });
    off += nights;
  }
  return {
    trip: { ...r.trip, date_end: addDays(start, 29), eyebrow: 'Winter 2027 - 29 nights' },
    days, stays, logistics: r.logistics, reserved: {},
  };
}

export function tripFixture(set: TripDataSet, real: TripData): TripData {
  switch (set) {
    case 'worst': return worst(real);
    case 'empty': return empty(real);
    case 'one': return one(real);
    case 'huge': return huge(real);
    default: return real;
  }
}

// ── owner overlays: verdicts, koma, book ahead ─────────────────────────────

const VERDICTS = ['back', 'once', 'skip'] as const;

export function ownerFixture(set: TripDataSet, fx: TripData): { verdicts: Verdict[]; shots: Shot[]; carry: Carry[]; book: Logistics[] } {
  const tripId = fx.trip.id;
  const now = new Date().toISOString();
  const allStops = fx.days.flatMap(d => (d.stops ?? []).map(s => ({ d, s })));

  // A verdict stamp on every stop, notes on a few, and unplanned places on day 1.
  const verdicts: Verdict[] = set === 'empty' ? [] : allStops.map(({ d, s }, i) => ({
    id: 700_000 + i, client_key: `stop:${s.id}`, trip_id: tripId, day_id: d.id, stop_id: s.id, title: s.title,
    maps_url: null, source_url: null, verdict: VERDICTS[i % 3],
    note: i % 4 === 0 ? 'Go at opening; by 11am the line was out the door and the gold leaf soft serve had sold out 🍦' : null,
    source: 'stop', visited_on: null, created_at: now, updated_at: now,
  }));
  const d1 = fx.days[1];
  if (set === 'worst' && d1) {
    ['Bar Q', '喫茶ランブル (the second branch, by the station)', LONG_NAME + ' annex shop'].forEach((title, i) => verdicts.push({
      id: 760_000 + i, client_key: `x:dev-${i}`, trip_id: tripId, day_id: d1.id, stop_id: null, title,
      maps_url: GM(title), source_url: i === 2 ? PASTED_URL : null, verdict: VERDICTS[i % 3], note: null,
      source: 'app', visited_on: null, created_at: now, updated_at: now,
    }));
  }

  // koma: twelve big shots on one stop of day 1, long titles, plus loose ones.
  const shots: Shot[] = [];
  const target = d1?.stops?.find(s => s.title === LONG_NAME) ?? d1?.stops?.[0];
  const base = (n: number, over: Partial<Shot>): Shot => ({
    id: 600_000 + n, trip_id: tripId, roll_id: null, day_id: d1?.id ?? null, stop_id: null, title: '', subtitle: null,
    shot_type: 'detail', lens: '20-70', focal_hint: null, light: 'golden', in_itinerary: true, at_time: null,
    position_md: null, tech_md: null, notes_md: null, ref_url: null, ref_credit: null, scout_url: null, sketch: null,
    lat: 36.5721, lng: 136.6667, bearing: null, pano_ok: null, pano_id: null, priority: 'want', status: 'planned',
    status_note: null, sort_order: n, kind: 'spot', radius_m: null, look_md: null, ...over,
  });
  if (set === 'worst' && target) {
    const titles = [
      'Gold leaf pressed into a chopstick case, macro at minimum focus',
      'Q', 'Lanterns along the Higashi Chaya lane at blue hour',
      '金箔の壁', 'Ōmihachiman canal boats under the willows',
      'Hands of the gilder', 'Teahouse lattice rhythm', 'Snow on the roped pines (yukitsuri) at Kenroku-en',
      'Shop curtain in the wind', 'Gold soft serve against the dark wood', 'Lane from the bridge, compressed at 200mm', 'Rain on stone, slow shutter',
    ];
    titles.forEach((t, i) => shots.push(base(i, {
      stop_id: target.id, title: t, lens: i % 3 === 0 ? '70-200 + 20-70' : i % 3 === 1 ? '20-70 / 35mm' : '85',
      light: (['golden', 'blue', 'morning', 'any'] as const)[i % 4], status: i === 2 ? 'got' : 'planned',
      priority: (['must', 'want', 'maybe'] as const)[i % 3], kind: i === 4 ? 'area' : 'spot', radius_m: i === 4 ? 600 : null,
      look_md: i === 4 ? '- Boats under the willows — 70-200 from the bridge\n- Vories facades — square on, 35mm' : null,
      subtitle: i === 0 ? 'The leaf moves with your breath; hold it and shoot at 1/500 with the floor raised so the edge stays sharp' : null,
    })));
    shots.push(base(50, { stop_id: null, at_time: '5:20pm', title: 'Asano River bridges at dusk, from the east bank', light: 'blue' }));
  } else if (set !== 'empty') {
    allStops.slice(0, set === 'huge' ? 120 : 1).forEach(({ d, s }, i) => shots.push(base(i, { day_id: d.id, stop_id: s.id, title: 'Frame ' + (i + 1) })));
  }

  const book: Logistics[] = set === 'worst' ? [
    { id: 690_001, trip_id: tripId, column_key: 'book', category: 'other', label: 'Kaiseki at the inn, Ōmihachiman (two at the counter, sake pairing)', value_md: 'Sat 13 at 7:30pm. ¥128,400 ($1,284.50). Deposit by card on TableCheck; Conf K7QX2M9PLR4TB. ' + PASTED_URL, sort_order: 1 },
    { id: 690_002, trip_id: tripId, column_key: 'book', category: 'other', label: 'Q', value_md: '', sort_order: 2 },
  ] : [];

  return { verdicts, shots, carry: [], book };
}
