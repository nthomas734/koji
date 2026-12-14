'use client';

import { Fragment, createContext, useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo, useContext, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import type { Day, Logistics, ReservedFlag, Shot, Stay, Stop, Trip } from '@/lib/supabase';
import { renderMd } from '@/lib/markdown';
import { tieLabel } from '@/lib/textFit';
import { gloss } from '@/lib/glossary';
import { GlossTip } from '@/components/GlossTip';
import { KojiMark } from '@/components/KojiMark';
import { KomaView, KomaShotCard } from '@/components/KomaView';
import { ShotNote, TimedShot } from '@/components/ShotNote';
import { shotWindow } from '@/lib/shotLight';
import { fmtHour, parseClock, parseTimeLabel } from '@/lib/sun';
import { KomaMark } from '@/components/KomaMark';
import { OwnerSwitch, type OwnerMode } from '@/components/OwnerSwitch';
import { LAST_TRIP_KEY } from '@/components/OwnerNav';
import { TripAlerts } from '@/components/TripAlerts';
import { TripSearch, type SearchTarget } from '@/components/TripSearch';
import { useQueueDrain, usePendingStatus } from '@/lib/komaQueue';
import { appleDirectionsUrl, cjkDress, dressFor, mapsSearchUrl, placeUrl, usesAppleMaps, type CjkDress, type Dress } from '@/lib/maps';
import { cjkFont, doorLine, weekdayChar } from '@/lib/dress';
import { HOLD_VARS, rememberHeight } from '@/lib/hold';
import { AppleMapsProvider, useAppleMaps } from '@/components/MapsContext';
import { newPlaceKey, useVerdicts } from '@/lib/verdicts';
import { useKomaData } from '@/lib/komaData';
import { useStopPrep } from '@/lib/stopPrep';
import { useBookRows } from '@/lib/bookRows';
import { PrepStubs } from '@/components/PrepStub';
import { PrepList } from '@/components/PrepList';
import { WhoChip } from '@/components/WhoChip';
import { TonightCard } from '@/components/Tonight';
import { CheckInCard, isCheckInStop, type CheckIn } from '@/components/CheckIn';
import { NowCard, NowRule } from '@/components/NowCard';
import { nowOverride, nowState, todayIndex, useZonedMinutes } from '@/lib/now';
import { parseClock as clockMin } from '@/lib/tripAlerts';
import { SAVE_DAYS, fmtSaved, useSaveTrip, useSavedCopy } from '@/lib/saveTrip';
import { AddPlaceButton, ExtraPlaceRow, VerdictSheet, VerdictStamp, type SheetTarget } from '@/components/Verdicts';
import { JourneyTicket, SunriseMark, arrivesNextMorning, isJourney } from '@/components/JourneyTicket';
import { TravelStub, isStub } from '@/components/TravelStub';
import { DayDeadlines, DeadlineCard, DeadlinesProvider, FixedFoot, useDeadlines } from '@/components/Deadlines';
import { deadlineNow, isRed } from '@/lib/deadlines';
import { legNow, type LegNow } from '@/lib/legs';
import { type Tomorrow, tomorrowOf } from '@/lib/dayFold';
import { SayChip, hasPhrase } from '@/components/SayIt';
import { DeskButtons, DeskCardsProvider } from '@/components/DeskCard';
import type { DeskCard } from '@/lib/stopPrep';
import { TagIcon } from '@/components/TagIcon';
import { BookingLinkProvider, CORNER_ROOM, CORNER_ROOM_LINKED, ReservedCorner, ReservedProvider, useBookingHref, useReserved } from '@/components/Reserved';
import { MaybeCard, MaybeRunHead, RemoveFromPlan, StayHeading, StaysStrip, stayForDate, stayTone } from '@/components/Stays';
import { LIGHT_TAB_CREAM, heroIsLight, themeInk } from '@/lib/stayColors';
import { emergencyRows } from '@/lib/emergency';
import { nearMeHref } from '@/lib/japan';
import { FinishedProvider, firstMapsUrl, useFinished, type Finished } from '@/components/FinishedContext';
import { FinishedPlaces } from '@/components/FinishedPlaces';
import { StopPhotos } from '@/components/StopPhotos';

// ── THEME ───────────────────────────────────────────────────────────────────
/** Everyone but the owner: corners stay plain marks. */
const NO_LINKS = new Map<number, number>();
const NO_DESK = new Map<number, DeskCard[]>();

const THEMES: Record<string, { bg: string; fg: string }> = {
  forest:   { bg: '#1C3828', fg: '#C8EBD4' },
  navy:     { bg: '#1C2A3A', fg: '#C8D8EB' },
  plum:     { bg: '#2A1C38', fg: '#DCC8EB' },
  earth:    { bg: '#3A2A1C', fg: '#EBD8C8' },
  sand:     { bg: '#3A361C', fg: '#EBEAC8' },
  ocean:    { bg: '#1C3838', fg: '#C8EBEB' },
  rust:     { bg: '#381C1C', fg: '#EBC8C8' },
  slate:    { bg: '#1C1C1C', fg: '#D8D8D8' },
  oxblood:  { bg: '#3A1A14', fg: '#F0CDC0' },
  fog:      { bg: '#2B2D2E', fg: '#D6DCDE' },
  pewter:   { bg: '#8A8278', fg: '#2A2418' },
  pacific:  { bg: '#1A3038', fg: '#BCDEE8' },
  shrine:   { bg: '#BC2C2C', fg: '#FCE1CE' },
  marigold: { bg: '#E89B2A', fg: '#4A2C03' },
  lagoon:   { bg: '#2F8A8A', fg: '#DFF4F1' },
  cobalt:   { bg: '#4A6FA5', fg: '#E8EEF8' },
  linen:    { bg: '#F5EDDC', fg: '#3A2A0A' },
  stone:    { bg: '#E8E3D8', fg: '#2A2418' },
  lacquer:  { bg: '#9E1B1B', fg: '#F2CF7E' },
  persimmon: { bg: '#B0501A', fg: '#FFF3E8' },
  honey:    { bg: '#9E6C10', fg: '#FFF8E6' },
};

// ── TAG COLORS ──────────────────────────────────────────────────────────────
// bg = pill fill (saturated mid-tone). text = pill label and tinted time label. bar = accent bar.
const TAG_COLORS: Record<string, { bg: string; text: string; bar: string }> = {
  green:   { bg: '#97C459', text: '#173404', bar: '#639922' },
  navy:    { bg: '#85B7EB', text: '#042C53', bar: '#378ADD' },
  amber:   { bg: '#FAC775', text: '#633806', bar: '#EF9F27' },
  pink:    { bg: '#ED93B1', text: '#4B1528', bar: '#D4537E' },
  sky:     { bg: '#85B7EB', text: '#042C53', bar: '#378ADD' },
  emerald: { bg: '#5DCAA5', text: '#04342C', bar: '#1D9E75' },
  gray:    { bg: '#B4B2A9', text: '#2C2C2A', bar: '#888780' },
  brass:   { bg: '#F0997B', text: '#4A1B0C', bar: '#D85A30' },
};

// ── DAY LABEL PARSING ───────────────────────────────────────────────────────
// Splits "Friday, May 29 - Florence - Sales Club Day 2 - Closing Dinner"
// into { headline: "Friday, May 29", subtitle: "Florence - Sales Club Day 2 - Closing Dinner" }
// Falls back gracefully if there's no separator.
function parseDayLabel(label: string): { headline: string; subtitle: string } {
  const parts = label.split(/\s+[-–—]\s+/);
  if (parts.length <= 1) return { headline: label, subtitle: '' };
  return {
    headline: parts[0],
    subtitle: parts.slice(1).join(' · '),
  };
}

// ── WEATHER TYPES ────────────────────────────────────────────────────────────
interface DayWeather {
  date: string;
  tempMax: number;
  tempMin: number;
  wmoCode: number;
  windMax:     number | null;
  precipSum:   number | null;
  precipProb:  number | null;
  uvIndex:     number | null;
  humidity:    number | null;
  /** Seasonal only: the spread of highs across past years, and how many of them rained. */
  usual?: { highLo: number; highHi: number; rainyYears: number; years: number };
}

// ── WMO CODE → DISPLAY ───────────────────────────────────────────────────────
function wmoDisplay(code: number): { icon: string; label: string } {
  if (code === 0)  return { icon: '☀️',  label: 'Clear' };
  if (code <= 2)   return { icon: '⛅',  label: 'Partly cloudy' };
  if (code === 3)  return { icon: '☁️',  label: 'Overcast' };
  if (code <= 49)  return { icon: '🌫️', label: 'Fog' };
  if (code <= 57)  return { icon: '🌦️', label: 'Drizzle' };
  if (code <= 67)  return { icon: '🌧️', label: 'Rain' };
  if (code <= 77)  return { icon: '❄️',  label: 'Snow' };
  if (code <= 82)  return { icon: '🌦️', label: 'Showers' };
  if (code <= 99)  return { icon: '⛈️',  label: 'Thunderstorm' };
  return { icon: '🌡️', label: '' };
}

// ── WEATHER FETCH via Open-Meteo ─────────────────────────────────────────────
// Automatically uses archive API for past trips (> 16 days ago)
// Wraps fetch with an AbortController timeout (ms). Throws on timeout/abort.
function fetchWithTimeout(url: string, ms = 12000): Promise<Response> {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(id));
}

async function fetchWeather(
  lat: number,
  lng: number,
  dateStart: string,
  dateEnd: string,
): Promise<DayWeather[]> {
  try {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 16);
    const forecastLimit = new Date();
    forecastLimit.setDate(forecastLimit.getDate() + 16);
    const tripDate = new Date(dateStart);
    const isPast = tripDate < cutoff;
    // If the range starts beyond the 16-day forecast window there's nothing to fetch
    if (tripDate > forecastLimit) return [];

    // The forecast API rejects end_dates beyond its ~16-day horizon — clamp so
    // a trip that has partially entered the window still gets its near days.
    let end = dateEnd;
    if (!isPast) {
      const limit = fmtLocalDate(forecastLimit);
      if (end > limit) end = limit;
    }

    const base = isPast
      ? 'https://archive-api.open-meteo.com/v1/archive'
      : 'https://api.open-meteo.com/v1/forecast';

    const url = new URL(base);
    url.searchParams.set('latitude',         String(lat));
    url.searchParams.set('longitude',        String(lng));
    url.searchParams.set('daily',            [
      'temperature_2m_max',
      'temperature_2m_min',
      'weathercode',
      'windspeed_10m_max',
      'precipitation_sum',
      'precipitation_probability_max',
      'uv_index_max',
    ].join(','));
    url.searchParams.set('hourly',           'relative_humidity_2m');
    url.searchParams.set('temperature_unit', 'fahrenheit');
    url.searchParams.set('wind_speed_unit',  'mph');
    url.searchParams.set('timezone',         'auto');
    url.searchParams.set('start_date',       dateStart);
    url.searchParams.set('end_date',         end);

    const res = await fetchWithTimeout(url.toString());
    if (!res.ok) return [];
    const json = await res.json();
    const {
      time, temperature_2m_max, temperature_2m_min, weathercode,
      windspeed_10m_max, precipitation_sum, precipitation_probability_max, uv_index_max,
    } = json.daily ?? {};
    if (!time) return [];

    // Derive daily mean humidity from hourly data (24 readings per day)
    const hourlyHumidity: number[] = json.hourly?.relative_humidity_2m ?? [];
    const dailyHumidity = (time as string[]).map((_: string, i: number) => {
      const slice = hourlyHumidity.slice(i * 24, i * 24 + 24).filter((v: number) => v != null);
      if (slice.length === 0) return null;
      return Math.round(slice.reduce((a: number, b: number) => a + b, 0) / slice.length);
    });

    return (time as string[]).map((date: string, i: number) => ({
      date,
      tempMax:    Math.round(temperature_2m_max[i]),
      tempMin:    Math.round(temperature_2m_min[i]),
      wmoCode:    weathercode[i],
      windMax:    windspeed_10m_max?.[i]    != null ? Math.round(windspeed_10m_max[i])    : null,
      precipSum:  precipitation_sum?.[i]    != null ? Math.round(precipitation_sum[i] * 10) / 10 : null,
      precipProb: precipitation_probability_max?.[i] != null ? Math.round(precipitation_probability_max[i]) : null,
      uvIndex:    uv_index_max?.[i]         != null ? Math.round(uv_index_max[i])         : null,
      humidity:   dailyHumidity[i],
    }));
  } catch {
    return [];
  }
}

/** Like Promise.all over fn, at most `limit` running at once; results in order. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

// ── SEASONAL AVERAGES ────────────────────────────────────────────────────────
// The same dates over the last five years, through the /api/weather proxy
// (historical-forecast-api: archive-api is unreachable from Vercel). One year
// was one day's luck (a storm read as "12.6 precip"), so this averages the
// highs and lows, keeps the spread of highs, and counts how many of the years
// rained. Wind and UV aren't averaged: a single gusty day says nothing about
// a season.
const SEASON_YEARS = [-1, -2, -3, -4, -5];
const RAIN_MM = 1; // a day with at least 1 mm counts as a rainy one

/** One location's date range in one past year: one upstream request. */
interface ArchiveItem { lat: number; lng: number; start: string; end: string }
type ArchiveDaily = Record<string, unknown[]>;

const archiveKey = (it: ArchiveItem) => `${it.lat},${it.lng},${it.start},${it.end}`;

// Finished years are kept on the phone (2026-11-15): a range that ended more
// than a week ago never changes, so the second visit shows the weather at once
// and offline. Only those are kept. A range still running or ahead (China
// 2027's "last year" is Nov–Dec 2026) is fetched every time, and nothing from
// the live forecast or the past-trip archive is ever stored here.
const WX_STORE = 'koji:wx-season:v1';
const WX_STABLE_DAYS = 7;
const WX_KEEP_DAYS = 120; // drop entries no trip page has read for this long

type WxStore = Record<string, { d: ArchiveDaily; u: string }>;

function readWxStore(): WxStore {
  try { return JSON.parse(localStorage.getItem(WX_STORE) ?? '{}') ?? {}; } catch { return {}; }
}

function writeWxStore(store: WxStore) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - WX_KEEP_DAYS);
  const keep = fmtLocalDate(cutoff);
  for (const k of Object.keys(store)) if (store[k].u < keep) delete store[k];
  try { localStorage.setItem(WX_STORE, JSON.stringify(store)); } catch { /* full or private mode */ }
}

function isStableRange(end: string): boolean {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - WX_STABLE_DAYS);
  return end < fmtLocalDate(cutoff);
}

/** The old one-request-per-item path, kept as the fallback for a failed batch. */
async function fetchArchiveOne(it: ArchiveItem): Promise<ArchiveDaily | null> {
  try {
    const url = new URL('/api/weather', window.location.origin);
    url.searchParams.set('lat',   String(it.lat));
    url.searchParams.set('lng',   String(it.lng));
    url.searchParams.set('start', it.start);
    url.searchParams.set('end',   it.end);
    const res = await fetchWithTimeout(url.toString(), 28000);
    if (!res.ok) return null;
    return (await res.json()).daily ?? null;
  } catch { return null; }
}

const BATCH_MAX = 120; // under the proxy's 150, and keeps the URL to a few KB

/**
 * The `daily` block for every item, in order; null where that year failed.
 * Kept years come from the phone; the rest go to the proxy in one request
 * (it makes the same upstream calls side by side). If the batch itself fails
 * (an old deploy, a timeout), each item is asked for on its own, five at a
 * time, which is about what the old per-location loop sent.
 */
async function fetchArchiveDailies(items: ArchiveItem[]): Promise<(ArchiveDaily | null)[]> {
  const store = readWxStore();
  const today = fmtLocalDate(new Date());
  const out: (ArchiveDaily | null)[] = items.map(it => store[archiveKey(it)]?.d ?? null);
  const missing = items.map((_, i) => i).filter(i => out[i] == null);

  for (let c = 0; c < missing.length; c += BATCH_MAX) {
    const idx = missing.slice(c, c + BATCH_MAX);
    let got: (ArchiveDaily | null)[] | null = null;
    try {
      const url = new URL('/api/weather', window.location.origin);
      url.searchParams.set('q', idx.map(i => archiveKey(items[i])).join(';'));
      const res = await fetchWithTimeout(url.toString(), 28000);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.results) && json.results.length === idx.length) {
          got = json.results.map((r: { daily?: ArchiveDaily | null }) => r.daily ?? null);
        }
      }
    } catch { /* fall through to one at a time */ }
    if (!got) got = await mapLimit(idx, 5, i => fetchArchiveOne(items[i]));
    idx.forEach((i, k) => { out[i] = got![k]; });
  }

  let dirty = missing.length > 0;
  items.forEach((it, i) => {
    const d = out[i];
    if (!d) return;
    const key = archiveKey(it);
    if (store[key]) {
      if (store[key].u !== today) { store[key].u = today; dirty = true; }
    } else if (isStableRange(it.end) && Array.isArray(d.time) && d.time.length > 0) {
      store[key] = { d, u: today };
    }
  });
  if (dirty) writeWxStore(store);
  return out;
}

// One year's `daily` block as DayWeather, dated back to the trip year so the
// weatherMap keys match. Throws on an empty year, which the average skips.
function parseArchiveYear(daily: ArchiveDaily | null, delta: number): DayWeather[] {
  const {
    time, temperature_2m_max, temperature_2m_min, weathercode,
    windspeed_10m_max, precipitation_sum, uv_index_max,
  } = (daily ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!time || (time as string[]).length === 0) throw new Error('No data');

  const yearShift = -delta;
  return (time as string[]).map((date: string, i: number) => ({
    date:       shiftYear(date, yearShift),
    tempMax:    Math.round(temperature_2m_max[i]),
    tempMin:    Math.round(temperature_2m_min[i]),
    wmoCode:    weathercode[i],
    windMax:    windspeed_10m_max?.[i]  != null ? Math.round(windspeed_10m_max[i])  : null,
    precipSum:  precipitation_sum?.[i]  != null ? Math.round(precipitation_sum[i] * 10) / 10 : null,
    precipProb: null,
    uvIndex:    uv_index_max?.[i]       != null ? Math.round(uv_index_max[i])       : null,
    humidity:   null,
  }));
}

/** Seasonal averages for every location group, in group order. */
async function fetchSeasonalWeatherAll(
  groups: { lat: number; lng: number; dateStart: string; dateEnd: string }[],
): Promise<DayWeather[][]> {
  const items: ArchiveItem[] = groups.flatMap(g => SEASON_YEARS.map(delta => ({
    lat: g.lat, lng: g.lng, start: shiftYear(g.dateStart, delta), end: shiftYear(g.dateEnd, delta),
  })));
  const dailies = await fetchArchiveDailies(items);
  return groups.map((_, gi) => averageYears(SEASON_YEARS.map((delta, yi) => {
    try { return parseArchiveYear(dailies[gi * SEASON_YEARS.length + yi], delta); } catch { return null; }
  })));
}

function averageYears(years: (DayWeather[] | null)[]): DayWeather[] {
  const byDate = new Map<string, DayWeather[]>();
  for (const y of years) {
    if (!y) continue;
    for (const w of y) byDate.set(w.date, [...(byDate.get(w.date) ?? []), w]);
  }
  const out: DayWeather[] = [];
  for (const [date, ws] of byDate) {
    const avg = (f: (w: DayWeather) => number) => Math.round(ws.reduce((s, w) => s + f(w), 0) / ws.length);
    const highs = ws.map(w => w.tempMax);
    // The commonest kind of sky across the years, as one representative code
    const counts = new Map<string, DayWeather[]>();
    for (const w of ws) counts.set(wmoBucket(w.wmoCode), [...(counts.get(wmoBucket(w.wmoCode)) ?? []), w]);
    const common = [...counts.values()].sort((a, b) => b.length - a.length)[0];
    out.push({
      date,
      tempMax: avg(w => w.tempMax),
      tempMin: avg(w => w.tempMin),
      wmoCode: common[0].wmoCode,
      windMax: null, precipSum: null, precipProb: null, uvIndex: null, humidity: null,
      usual: {
        highLo: Math.min(...highs),
        highHi: Math.max(...highs),
        rainyYears: ws.filter(w => (w.precipSum ?? 0) >= RAIN_MM).length,
        years: ws.length,
      },
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

function shiftYear(dateStr: string, delta: number): string {
  // Parse as local date to avoid UTC midnight timezone shift
  const [y, m, day] = dateStr.split('-').map(Number);
  return fmtLocalDate(new Date(y + delta, m - 1, day));
}

// "thu 15" for the day rail
function chipLabel(dateStart: string, index: number): string {
  const [y, m, day] = dateStart.split('-').map(Number);
  const d = new Date(y, m - 1, day + index);
  return `${d.toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase()} ${d.getDate()}`;
}

// Format a Date as local YYYY-MM-DD (toISOString would shift across UTC midnight)
function fmtLocalDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// ── WEATHER AGGREGATION ──────────────────────────────────────────────────────
interface WeatherSummary {
  avgMax: number;
  avgMin: number;
  dominantCode: number;
  conditionLabel: string;
}

/** past: a trip that's over keeps the description and drops the packing
 *  advice ("Cold and some rain."). */
function summarizeWeather(weather: DayWeather[], past = false): WeatherSummary | null {
  if (weather.length === 0) return null;
  const avgMax = Math.round(weather.reduce((s, w) => s + w.tempMax, 0) / weather.length);
  const avgMin = Math.round(weather.reduce((s, w) => s + w.tempMin, 0) / weather.length);

  // Find the most common WMO code (group similar codes together)
  const buckets: Record<string, number[]> = {};
  for (const w of weather) {
    const bucket = wmoBucket(w.wmoCode);
    if (!buckets[bucket]) buckets[bucket] = [];
    buckets[bucket].push(w.wmoCode);
  }
  let dominantBucket = '';
  let dominantCount = 0;
  for (const [bucket, codes] of Object.entries(buckets)) {
    if (codes.length > dominantCount) {
      dominantBucket = bucket;
      dominantCount = codes.length;
    }
  }
  const dominantCode = buckets[dominantBucket][0];

  // Say what to pack, not what the sky does on average ("Mixed conditions"
  // told nobody anything). Built from the coldest low and how often it rains.
  const coldest = Math.min(...weather.map(w => w.tempMin));
  const rainShare = weather.reduce((s, w) => s + (
    w.usual ? w.usual.rainyYears / w.usual.years
      : (w.precipSum ?? 0) >= RAIN_MM || ['rain', 'snow'].includes(wmoBucket(w.wmoCode)) ? 1 : 0
  ), 0) / weather.length;
  const feel = coldest <= 36 ? 'Cold' : avgMax <= 60 ? 'Cool' : avgMax <= 75 ? 'Mild' : 'Warm';
  const wet = rainShare < 0.25 ? 'mostly dry' : rainShare < 0.5 ? 'some rain' : 'often wet';
  const pack = coldest <= 36 ? 'Warm coat and gloves' : coldest <= 50 ? 'A warm coat' : coldest <= 62 ? 'A light jacket' : 'Light layers';
  const conditionLabel = past ? `${feel} and ${wet}.` : `${feel} and ${wet}. ${pack}${rainShare >= 0.3 ? ' and an umbrella' : ''}.`;

  return { avgMax, avgMin, dominantCode, conditionLabel };
}

function wmoBucket(code: number): string {
  if (code === 0)  return 'clear';
  if (code <= 2)   return 'partly';
  if (code === 3)  return 'cloudy';
  if (code <= 49)  return 'fog';
  if (code <= 67)  return 'rain';
  if (code <= 77)  return 'snow';
  if (code <= 82)  return 'showers';
  return 'storm';
}

// Format a trip's date range as "May 23–25" or "Mar 1 – Apr 5"
function formatTripDateRange(start: string | null, end: string | null): string {
  if (!start) return '';
  const s = new Date(start + 'T00:00');
  const e = end ? new Date(end + 'T00:00') : null;
  const monthsSame = e && s.getMonth() === e.getMonth();
  const fmtMonth = (d: Date) => d.toLocaleDateString('en-US', { month: 'short' });
  if (!e || +e === +s) return `${fmtMonth(s)} ${s.getDate()}`;
  if (monthsSame) return `${fmtMonth(s)} ${s.getDate()}–${e.getDate()}`;
  return `${fmtMonth(s)} ${s.getDate()} – ${fmtMonth(e)} ${e.getDate()}`;
}

// ── DATE HELPERS ─────────────────────────────────────────────────────────────
// Derive a YYYY-MM-DD for a given day by offsetting from trip start
function dateForDay(dateStart: string, index: number): string {
  // Parse as local date to avoid UTC midnight timezone shift (same fix as shiftYear)
  const [y, m, day] = dateStart.split('-').map(Number);
  return fmtLocalDate(new Date(y, m - 1, day + index));
}

/** "Sat Feb 13": a day rail pill's date for its accessible name. */
function railDateName(dateStart: string, index: number): string {
  const [y, m, day] = dateStart.split('-').map(Number);
  const d = new Date(y, m - 1, day + index);
  return `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${d.toLocaleDateString('en-US', { month: 'short' })} ${d.getDate()}`;
}

// IATA carrier code → airline name for display. Data keeps the codes
// (parseLogisticsValue matches on them); unknown codes fall
// back to the raw code + number.
const AIRLINE_NAMES: Record<string, string> = {
  UA: 'United',
  DL: 'Delta',
  VS: 'Virgin Atlantic',
  AA: 'American',
  BA: 'British Airways',
  AF: 'Air France',
  KL: 'KLM',
  LH: 'Lufthansa',
  AC: 'Air Canada',
  EI: 'Aer Lingus',
  IB: 'Iberia',
  JL: 'Japan Airlines',
  NH: 'ANA',
};

function airlineDisplay(code: string, num: string): string {
  const name = AIRLINE_NAMES[code.toUpperCase()];
  return name ? `${name} ${num}` : `${code}${num}`;
}







// ── WEATHER HERO CARD ────────────────────────────────────────────────────────
function WeatherHeroCard({
  loading,
  weather,
  isSeasonal,
  expectSeasonal,
  past = false,
  fg,
  light = false,
}: {
  loading: boolean;
  weather: DayWeather[];
  isSeasonal: boolean;
  /** The trip is over: its days are the recorded weather (fetchWeather's
   *  archive / past-dates call), so no packing advice and "As it was". */
  past?: boolean;
  /** Seasonal averages are coming (the trip starts beyond the forecast window):
   *  the pill will carry a second line, so the shimmer reserves it too. */
  expectSeasonal: boolean;
  fg: string;
  /** A light band: the faded lines fall under 4.5:1 there, so they take the full fg. */
  light?: boolean;
}) {
  if (loading && weather.length === 0) {
    // Shimmer skeleton in the shape of the loaded pill. It is in the server
    // HTML, so it should be as tall as the pill that replaces it. The pill's
    // height depends on how its condition text wraps, so: the height this
    // phone saw on this page last time if there is one (lib/hold.ts), else the
    // pill's own line boxes, invisible (one line, or two for seasonal).
    // expectSeasonal comes from the date, which the prerender and the phone can
    // disagree on near the 16-day line; only a display value differs then.
    const ghost: React.CSSProperties = { visibility: 'hidden' };
    return (
      <div
        className="shimmer-anim"
        aria-label="Loading weather"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          maxWidth: 230,
          height: `var(${HOLD_VARS.w}, auto)`,
          padding: '10px 18px',
          border: '0.5px solid transparent',
          borderRadius: 999,
          backgroundImage: `linear-gradient(90deg, ${fg}14 25%, ${fg}2e 50%, ${fg}14 75%)`,
        }}
      >
        <span aria-hidden style={{ ...ghost, fontSize: 17, lineHeight: 1 }}>&nbsp;</span>
        <span aria-hidden style={{ ...ghost, fontSize: 13, fontWeight: 500 }}>&nbsp;</span>
        {/* The right column, one line or two; both always rendered so the
            server and the phone agree on the elements, only display differs */}
        <span aria-hidden suppressHydrationWarning style={{ ...ghost, display: expectSeasonal ? 'none' : 'block', marginLeft: 'auto', fontSize: 12, lineHeight: 1.3 }}>&nbsp;</span>
        <span aria-hidden suppressHydrationWarning style={{ ...ghost, display: expectSeasonal ? 'block' : 'none', marginLeft: 'auto', fontSize: 12, lineHeight: 1.3 }}>
          &nbsp;<br />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.1em' }}>&nbsp;</span>
        </span>
      </div>
    );
  }

  const summary = summarizeWeather(weather, past);
  if (!summary) return null;

  const { icon } = wmoDisplay(summary.dominantCode);

  return (
    <div className="wx-pill" style={{
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      padding: '10px 18px',
      background: `${fg}1f`,
      border: `0.5px solid ${fg}2c`,
      backdropFilter: 'blur(8px)',
      WebkitBackdropFilter: 'blur(8px)',
      borderRadius: 999,
    }}>
      <span style={{ fontSize: 17, lineHeight: 1 }}>{icon}</span>
      <span style={{ fontSize: 13, fontWeight: 500, color: fg, whiteSpace: 'nowrap' }}>
        avg {summary.avgMax}° / {summary.avgMin}°F
      </span>
      <span className="wx-cond" style={{
        marginLeft: 'auto',
        fontSize: 12,
        color: light ? fg : `${fg}cc`,
        textAlign: 'right',
        lineHeight: 1.3,
      }}>
        {summary.conditionLabel}
        {(isSeasonal || past) && (
          <>
            <br />
            <span style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: light ? fg : `${fg}77`,
              display: 'inline-block',
              textWrap: 'balance',
            }}>
              {isSeasonal ? 'Usual for these dates' : 'As it was'}
            </span>
          </>
        )}
      </span>
    </div>
  );
}

// ── FULL LOGISTICS SECTION ───────────────────────────────────────────────────
const CATEGORY_LABELS: Record<string, string> = {
  flight: 'Getting there',
  train:  'Trains',
  hotel:  'Where you sleep',
  bags:   'Bags',
  info:   'Good to know',
  book:   'Book ahead · only you see this',
  other:  'Other',
};

// Good to know also carries the numbers nobody looks up until they need them,
// picked by the countries the days are in (lib/emergency.ts).

// Inline SVG icons per category (24x24 viewBox, stroke-only)
function CategoryIcon({ cat, color }: { cat: string; color: string }) {
  const s = { width: 15, height: 15, display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 } as React.CSSProperties;
  const p = { fill: 'none', stroke: color, strokeWidth: 1.75, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (cat === 'flight') return (
    <svg viewBox="0 0 24 24" style={s}><path {...p} d="M21 16v-2l-8-5V3.5A1.5 1.5 0 0 0 11.5 2h0A1.5 1.5 0 0 0 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>
  );
  if (cat === 'train') return (
    <svg viewBox="0 0 24 24" style={s}><rect {...p} x="4" y="3" width="16" height="13" rx="2"/><path {...p} d="M4 11h16M12 3v8M8 19l-2 2M16 19l2 2M9 19h6"/></svg>
  );
  if (cat === 'hotel') return (
    <svg viewBox="0 0 24 24" style={s}><path {...p} d="M3 21V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14M3 21h18M9 21v-6h6v6M9 7h1m4 0h1M9 11h1m4 0h1"/></svg>
  );
  if (cat === 'book') return (
    <svg viewBox="0 0 24 24" style={s}><rect {...p} x="3" y="4" width="18" height="18" rx="2"/><path {...p} d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/></svg>
  );
  return (
    <svg viewBox="0 0 24 24" style={s}><path {...p} d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zM14 2v6h6M9 13h6M9 17h6"/></svg>
  );
}

const CATEGORY_ORDER = ['flight', 'train', 'hotel', 'bags', 'info', 'other', 'book'];

// Parse a value_md string into { headline, secondary, detail } based on category
function parseLogisticsValue(value: string, category: string): { headline: string; secondary: string; detail: string } {
  const parts = value.split(' - ').map(p => p.trim()).filter(Boolean);

  if (category === 'flight') {
    // "UA970 - Sun, May 24 - ORD to FCO - Departs 3:45 PM - Arrives 7:55 AM - Seats 42J / 42K"
    // Extract route (contains "to" or "→"), flight number, date, times
    const routePart = parts.find(p => /\bto\b|→/.test(p)) ?? '';
    const route = routePart.replace(/\s+to\s+/i, ' → ').replace(/\s+/g, ' ');
    const rawFlightNum = parts.find(p => /^[A-Z]{2}\d+/.test(p.trim())) ?? '';
    const numMatch = rawFlightNum.match(/^([A-Z]{2})\s*(\d{1,4})/);
    const flightNum = numMatch ? airlineDisplay(numMatch[1], numMatch[2]) : rawFlightNum;
    const datePart = parts.find(p => /(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i.test(p) && !/depart|arriv/i.test(p)) ?? '';
    const departs = parts.find(p => /depart/i.test(p))?.replace(/departs?\s*/i, '') ?? '';
    const arrives = parts.find(p => /arriv/i.test(p))?.replace(/arriv[a-z]*\s*/i, '') ?? '';
    const timeStr = [departs && `Departs ${departs}`, arrives && `Arrives ${arrives}`].filter(Boolean).join(' · ');
    // Anything the sub-parsers did not claim (seats, confirmation) still shows
    const leftover = parts.filter(p => p !== routePart && p !== rawFlightNum && p !== datePart && !/depart|arriv/i.test(p));
    return {
      headline: route,
      secondary: [flightNum, datePart].filter(Boolean).join(' · '),
      detail: [timeStr, ...leftover].filter(Boolean).join(' · '),
    };
  }

  if (category === 'train') {
    // "Wed, May 27 - Suggested 10:00 AM Frecciarossa - Roma Termini to Firenze SMN - Arrives approx 11:35 AM"
    const routePart = parts.find(p => /\bto\b|→/.test(p)) ?? '';
    const route = routePart.replace(/\s+to\s+/i, ' → ');
    const datePart = parts.find(p => /(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)/i.test(p)) ?? '';
    const trainType = parts.find(p => /frecciarossa|italo|intercity|tgv|eurostar/i.test(p))
      ?.replace(/suggested\s*/i, '').replace(/\d{1,2}:\d{2}\s*(AM|PM)/i, '').trim() ?? '';
    const timePart = parts.find(p => /suggested|depart|arriv|\d{1,2}:\d{2}/i.test(p) && p !== routePart && p !== datePart);
    const timeStr = timePart?.replace(/suggested\s*/i, '').trim() ?? '';
    return {
      headline: route || parts[0] || '',
      secondary: [datePart, timeStr].filter(Boolean).join(' · '),
      detail: trainType,
    };
  }

  if (category === 'hotel') {
    // "May 25-27 - 2 nights - Check-in 2:00 PM - Check-out 10:00 AM - Conf #21773523"
    const datePart = parts.find(p => /may|jun|jul|aug|sep|oct|nov|dec|jan|feb|mar|apr/i.test(p) && /\d/.test(p)) ?? '';
    const nights = parts.find(p => /night/i.test(p)) ?? '';
    const checkin = parts.find(p => /check.?in/i.test(p)) ?? '';
    const conf = parts.find(p => /conf|#/i.test(p)) ?? '';
    // Every leftover part: the hotel link and the note after it ("king",
    // "desk 7am to 9pm"), not just the first.
    const extra = parts.filter(p => p !== datePart && p !== nights && p !== checkin && p !== conf && !/check.?out/i.test(p) && p.length > 2).join(' · ');
    return {
      headline: [datePart, nights].filter(Boolean).join(' · '),
      secondary: checkin,
      detail: [extra, conf].filter(Boolean).join(' · '),
    };
  }

  if (category === 'book') {
    // "Tue, May 26 - 3:00 PM - confirm tickets in hand"; a single-segment row
    // is a list of places and belongs in the body, not the bold headline
    if (parts.length <= 1) return { headline: '', secondary: '', detail: value };
    const datePart = parts[0] ?? '';
    const timePart = parts[1] ?? '';
    const note = parts.slice(2).join(' · ');
    return {
      headline: [datePart, timePart].filter(Boolean).join(' · '),
      secondary: '',
      detail: note,
    };
  }

  // fallback: first part = headline, rest = detail
  return {
    headline: parts[0] ?? value,
    secondary: '',
    detail: parts.slice(1).join(' · '),
  };
}

function LogisticsSection({ logistics, theme, tonight, past = false, emergency = [] }: { logistics: Logistics[]; theme: { bg: string; fg: string }; tonight?: { stay: Stay; label: string; tz?: string | null; prev?: Stay | null; next?: Stay | null } | null;
  /** The trip is over: "Where you stayed", and no Book ahead group. */
  past?: boolean;
  /** Emergency numbers for these days' countries; none for a country without verified ones. */
  emergency?: { label: string; md: string }[] }) {
  const byCategory: Record<string, Logistics[]> = {};
  // A past trip is a record: its booking to-dos stay in the database, unshown.
  if (past) logistics = logistics.filter(row => row.column_key !== 'book');
  if (logistics.length) {
    logistics = [...logistics, ...emergency.map((e, i) => ({ id: -1 - i, trip_id: 0, column_key: 'logistics', category: 'info', label: e.label, value_md: e.md, sort_order: 999 + i }) as Logistics)];
  }
  for (const row of logistics) {
    // Rows authored in the admin's "book" column always group under Book Ahead,
    // regardless of their category value
    const cat = row.column_key === 'book' ? 'book' : (row.category || 'other');
    if (!byCategory[cat]) byCategory[cat] = [];
    byCategory[cat].push(row);
  }

  const categories = CATEGORY_ORDER.filter(c => byCategory[c]?.length > 0);
  // The band as text only on a dark theme; a light one uses its fg (lib/stayColors).
  const ink = themeInk(theme);
  const softInk = themeInk(theme, true);
  const light = heroIsLight(theme.bg);

  if (categories.length === 0) {
    return (
      <div style={{
        padding: '40px 20px',
        textAlign: 'center',
        fontFamily: 'var(--font-mono)',
        fontSize: 11,
        letterSpacing: '0.18em',
        textTransform: 'uppercase',
        color: 'var(--ink-4)',
      }}>
        No logistics added yet.
      </div>
    );
  }

  return (
    <div style={{ padding: '12px 12px 40px' }}>
      {tonight && <TonightCard stay={tonight.stay} label={tonight.label} tz={tonight.tz} prev={tonight.prev} next={tonight.next} />}
      {categories.map(cat => (
        <div key={cat} style={{ marginBottom: 16 }}>

          {/* Section banner — matches day banner style */}
          <div style={{
            position: 'relative',
            background: `${theme.bg}22`,
            border: `0.5px solid ${theme.bg}4d`,
            borderRadius: 14,
            padding: '11px 14px 11px 20px',
            marginBottom: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            overflow: 'hidden',
          }}>
            <div style={{
              position: 'absolute',
              left: 0, top: 8, bottom: 8,
              width: 4,
              background: theme.bg,
              borderRadius: 4,
            }} />
            <CategoryIcon cat={cat} color={ink} />
            <span style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: ink,
              fontWeight: 500,
            }}>
              {tieLabel(cat === 'hotel' && past ? 'Where you stayed' : CATEGORY_LABELS[cat] ?? cat)}
            </span>
          </div>

          {/* Cards — flex column on phones, 2-up grid on desktop (planning mode) */}
          <div className="logistics-cards">
            {byCategory[cat].map(row => {
              const { headline, secondary, detail } = parseLogisticsValue(row.value_md, cat);
              return (
                <div
                  key={row.id}
                  id={`log-${row.id}`}
                  style={{
                    scrollMarginTop: 'calc(env(safe-area-inset-top, 0px) + 16px)',
                    position: 'relative',
                    background: 'var(--surface)',
                    border: '0.5px solid var(--border)',
                    borderRadius: 14,
                    padding: '12px 14px 12px 18px',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{
                    position: 'absolute',
                    left: 0, top: 8, bottom: 8,
                    width: 3,
                    background: theme.bg,
                    borderRadius: 4,
                    // A light band is already pale; at 40% it would vanish.
                    opacity: light ? 1 : 0.4,
                  }} />
                  <div style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: softInk,
                    marginBottom: 4,
                    textWrap: 'balance',
                  }}>
                    {tieLabel(row.label)}
                  </div>
                  {(headline || secondary) && <div style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: 8,
                    flexWrap: 'wrap',
                    marginBottom: secondary || detail ? 2 : 0,
                  }}>
                    {headline && <span
                      style={{ fontSize: 15, fontWeight: 500, color: 'var(--ink)' }}
                      className="body-content"
                      dangerouslySetInnerHTML={{ __html: renderMd(headline) }}
                    />}
                    {secondary && (
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-3)', textWrap: 'pretty' }}>
                        {tieLabel(secondary)}
                      </span>
                    )}
                  </div>}
                  {detail && (
                    <div
                      style={{ fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.55 }}
                      className="body-content"
                      dangerouslySetInnerHTML={{ __html: renderMd(detail) }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── STOP ROW ────────────────────────────────────────────────────────────────
// 3px accent bar on left matches the tag pill's color family.
// Time label tinted in the pill's dark text color to tie everything together.
function safeDecode(q: string): string {
  try { return decodeURIComponent(q.replace(/\+/g, ' ')); } catch { return q; }
}

// Directions to the stop's first place link (review C), not for the travel
// legs themselves. The link's query is already URL-encoded. China trips link
// Apple Maps (lib/maps.ts), so read its `q=` there instead. Shared by the stop
// card and the Now card.
function stopDirections(stop: Stop, apple: boolean): string | null {
  const dirQuery = /^(travel|flight|train)/i.test(stop.tag) ? null
    : apple ? stop.body_md?.match(/maps\.apple\.com\/\?(?:[^)\s"]*&)?q=([^&)\s"]+)/)?.[1] ?? null
    : stop.body_md?.match(/google\.com\/maps\/search\/\?api=1&query=([^)\s"]+)/)?.[1] ?? null;
  return !dirQuery ? null
    : apple ? appleDirectionsUrl(safeDecode(dirQuery))
    : `https://www.google.com/maps/dir/?api=1&destination=${dirQuery}&travelmode=transit`;
}

function StopRow({ stop, stamp, footer, accent, tz, dress = null, dawn = false, checkIn = null, leg = null }: {
  stop: Stop; stamp?: React.ReactNode; footer?: React.ReactNode; accent?: string; tz?: string | null;
  /** Today, inside this journey's legs: the dropdown names the next leg. */
  leg?: LegNow | null;
  /** This stop is its stay's check-in: the night-band card (CheckIn.tsx). */
  checkIn?: CheckIn | null;
  /** The first stop after a night train: a small sunrise before its time. */
  dawn?: boolean;
  /** Destination dress for this stop's own fields (local station names, the phrase chip). */
  dress?: Dress;
}) {
  // Trains you have to be on and flights get the ticket, in the day's colour.
  if (accent && !(stop.is_optional && !stop.added) && isJourney(stop)) {
    return <JourneyTicket stop={stop} accent={accent} tz={tz} dress={dress} stamp={stamp} footer={footer} legNow={leg} />;
  }
  // Short hops that opt in (hop_mode) are a stub, the ticket's torn-off end;
  // one with a phrase stays a card so the Say it chip keeps its place.
  if (accent && isStub(stop) && !hasPhrase(stop, dress)) {
    return <TravelStub stop={stop} accent={accent} dress={dress} stamp={stamp} footer={footer} />;
  }
  const tagColor = TAG_COLORS[stop.tag_color] ?? TAG_COLORS.gray;
  const bodyHtml = gloss(renderMd(stop.body_md), dress);
  // An optional stop only reaches the timeline once it has been added from the
  // maybes; then it is part of the plan and no longer reads as optional.
  const faded = stop.is_optional && !stop.added;
  const baseTag = faded && !/optional/i.test(stop.tag) ? `${stop.tag} · optional` : stop.tag;
  const tagText = stop.duration_label ? `${baseTag} · ${stop.duration_label}` : baseTag;
  const apple = useAppleMaps();
  // A finished trip links the place itself (its Maps search), not directions.
  const fin = useFinished();
  const dirHref = fin ? (/^(travel|flight|train)/i.test(stop.tag) ? null : firstMapsUrl(stop.body_md)) : stopDirections(stop, apple);
  const dirLabel = fin ? 'Maps ↗' : 'Directions ↗';
  const reserved = useReserved(stop.id);
  const bookingHref = useBookingHref(stop.id);
  if (checkIn) {
    return <CheckInCard stop={stop} checkIn={checkIn} bodyHtml={bodyHtml} dirHref={dirHref} dress={dress} stamp={stamp} footer={footer} dawn={dawn} />;
  }
  return (
    <article id={`stop-${stop.id}`} style={{
      position: 'relative',
      display: 'grid',
      // Time and tag sit on a meta row above the title so the text runs the
      // card's full width; the second column is only for the verdict stamp.
      gridTemplateColumns: stamp ? '1fr auto' : '1fr',
      gap: 6,
      background: 'var(--surface)',
      border: '0.5px solid var(--border)',
      borderRadius: 14,
      padding: '12px 14px 12px 18px',
      marginTop: 8,
      overflow: 'hidden',
      scrollMarginTop: 'calc(env(safe-area-inset-top, 0px) + 64px)',
    }}>
      <div style={{
        position: 'absolute',
        left: 0,
        top: 8,
        bottom: 8,
        width: 3,
        background: tagColor.bar,
        borderRadius: 4,
        opacity: faded ? 0.4 : 1,
      }} />
      {/* A finished trip's photos lead the card, inside its padding (StopPhotos). */}
      {stop.photos?.length ? (
        <StopPhotos photos={stop.photos} style={{ gridColumn: '1 / -1', marginBottom: 4 }} />
      ) : null}
      {reserved && <ReservedCorner flag={reserved} href={bookingHref} />}
      <div style={{ minWidth: 0 }}>
        {/* With a reserved corner the meta row stops short of it; the title below already clears it. */}
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 8px', marginBottom: 6, paddingRight: reserved ? (bookingHref ? CORNER_ROOM_LINKED : CORNER_ROOM) : 0 }}>
          {stop.time_label && (
            <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 600, color: tagColor.text }}>
              {dawn && <SunriseMark />}
              {stop.time_label}
            </span>
          )}
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 500, letterSpacing: '0.1em',
            // 10px is a pill on one line and a rounded box when a long tag wraps.
            textTransform: 'uppercase', padding: '2px 9px', borderRadius: 10,
            background: tagColor.bg, color: tagColor.text,
          }}>
            <TagIcon tag={stop.tag} />
            {tagText}
          </span>
          <WhoChip who={stop.who} />
        </div>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)', lineHeight: 1.35, marginBottom: 4, fontStyle: faded ? 'italic' : 'normal', textWrap: 'balance' }}>
          {stop.title}
        </h3>
        {bodyHtml && (
          <div
            style={{ fontSize: 14, fontWeight: 400, color: 'var(--ink-2)', lineHeight: 1.6 }}
            className="body-content"
            dangerouslySetInnerHTML={{ __html: bodyHtml }}
          />
        )}
        {hasPhrase(stop, dress) ? (
          // Say it / Show it shares the Directions row, or makes one of its own.
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 6 }}>
            {dirHref && (
              <a href={dirHref}
                target="_blank" rel="noopener noreferrer"
                style={{ fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '0.06em', color: tagColor.text, textDecoration: 'none', borderBottom: '1px solid currentColor' }}>
                {dirLabel}
              </a>
            )}
            <SayChip stop={stop} dress={dress} color={tagColor.text} />
          </div>
        ) : dirHref && (
          <a href={dirHref}
            target="_blank" rel="noopener noreferrer"
            style={{ display: 'inline-block', marginTop: 6, fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '0.06em', color: tagColor.text, textDecoration: 'none', borderBottom: '1px solid currentColor' }}>
            {dirLabel}
          </a>
        )}
        {/* The owner's desk cards: one button each, the first solid ink. */}
        <DeskButtons stopId={stop.id} variant="stop" color={tagColor.bar} />
        {/* The fixed point's foot, then the owner's footer (the prep stub is last) */}
        <FixedFoot stop={stop} />
        {footer}
      </div>
      {stamp && <div style={{ paddingTop: reserved ? 24 : 1 }}>{stamp}</div>}
    </article>
  );
}

// A stop already behind you today: one grey line, time and title. Tap opens the
// full card again (and it stays open). Keeps the stop's anchor, so a link to
// #stop-N still lands on it.
function FoldedStop({ stop, children }: { stop: Stop; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  if (open) return <div style={{ opacity: 0.6 }}>{children}</div>;
  return (
    <button id={`stop-${stop.id}`} type="button" onClick={() => setOpen(true)} className="tap" style={{
      display: 'flex', alignItems: 'baseline', gap: 10, width: '100%', textAlign: 'left',
      background: 'none', border: 'none', padding: '6px 4px', marginTop: 2, cursor: 'pointer',
      color: 'var(--ink-4)', font: 'inherit', fontSize: 13.5, lineHeight: 1.35,
      scrollMarginTop: 'calc(env(safe-area-inset-top, 0px) + 64px)',
    }}>
      <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 12, width: 62, flex: 'none' }}>{stop.time_label}</span>
      <span className="folded-title" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{stop.title}</span>
    </button>
  );
}

const DAY_HEADER_MARGIN = 20;

// ── DAY BLOCK ────────────────────────────────────────────────────────────────
// The header is glass and sticks under the status bar while its stops scroll, so
// the date stays readable over the cards beneath it. The wrapping <section> is
// the sticky container, so each header releases when the next day arrives.
// ── DESTINATION DRESS ────────────────────────────────────────────────────────
// Japan and China trips (dressFor in lib/maps.ts); Italy wears only the door
// line here, never the weekday characters (cjkDress). Every
// other trip renders none of this.

/** What people say at the door: on the way out above day 1, coming home in the footer. */
function DoorLine({ dress, which }: { dress: Exclude<Dress, null>; which: 'out' | 'home' }) {
  const { local, reading } = doorLine(dress, which);
  // Italy: the Italian alone, no reading, a step larger than the romaji.
  if (dress === 'it' || reading === null) return (
    <div style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
      <span lang="it" style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 400, fontSize: 19, color: 'var(--ink-2)' }}>{local}</span>
    </div>
  );
  // Japan: the reading is the larger (Nathan learns by sound). China: the characters.
  const ja = dress === 'ja';
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 8, whiteSpace: 'nowrap', color: 'var(--ink-2)' }}>
      <span lang={dress} style={{ fontFamily: cjkFont(dress), fontSize: ja ? 13 : 16, letterSpacing: '0.1em', color: ja ? 'var(--ink-3)' : 'var(--ink-2)' }}>{local}</span>
      <span aria-hidden style={{ color: 'var(--ink-4)', fontSize: 12 }}>·</span>
      {/* Pinyin in Georgia: Fraunces italic draws the macron of ā off its letter. */}
      <span style={{ fontFamily: ja ? 'var(--font-serif)' : "Georgia, 'Times New Roman', serif", fontStyle: 'italic', fontWeight: ja ? 300 : 400, fontSize: ja ? 16 : 14, color: ja ? 'var(--ink-2)' : 'var(--ink-3)' }}>{reading}</span>
    </div>
  );
}

// ── WHICH DAY IS IN VIEW ─────────────────────────────────────────────────────
// The scroll tracker's state (the day in view, the pinned and leaving headers,
// whether the rail under a folded header is open) lives in this small store,
// not in TripView's state (2026-11-15). As state it re-rendered the whole trip
// at every day boundary: 34 DayBlocks and 240 stop rows on Japan, ~60 ms at a
// 4x CPU slowdown, and a tap on the day rail did that 11 times over. Only the
// headers and the two DayRails read it, each through a selector, so a boundary
// now re-renders the day being left, the day being entered and the rails.
// Don't move these back into useState on TripView.
interface DayScroll { active: number; pinned: number; leaving: number; railOpen: boolean }
const DAY_SCROLL_START: DayScroll = { active: 0, pinned: -1, leaving: -1, railOpen: false };

function createDayScroll() {
  let state = DAY_SCROLL_START;
  const subs = new Set<() => void>();
  return {
    get: () => state,
    set(patch: Partial<DayScroll> | ((s: DayScroll) => Partial<DayScroll>)) {
      const next = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
      if (next.active === state.active && next.pinned === state.pinned
        && next.leaving === state.leaving && next.railOpen === state.railOpen) return;
      state = next;
      subs.forEach(f => f());
    },
    subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  };
}
type DayScrollStore = ReturnType<typeof createDayScroll>;
const DayScrollContext = createContext<DayScrollStore | null>(null);
const noSubscribe = () => () => {};

/** A slice of the scroll state; re-renders only when the slice changes. Return a primitive. */
function useDayScroll<T>(select: (s: DayScroll) => T): T {
  const store = useContext(DayScrollContext);
  return useSyncExternalStore(
    store ? store.subscribe : noSubscribe,
    () => select(store ? store.get() : DAY_SCROLL_START),
    () => select(DAY_SCROLL_START),
  );
}

/** DayRail with its active chip read from the scroll store. */
function LiveDayRail(props: Omit<React.ComponentProps<typeof DayRail>, 'active'>) {
  const active = useDayScroll(s => s.active);
  return <DayRail {...props} active={active} />;
}

function DayBlock({
  day,
  weather,
  dayIndex,
  dayTotal,
  themeColor,
  isToday,
  rail,
  showToday,
  onToday,
  stampFor,
  afterStops,
  stay,
  stops,
  footerFor,
  maybe,
  afterStop,
  nowMin,
  stopDress = null,
  dawn = false,
  checkIn = null,
  nearMe = null,
  tomorrow = null,
  onSeeTomorrow,
}: {
  /** Today only, when there is a next day on this page: its card (lib/dayFold). */
  tomorrow?: Tomorrow | null;
  onSeeTomorrow?: () => void;
  /** Today on a Japan day only: the saved-places map on Near me (nearMeHref). */
  nearMe?: string | null;
  /** The day before ended on a night train: its first stop gets a sunrise. */
  dawn?: boolean;
  /** The day a stay opens: its first check-in stop gets the night-band card. */
  checkIn?: CheckIn | null;
  /** For the stops' own dressed fields: the day's dress, else the trip's. A flight
   *  day out of LA wears no dress, but its ticket can still name 東京 in Japanese. */
  stopDress?: Dress;
  /** Today only: minutes after midnight in the day's zone, for the Now card. */
  nowMin?: number | null;
  /** Where you sleep tonight: names the town and colours the accent. */
  stay?: Stay | null;
  /** The timeline, maybes included in place. Defaults to all of the day's stops. */
  stops?: Stop[];
  footerFor?: (stop: Stop) => React.ReactNode;
  /** Owner only: rows placed by time after a stop (null: before the first). */
  afterStop?: (stop: Stop | null) => React.ReactNode;
  /** An un-added maybe, drawn where it would fit; null means "a normal stop". */
  maybe?: (stop: Stop, accent: string) => React.ReactNode | null;
  stampFor?: (stop: Stop) => React.ReactNode;
  /** The owner's unplanned places and the add button. Absent for everyone else. */
  afterStops?: React.ReactNode;
  day: Day;
  weather: DayWeather | null;
  dayIndex: number;
  dayTotal: number;
  themeColor: { bg: string; fg: string };
  isToday: boolean;
  rail: React.ReactNode;
  showToday: boolean;
  onToday: () => void;
}) {
  const { headline, subtitle } = parseDayLabel(day.label);
  const all = stops ?? day.stops ?? [];
  const basedAt = useFinished()?.mode === 'plan';
  // Un-added maybes are placed by kind (review G): a day swap goes to the top,
  // an "instead" goes right under the stop it replaces, an extra stays in time
  // order. Once added to the plan, a stop is just a stop.
  const unadded = (s: Stop) => s.is_optional && !s.added;
  const swaps = all.filter(s => unadded(s) && s.maybe_kind === 'swap');
  const insteadOf = new Map<number, Stop[]>();
  for (const s of all) {
    if (unadded(s) && s.maybe_kind === 'instead' && s.replaces_stop_id && all.some(t => t.id === s.replaces_stop_id)) {
      insteadOf.set(s.replaces_stop_id, [...(insteadOf.get(s.replaces_stop_id) ?? []), s]);
    }
  }
  const moved = new Set([...swaps, ...[...insteadOf.values()].flat()].map(s => s.id));
  const list = all.filter(s => !moved.has(s.id));
  const dawnId = dawn ? list.find(s => !unadded(s) && s.time_label)?.id : undefined;
  // At most one per stay: the first check-in stop on the day it opens.
  const checkInId = checkIn ? list.find(isCheckInStop)?.id : undefined;
  const headFor = (s: Stop) => s.maybe_head || (s.maybe_kind === 'swap' ? 'another way to do today' : s.maybe_kind === 'instead' ? 'or, instead of this' : "if there's time");
  /** Maybes in a row, with a heading wherever the heading changes. */
  const maybeRun = (run: Stop[]) => run.map((st, k) => {
    const m = maybe?.(st, accent);
    if (!m) return null;
    const head = headFor(st);
    const starts = k === 0 || headFor(run[k - 1]) !== head;
    return <Fragment key={st.id}>{starts && <MaybeRunHead accent={accent} label={head} />}{m}</Fragment>;
  });
  const now = nowMin != null ? nowState(list, nowMin) : null;
  // Deadlines (lib/deadlines.ts): today only, never on a trip that is over.
  const deadlinesOn = useDeadlines().on;
  const dl = deadlinesOn && nowMin != null ? deadlineNow(day, list, nowMin) : null;
  // Inside a journey with legs (lib/legs.ts), the next leg is what's next,
  // not the next stop; a red deadline card still wins. After the last
  // arrival it's null and the itinerary takes over again.
  const ln = nowMin != null ? legNow(list, nowMin) : null;
  const legCard = ln && !isRed(dl) ? ln : null;
  const nowStop = legCard ? legCard.stop : dl?.kind === 'next-fixed' ? dl.p.stop : now?.nextStop;
  const apple = useAppleMaps();
  const accent = isToday ? 'var(--brass)' : stay ? stayTone(stay, null) : themeInk(themeColor, true);
  // Folded while its header is pinned, or on its way out under the next day's
  const folded = useDayScroll(s => s.pinned === dayIndex || s.leaving === dayIndex);
  const railOpen = useDayScroll(s => s.railOpen && s.pinned === dayIndex);
  const dayScroll = useContext(DayScrollContext);
  const onToggleRail = () => dayScroll?.set(s => ({ railOpen: !s.railOpen }));

  const weatherPill = weather && (
    <span className="num" style={{
      flexShrink: 0,
      display: 'inline-flex',
      alignItems: 'center',
      gap: 4,
      fontFamily: 'var(--font-mono)',
      fontSize: 11,
      color: 'var(--ink-3)',
      background: 'var(--surface)',
      border: '0.5px solid var(--border)',
      borderRadius: 999,
      padding: '3px 9px',
      whiteSpace: 'nowrap',
    }}>
      <span style={{ fontSize: 11, lineHeight: 1 }}>{wmoDisplay(weather.wmoCode).icon}</span>
      {weather.tempMax}° / {weather.tempMin}°
    </span>
  );
  // The folded row is one line on a phone: the icon and the high are enough,
  // and every character saved goes to the subtitle.
  const foldedWeather = weather && (
    <span className="num fold-wx" style={{
      flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 3,
      fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-3)', whiteSpace: 'nowrap',
    }}>
      <span style={{ fontSize: 12, lineHeight: 1 }}>{wmoDisplay(weather.wmoCode).icon}</span>
      {weather.tempMax}°
    </span>
  );

  return (
    <section id={`day-${dayIndex}`} data-day-idx={dayIndex} className="row-in" style={{ animationDelay: `${Math.min(dayIndex, 8) * 40}ms`, scrollMarginTop: 'calc(env(safe-area-inset-top, 0px) + 8px)' }}>
      {/* Sticky header. While its day scrolls it pins under the status bar and
          folds to one line; tapping the folded line drops the day rail out
          beneath it. DAY_HEADER_MARGIN is what the scroll tracker uses to tell
          "pinned" from "in flow".

          Both variants render into the same grid cell and toggle with
          visibility, so the sticky box always takes the full header's height
          and folding changes no layout at all. Nothing in here may change
          height on scroll: the day below would move, the tracker would see a
          different day at the top, and the two would chase each other. */}
      <div
        data-day-header
        style={{
          position: 'sticky',
          top: 'calc(env(safe-area-inset-top, 0px) + 8px)',
          zIndex: 5,
          margin: `${DAY_HEADER_MARGIN}px 12px 0`,
          display: 'grid',
          // minmax(0, …) so the one-line folded row's nowrap content can't
          // widen the shared cell past the screen and drag the full header
          // with it; the folded subtitle ellipsizes instead
          gridTemplateColumns: 'minmax(0, 1fr)',
          pointerEvents: 'none',
        }}
      >
        {/* Folded: one line, at the top of the cell */}
        <div
          className="glass"
          onClick={onToggleRail}
          role="button"
          aria-expanded={railOpen}
          aria-hidden={!folded}
          style={{
            gridArea: '1 / 1',
            alignSelf: 'start',
            position: 'relative',
            visibility: folded ? 'visible' : 'hidden',
            pointerEvents: folded ? 'auto' : 'none',
            padding: '8px 12px 8px 18px',
            borderRadius: 12,
            lineHeight: 1.5,
            cursor: 'pointer',
          }}
        >
          <div style={{ position: 'absolute', left: 0, top: 8, bottom: 8, width: 4, background: accent, borderRadius: 4 }} />
          {/* Under 260px (200% zoom) the folded row keeps the date, the dot that
              jumps to today and the chevron; its weather and the word "today" go. */}
          <div className="fold-row" style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 24 }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, fontSize: 16, color: 'var(--ink)', lineHeight: 1.1, whiteSpace: 'nowrap', margin: 0 }}>
              {headline}
            </h2>
            {/* "Day 4" lives in the unfolded header; folded, the room goes to the subtitle */}
            {isToday && (
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: accent, whiteSpace: 'nowrap' }}>
                today
              </span>
            )}
            {subtitle && (
              <span style={{ fontSize: 13, color: 'var(--ink-3)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {subtitle}
              </span>
            )}
            {!subtitle && <span style={{ flex: 1 }} />}
            {showToday && (
              <button
                type="button"
                onClick={e => { e.stopPropagation(); onToday(); }}
                aria-label="Jump to today"
                style={{
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  minHeight: 26,
                  padding: '0 9px',
                  borderRadius: 999,
                  border: '1px solid var(--brass)',
                  color: 'var(--brass)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                }}
              >
                <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--brass)' }} />
                <span className="fold-today-label">today</span>
              </button>
            )}
            {nearMe && (
              <a href={nearMe} className="tap hit-44 fold-near" onClick={e => e.stopPropagation()} style={{
                flexShrink: 0, fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-2)', whiteSpace: 'nowrap',
              }}>
                Near me{'\u00a0'}›
              </a>
            )}
            {foldedWeather}
            <span aria-hidden style={{
              width: 7, height: 7, flexShrink: 0,
              borderRight: '1.5px solid var(--ink-4)', borderBottom: '1.5px solid var(--ink-4)',
              transform: railOpen ? 'rotate(-135deg) translate(-2px, -2px)' : 'rotate(45deg) translate(-2px, -2px)',
              transition: 'transform 0.16s ease',
            }} />
          </div>
          {/* The rail hangs below the folded card out of flow, so opening it
              cannot change the sticky box's height either */}
          {folded && railOpen && (
            <div
              className="glass"
              onClick={e => e.stopPropagation()}
              style={{ position: 'absolute', left: 0, right: 0, top: 'calc(100% + 6px)', padding: 10, borderRadius: 12 }}
            >
              {rail}
            </div>
          )}
        </div>
        {/* Full: the three-line header that sets the cell's height */}
        <div
          className="glass"
          aria-hidden={folded}
          style={{
            gridArea: '1 / 1',
            position: 'relative',
            visibility: folded ? 'hidden' : 'visible',
            pointerEvents: folded ? 'none' : 'auto',
            padding: '12px 14px 11px 20px',
            borderRadius: 14,
            lineHeight: 1.5,
          }}
        >
          <div style={{ position: 'absolute', left: 0, top: 10, bottom: 10, width: 4, background: accent, borderRadius: 4 }} />
          <div className="day-head-row" style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 11.5,
                letterSpacing: '0.18em',
                textTransform: 'uppercase',
                color: accent,
                marginBottom: 3,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                columnGap: 8,
              }}>
                {/* Three pieces that each hold together: "Day 2 of 17", "· Tokyo"
                    and "today" wrap as wholes, never a word at a time. */}
                <span style={{ whiteSpace: 'nowrap' }}>Day {dayIndex + 1} of {dayTotal}</span>
                {stay && (stay.place.length <= 16
                  ? <span style={{ whiteSpace: 'nowrap' }}>· {stay.place}</span>
                  // A long place ("Yulong River and the Ten-Mile Gallery") wraps between its words.
                  : <span style={{ minWidth: 0 }}>·{'\u00a0'}{tieLabel(stay.place)}</span>)}
                {isToday && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--brass)', boxShadow: '0 0 0 3px rgba(184,148,78,0.22)' }} />
                    today
                  </span>
                )}
              </div>
              <h2 style={{
                fontFamily: 'var(--font-serif)',
                fontWeight: 400,
                fontSize: 18,
                letterSpacing: '-0.005em',
                color: 'var(--ink)',
                lineHeight: 1.15,
                marginBottom: subtitle ? 3 : 0,
              }}>
                {headline}
              </h2>
              {subtitle && (
                // A sentence, so it's set like the hero's subtitle: italic
                // serif, with the lines balanced when it runs to two. In mono
                // it wrapped raggedly and read as a second label.
                <div style={{
                  fontFamily: 'var(--font-serif)',
                  fontStyle: 'italic',
                  fontWeight: 300,
                  fontSize: 14.5,
                  color: 'var(--ink-2)',
                  lineHeight: 1.35,
                  textWrap: 'balance',
                }}>
                  {tieLabel(subtitle)}
                </div>
              )}
              {basedAt && stay?.hotel && (
                // The planner version: where the day starts and ends, linked.
                <div style={{ marginTop: 4, fontSize: 13, color: 'var(--ink-3)', lineHeight: 1.4 }}>
                  Based at{' '}
                  <a href={mapsSearchUrl(stay.hotel_query || [stay.hotel, stay.place].join(' '))} target="_blank" rel="noopener noreferrer"
                    style={{ color: 'var(--ink-2)', textDecoration: 'none', borderBottom: '1px solid var(--border-mid)' }}>{tieLabel(stay.hotel)}</a>
                </div>
              )}
            </div>
            {/* Today on a Japan day, "Near me" sits under the weather in the
                same pill shape: the left column is always taller than the
                two, so the header keeps its height. */}
            {(weatherPill || nearMe) && (
              <span style={{ marginTop: 2, display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                {weatherPill}
                {nearMe && (
                  <a href={nearMe} className="tap hit-44" style={{
                    flexShrink: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11,
                    color: 'var(--ink-2)',
                    background: 'var(--surface)',
                    border: '0.5px solid var(--border)',
                    borderRadius: 999,
                    padding: '3px 9px',
                    whiteSpace: 'nowrap',
                  }}>
                    Near me{'\u00a0'}›
                  </a>
                )}
              </span>
            )}
          </div>
        </div>
      </div>
      <div style={{ padding: '0 12px' }}>
        {nowStop && nowMin != null && (legCard || now?.minutesToNext != null) ? (
          <NowCard stop={nowStop} minutes={legCard ? legCard.minutes : now!.minutesToNext!} nowMin={nowMin} deadline={dl} leg={legCard}
            dirHref={stopDirections(nowStop, apple)} ticket={isJourney(nowStop)} />
        ) : isRed(dl) && <DeadlineCard state={dl!} />}
        <DayDeadlines day={day} stops={list} nowMin={nowMin} tomorrow={tomorrow} onSeeTomorrow={onSeeTomorrow} />
        {swaps.length > 0 && <div style={{ marginBottom: 6 }}>{maybeRun(swaps)}</div>}
        {afterStop?.(null)}
        {list.map((stop, k) => {
          const m = maybe?.(stop, accent);
          if (m) {
            const prev = list[k - 1];
            const head = headFor(stop);
            const startsRun = !prev || !maybe?.(prev, accent) || headFor(prev) !== head;
            return <Fragment key={stop.id}>{startsRun && <MaybeRunHead accent={accent} label={head} />}{m}</Fragment>;
          }
          // Today: timed stops behind the one under way fold to a line (tap to
          // open); untimed ones there just go quiet. A rule marks now.
          const past = !!now && k < now.current;
          const row = <StopRow stop={stop} accent={accent} tz={day.tz} dress={stopDress} dawn={stop.id === dawnId} stamp={stampFor?.(stop)} footer={footerFor?.(stop)} checkIn={stop.id === checkInId ? checkIn : null} leg={ln?.stop.id === stop.id ? ln : null} />;
          return (
            <Fragment key={stop.id}>
              {/* Inside a journey's legs, now is on its ticket, not after it. */}
              {now && nowMin != null && (ln ? ln.stop.id === stop.id : k === now.next) && <NowRule nowMin={nowMin} accent={accent} />}
              {past && clockMin(stop.time_label) != null
                ? <FoldedStop stop={stop}>{row}</FoldedStop>
                : <div style={past ? { opacity: 0.5 } : undefined}>{row}</div>}
              {insteadOf.has(stop.id) && maybeRun(insteadOf.get(stop.id)!)}
              {afterStop?.(stop)}
            </Fragment>
          );
        })}
        {afterStops}
      </div>
    </section>
  );
}


// ── WEATHER TAB ──────────────────────────────────────────────────────────────
function WeatherTab({
  days,
  weatherMap,
  trip,
  isSeasonal,
  theme,
  toneFor,
}: {
  days: Day[];
  weatherMap: Record<string, DayWeather>;
  trip: Trip;
  isSeasonal: boolean;
  theme: { bg: string; fg: string };
  toneFor: (dayIndex: number) => string | null;
}) {
  if (!trip.date_start) return null;

  // Derive a color for each city based on unique lat/lng groups
  // First city = theme color, subsequent cities = tag-style accent
  const cityColors: Record<string, string> = {};
  const cityOrder: string[] = [];
  const CITY_ACCENTS = ['#1D9E75', '#378ADD', '#D85A30', '#D4537E', '#BA7517'];

  for (const day of days) {
    const lat = day.lat ?? trip.lat;
    const lng = day.lng ?? trip.lng;
    if (lat == null || lng == null) continue;
    const key = `${lat},${lng}`;
    if (!cityColors[key]) {
      cityColors[key] = cityOrder.length === 0
        ? themeInk(theme, true)
        : CITY_ACCENTS[(cityOrder.length - 1) % CITY_ACCENTS.length];
      cityOrder.push(key);
    }
  }

  // Use location_label field on the day; fall back to trip.location for trip-level coords
  const cityLabel: Record<string, string> = {};
  for (const day of days) {
    const lat = day.lat ?? trip.lat;
    const lng = day.lng ?? trip.lng;
    if (lat == null || lng == null) continue;
    const key = `${lat},${lng}`;
    if (!cityLabel[key]) {
      if (day.location_label) {
        cityLabel[key] = day.location_label;
      } else if (day.lat == null && trip.location) {
        // Day uses trip-level coords — use trip location
        cityLabel[key] = trip.location.split(',')[0].trim();
      }
    }
  }

  return (
    <div className="weather-list" style={{ padding: '12px 12px 40px' }}>
      {isSeasonal && (
        <div className="weather-span" style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 11.5,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: 'var(--ink-4)',
          textAlign: 'center',
          padding: '0 0 4px',
          textWrap: 'balance',
        }}>
          Usual weather: these dates over the last 5 years
        </div>
      )}
      {days.map((day, i) => {
        if (!trip.date_start) return null;
        const date = dateForDay(trip.date_start, i);
        const w = weatherMap[date];
        if (!w) return (
          <div key={day.id} style={{
            background: 'var(--surface)',
            border: '0.5px solid var(--border)',
            borderRadius: 14,
            padding: '14px 16px',
            opacity: 0.4,
          }}>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 16, color: 'var(--ink)' }}>
              {parseDayLabel(day.label).headline}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-4)', marginTop: 4 }}>
              No weather data
            </div>
          </div>
        );

        const lat = day.lat ?? trip.lat;
        const lng = day.lng ?? trip.lng;
        const cityKey = lat != null && lng != null ? `${lat},${lng}` : '';
        // Same colour as the itinerary: tonight's stay, else the city's
        const accentColor = toneFor(i) ?? cityColors[cityKey] ?? themeInk(theme, true);
        const city = cityLabel[cityKey] ?? '';
        const { icon, label } = wmoDisplay(w.wmoCode);
        const { headline } = parseDayLabel(day.label);

        return (
          <div
            key={day.id}
            style={{
              position: 'relative',
              background: 'var(--surface)',
              border: '0.5px solid var(--border)',
              borderRadius: 14,
              padding: '14px 16px 14px 20px',
              overflow: 'hidden',
            }}
          >
            <div style={{
              position: 'absolute',
              left: 0, top: 10, bottom: 10,
              width: 3,
              background: accentColor,
              borderRadius: 4,
            }} />

            {/* When the day and the temperatures can't share a line (200% zoom),
                the temperatures drop under the day instead of off the card. */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '6px 12px', marginBottom: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: 17, color: 'var(--ink)', lineHeight: 1.2 }}>
                  {headline}
                </div>
                <div style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: accentColor,
                  marginTop: 3,
                }}>
                  {city} · Day {i + 1}
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontSize: 28, fontWeight: 300, color: 'var(--ink)', lineHeight: 1 }}>
                  {w.tempMax}°
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-4)', marginTop: 2 }}>
                  {w.tempMin}° low
                </div>
                {w.usual && w.usual.highHi > w.usual.highLo && (
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-4)', marginTop: 2 }}>
                    highs {w.usual.highLo}–{w.usual.highHi}°
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <span style={{ fontSize: 20, lineHeight: 1 }}>{icon}</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-2)' }}>{label}</span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {w.humidity != null && (
                <span style={{
                  background: 'var(--bg-subtle)',
                  borderRadius: 999,
                  padding: '3px 10px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  color: 'var(--ink-3)',
                  letterSpacing: '0.08em',
                }}>
                  Humidity {w.humidity}%
                </span>
              )}
              {w.windMax != null && (
                <span style={{
                  background: 'var(--bg-subtle)',
                  borderRadius: 999,
                  padding: '3px 10px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  color: 'var(--ink-3)',
                  letterSpacing: '0.08em',
                }}>
                  Wind {w.windMax} mph
                </span>
              )}
              {w.uvIndex != null && (
                <span style={{
                  background: 'var(--bg-subtle)',
                  borderRadius: 999,
                  padding: '3px 10px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  color: 'var(--ink-3)',
                  letterSpacing: '0.08em',
                }}>
                  UV {w.uvIndex}
                </span>
              )}
              {w.precipProb != null && w.precipProb > 0 && (
                <span style={{
                  background: 'var(--bg-subtle)',
                  borderRadius: 999,
                  padding: '3px 10px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  color: 'var(--ink-3)',
                  letterSpacing: '0.08em',
                }}>
                  Rain {w.precipProb}%
                </span>
              )}
              {w.precipSum != null && w.precipSum > 0 && (
                <span style={{
                  background: 'var(--bg-subtle)',
                  borderRadius: 999,
                  padding: '3px 10px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  color: 'var(--ink-3)',
                  letterSpacing: '0.08em',
                }}>
                  {w.precipSum} mm rain
                </span>
              )}
              {w.usual && (
                <span style={{
                  background: 'var(--bg-subtle)',
                  borderRadius: 999,
                  padding: '3px 10px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  color: 'var(--ink-3)',
                }}>
                  {w.usual.rainyYears === 0
                    ? `dry all ${w.usual.years} years`
                    : `rained ${w.usual.rainyYears} of ${w.usual.years} years`}
                </span>
              )}
            </div>
          </div>
        );
      })}
      <div className="weather-span" style={{
        fontFamily: 'var(--font-mono)',
        fontSize: 11,
        letterSpacing: '0.12em',
        textTransform: 'uppercase',
        color: 'var(--ink-4)',
        textAlign: 'center',
        paddingTop: 8,
      }}>
        Open-Meteo
      </div>
    </div>
  );
}

// ── PILL TAB BAR ─────────────────────────────────────────────────────────────
type Tab = 'itinerary' | 'logistics' | 'weather' | 'places' | 'around';

// ── DAY RAIL ─────────────────────────────────────────────────────────────────
// One row of day chips. Lives in the dark hero and drops out of a pinned day header;
// the variant only changes the colours.
function DayRail({ days, dateStart, active, todayIdx, onPick, variant, theme, toneFor, dress = null, label }: {
  /** A finished trip's planner version names the days ("day 3"), never their dates. */
  label?: (i: number) => string;
  /** Japan / China trips: the weekday character after the date (never Italy). */
  dress?: CjkDress | null;
  /** The town colour under each pill, from where you sleep that night. */
  toneFor?: (i: number) => string | null;
  days: Day[];
  dateStart: string;
  active: number;
  todayIdx: number;
  onPick: (i: number) => void;
  variant: 'dark' | 'glass';
  theme: { bg: string; fg: string };
}) {
  const railRef = useRef<HTMLDivElement>(null);

  // Keep the active chip in view without scrolling the page
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const chip = rail.children[active] as HTMLElement | undefined;
    if (!chip) return;
    // Measured against the rail itself. offsetLeft is relative to the nearest
    // positioned ancestor (the hero card), not the rail, so on a wide screen
    // it overshot by the card's own offset and cut the first days off.
    const offset = chip.getBoundingClientRect().left - rail.getBoundingClientRect().left + rail.scrollLeft;
    const left = offset - (rail.clientWidth - chip.offsetWidth) / 2;
    rail.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }, [active]);

  const dark = variant === 'dark';
  // In a light hero the active chip is a cream pill, as the tabs are (HeroTabs).
  const lightHero = dark && heroIsLight(theme.bg);
  return (
    <div ref={railRef} className="day-rail" role="tablist" aria-label="Days">
      {days.map((day, i) => {
        const on = i === active;
        const today = i === todayIdx;
        const fg = dark ? theme.fg : 'var(--ink)';
        const tone = toneFor?.(i) ?? null;
        const style: React.CSSProperties = {
          position: 'relative',
          overflow: 'hidden',
          minHeight: 34,
          padding: '0 11px',
          borderRadius: 999,
          fontFamily: 'var(--font-mono)',
          fontSize: 11.5,
          letterSpacing: '0.06em',
          whiteSpace: 'nowrap',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          border: `1px solid ${on ? (lightHero ? 'transparent' : fg) : today ? 'var(--brass)' : dark ? `${theme.fg}33` : 'var(--border-mid)'}`,
          background: on ? (lightHero ? LIGHT_TAB_CREAM : fg) : dark ? `${theme.fg}14` : 'rgba(255,255,255,0.35)',
          // A light hero keeps the full fg: at 80% it can fall under 4.5:1 on a light band.
          color: on ? (lightHero ? theme.fg : dark ? theme.bg : 'var(--bg)') : today ? 'var(--brass)' : lightHero ? theme.fg : dark ? `${theme.fg}cc` : 'var(--ink-3)',
          ...(on && lightHero ? { boxShadow: `0 1px 3px ${theme.fg}40`, fontWeight: 500 } : null),
        };
        // A planner's finished-trip rail hides dates, so its name does too.
        const date = label ? '' : `, ${railDateName(dateStart, i)}`;
        return (
          // The button is the 44px tap target; the pill drawn inside it stays
          // 34px (.day-rail in globals.css takes the extra 10px back).
          <button
            key={day.id}
            role="tab"
            aria-selected={on}
            aria-label={`Day ${i + 1}${date}${today ? ', today' : ''}`}
            onClick={() => onPick(i)}
          >
            <span className="day-pill" style={style}>
            {today && <span style={{ width: 5, height: 5, borderRadius: '50%', background: on ? 'var(--brass)' : 'var(--brass)' }} />}
            {label ? label(i) : chipLabel(dateStart, i)}
            {dress && (
              <span aria-hidden lang={dress} style={{ fontFamily: cjkFont(dress), fontSize: 12, lineHeight: 1, letterSpacing: 0, marginLeft: -2, opacity: on ? 0.75 : 0.6 }}>
                {weekdayChar(dress, dateForDay(dateStart, i))}
              </span>
            )}
            {day.icon && <span aria-hidden style={{ fontSize: 11, lineHeight: 1 }}>{day.icon}</span>}
            {tone && (
              <span aria-hidden style={{ position: 'absolute', left: 10, right: 10, bottom: 0, height: 3, borderRadius: '3px 3px 0 0', background: tone }} />
            )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ── HERO TABS ────────────────────────────────────────────────────────────────
// Three pills inside the dark hero card. Logistics and Weather are reference
// pages, so they live at the top of the page rather than floating over it.
const PLAN_TABS: { key: Tab; label: string }[] = [
  { key: 'itinerary', label: 'Itinerary' },
  { key: 'logistics', label: 'Logistics' },
  { key: 'weather',   label: 'Weather' },
];

function HeroTabs({ active, onChange, theme, tabs = PLAN_TABS }: {
  active: Tab;
  onChange: (t: Tab) => void;
  theme: { bg: string; fg: string };
  /** A finished trip swaps Logistics and Weather for its own tabs. */
  tabs?: { key: Tab; label: string }[];
}) {
  // A light band gets a cream pill instead of a dark one (heavy on marigold or
  // linen), and full-strength fg on the others so they stay over 4.5:1.
  const light = heroIsLight(theme.bg);
  return (
    <div role="tablist" className="hero-tabs" style={{ display: 'flex', gap: 4, padding: 3, borderRadius: 999, background: light ? `${theme.fg}1a` : `${theme.fg}14` }}>
      {tabs.map(tab => {
        const isActive = tab.key === active;
        return (
          <button
            key={tab.key}
            role="tab"
            aria-selected={isActive}
            className="pressable hero-tab"
            onClick={() => onChange(tab.key)}
            style={{
              flex: 1,
              minHeight: 40,
              fontFamily: 'var(--font-mono)',
              fontSize: 11.5,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: light ? theme.fg : isActive ? theme.bg : `${theme.fg}b8`,
              background: isActive ? (light ? LIGHT_TAB_CREAM : theme.fg) : 'transparent',
              boxShadow: isActive && light ? `0 1px 3px ${theme.fg}40` : 'none',
              fontWeight: isActive && light ? 500 : undefined,
              borderRadius: 999,
              transition: 'background 0.15s ease, color 0.15s ease',
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

// ── MAIN ─────────────────────────────────────────────────────────────────────
interface TripViewProps {
  trip: Trip;
  logistics: Logistics[];
  days: Day[];
  stays?: Stay[];
  /** Set on /trips/<slug>/<part>: the page shows only that part's dates. */
  part?: { key: string; label: string; wholeHref: string; opensTrip?: boolean; endsTrip?: boolean };
  /** Stops with a booking linked: the flag only, read on the server (getReservedFlags). */
  reserved?: Record<number, ReservedFlag>;
  /** A finished trip (lib/finished.ts): the family or planner version. The
   *  data arrives already shaped; this only swaps the tabs and drops dates
   *  and planning tools. Absent on every upcoming or current trip. */
  finished?: Finished | null;
}

const FAMILY_TABS: { key: Tab; label: string }[] = [
  { key: 'itinerary', label: 'Days' },
  { key: 'places',    label: 'Places' },
];
const PLANNER_TABS: { key: Tab; label: string }[] = [
  { key: 'itinerary', label: 'Itinerary' },
  { key: 'places',    label: 'Places' },
  { key: 'around',    label: 'Travel' },
];

const TAB_HASHES: Record<string, Tab> = { logistics: 'logistics', weather: 'weather', itinerary: 'itinerary' };

export function TripView({ trip, logistics: allLogistics, days, stays = [], part, reserved = {}, finished = null }: TripViewProps) {
  const fin = finished;
  const plan = fin?.mode === 'plan';
  // A finished trip has no logistics tab, and search never reaches them either.
  const logistics = fin ? [] : allLogistics;
  const router = useRouter();
  // China trips link Apple Maps; see lib/maps.ts.
  const appleMaps = usesAppleMaps(trip.tz);
  // Japan / China touches; null for every other trip. Day-level things use the
  // day's zone where it has one (a flight day from LA wears nothing).
  // Italy ('it') wears the door lines, stay stamps, glossary and Italo's
  // livery; the weekday characters take cjkDress, null for it.
  const tripDress = dressFor(trip.tz);
  const railDress = cjkDress(tripDress);
  const dayDress = (i: number): Dress => dressFor(days[i]?.tz || trip.tz);
  // Above koma on purpose: a frame marked underground has to keep trying once
  // there is signal, whether or not the mode is still open. See komaQueue.
  useQueueDrain();
  const [activeTab, setActiveTabState] = useState<Tab>('itinerary');
  const [searchOn, setSearchOn] = useState(false);
  const closeSearch = useCallback(() => setSearchOn(false), []);

  // ── koma ──────────────────────────────────────────────────────────────────
  // Private since 2026-11-11: the shots are not in this page. useKomaData
  // fetches them for a phone holding the admin cookie and caches them there,
  // so koma still opens offline. Entry is Shoot in the owner switcher, or a
  // /trips/<slug>#koma link on that phone. Anyone else asking for #koma just
  // gets the itinerary: the mode is wanted, but only on for the owner.
  const koma = useKomaData(trip.id);
  const carry = koma.carry;
  const [shots, setShots]     = useState<Shot[]>([]);
  const [komaWanted, setKomaOn] = useState(false);
  const komaOn = komaWanted && koma.owner;
  // Verdict circles show only in Verdicts mode, so Plan is what Dez sees.
  const [verdictsOn, setVerdictsOn] = useState(false);
  const [sunMode, setSunMode] = useState(false);

  useEffect(() => { setShots(koma.shots); }, [koma.shots]);

  // ── koma survives a reload ───────────────────────────────────────────────
  // The mode was component state only, so an iOS PWA resume — which happens
  // freely, and will over ten days — dropped you back into the itinerary. It
  // lives in the hash now. Reading it already worked — /trips/<slug>#koma is
  // how the admin list links through — but nothing ever *wrote* it, so the
  // deep link was the only way in and toggling in the app left no trace.
  useEffect(() => {
    if (window.location.hash === '#koma') setKomaOn(true);
    if (window.location.hash === '#verdicts') setVerdictsOn(true);
  }, []);

  // The mode lives in the hash (#koma / #verdicts) so a PWA resume keeps it.
  const setMode = useCallback((m: OwnerMode) => {
    setKomaOn(m === 'shoot');
    setVerdictsOn(m === 'verdicts');
    try {
      history.replaceState(null, '', m === 'shoot' ? '#koma' : m === 'verdicts' ? '#verdicts' : window.location.pathname);
    } catch { /* history is unavailable in some embedded views */ }
  }, []);
  const toggleKoma = useCallback(() => setMode(komaOn ? 'plan' : 'shoot'), [komaOn, setMode]);
  const mode: OwnerMode = komaOn ? 'shoot' : verdictsOn ? 'verdicts' : 'plan';

  useEffect(() => {
    try {
      if (localStorage.getItem('koma:sun') === '1') setSunMode(true);
    } catch { /* private mode */ }
  }, []);

  const toggleSun = useCallback(() => {
    setSunMode(v => {
      const next = !v;
      try { localStorage.setItem('koma:sun', next ? '1' : '0'); } catch { /* private mode */ }
      return next;
    });
  }, []);

  const applyShot = useCallback((next: Shot) => {
    setShots(cur => cur.map(s => (s.id === next.id ? next : s)));
  }, []);
  const [weatherMap, setWeatherMap]     = useState<Record<string, DayWeather>>({});
  // Starts true whenever the weather effect will run (same condition), so the
  // shimmer is in the server HTML and the itinerary below it never moves when
  // it appears (2026-11-15; it used to pop in after hydration, ~50px).
  const [weatherLoading, setLoading]    = useState(() => !!trip.date_start && (
    (trip.lat != null && trip.lng != null) || days.some(d => d.lat != null && d.lng != null)));
  const [isSeasonal, setIsSeasonal]     = useState(false);
  const theme = THEMES[trip.header_theme] ?? THEMES.forest;

  // ── verdicts ───────────────────────────────────────────────────────────────
  // Private, not hidden: nothing here is in the prerendered page. useVerdicts
  // asks the API, and only a phone holding the admin cookie gets `owner`.
  const verdicts = useVerdicts(trip.id);
  const prep = useStopPrep(trip.id);
  // The owner's corners link to the booking on the board; an empty map otherwise.
  const bookingLinks = verdicts.owner ? prep.bookingByStop : NO_LINKS;
  // Desk cards (DeskCard.tsx): the owner's, in any mode, not on a finished
  // trip's versions. Everyone else gets none, so no button renders.
  const deskCards = verdicts.owner && !fin ? prep.desk : NO_DESK;
  // A booking marked booked from a stub turns its corner to Reserved at once.
  const liveReserved = useMemo(() => prep.liveFlags(reserved), [prep.liveFlags, reserved]);
  // Alerts only make sense until the last day is over
  const tripUpcoming = !!trip.date_start && (trip.date_end || trip.date_start) >= fmtLocalDate(new Date());
  // Over: the home page's past test (splitTrips), on the phone's date. It
  // only changes things the server HTML never carries (the logistics tab, the
  // owner's Book ahead rows and the loaded weather pill), apart from the
  // shimmer's display, which is suppressHydrationWarning like expectSeasonal.
  const tripOver = !!trip.date_start && !tripUpcoming;
  // Book ahead rows never ride in the public page; the owner fetches them,
  // and not at all once the trip is over: a record has no to-dos.
  const bookRows = useBookRows(trip.id, verdicts.owner && !tripOver);
  const ownerLogistics = useMemo(() => (bookRows.length ? [...logistics, ...bookRows] : logistics), [logistics, bookRows]);
  const [sheet, setSheet] = useState<SheetTarget | null>(null);

  // ── big shots ──────────────────────────────────────────────────────────────
  // The trip's few big shots (koma `in_itinerary`) as footnotes on their stops,
  // for the owner only: they come from useKomaData, which only a phone holding
  // the admin cookie gets. A shot shows on its main stop (stop_id) only; one
  // with no stop on its day gets a row of its own at its time. A tap opens the
  // shot's koma card over the itinerary (#koma-<id>); closing it lands back on
  // the same day. Light windows come from the sun (lib/shotLight.ts).
  const bigShotsOn = verdicts.owner && koma.owner && !plan;
  const pendingStatus = usePendingStatus();
  const bigShots = useMemo(() => {
    if (!bigShotsOn) return [] as Shot[];
    return shots.filter(s => s.in_itinerary).map(s => {
      const p = pendingStatus.get(s.id);
      return p && p !== s.status ? { ...s, status: p as Shot['status'] } : s;
    });
  }, [bigShotsOn, shots, pendingStatus]);
  const [focusShot, setFocusShot] = useState<{ id: number; fromLink: boolean } | null>(null);

  useEffect(() => {
    const read = () => {
      const m = window.location.hash.match(/^#koma-(\d+)$/);
      if (m) setFocusShot({ id: Number(m[1]), fromLink: true });
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const openShot = useCallback((id: number) => {
    setFocusShot({ id, fromLink: false });
    try { history.replaceState(null, '', `#koma-${id}`); } catch { /* see setMode */ }
  }, []);

  const closeShot = useCallback(() => {
    const was = focusShot;
    setFocusShot(null);
    try { history.replaceState(null, '', window.location.pathname); } catch { /* see setMode */ }
    // Opened from the itinerary, the page underneath never moved. Opened from a
    // link, put the shot's day on screen.
    if (was?.fromLink) {
      const shot = shots.find(s => s.id === was.id);
      const i = shot ? days.findIndex(d => d.id === shot.day_id) : -1;
      const el = (shot?.stop_id != null && document.getElementById(`stop-${shot.stop_id}`))
        || (i >= 0 && document.getElementById(`day-${i}`));
      // After the sheet has unmounted and given the body its scroll back.
      if (el) setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }), 60);
    }
  }, [focusShot, shots, days]);

  // "Day in koma" on the card: into Shoot, By day, at this shot's day.
  const openKomaDay = useCallback((id: number) => {
    const shot = shots.find(s => s.id === id);
    const i = shot ? days.findIndex(d => d.id === shot.day_id) : -1;
    try { localStorage.setItem('koma:view', 'day'); } catch { /* private mode */ }
    setFocusShot(null);
    setMode('shoot');
    if (i >= 0) setTimeout(() => document.getElementById(`day-${i}`)?.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior }), 150);
  }, [shots, days, setMode]);

  const noteFor = useCallback((s: Shot, dayIdx: number) => {
    const day = days[dayIdx];
    const dateISO = trip.date_start ? dateForDay(trip.date_start, dayIdx) : null;
    return { shot: s, light: shotWindow(s, dateISO, day?.tz ?? trip.tz), onOpen: () => openShot(s.id) };
  }, [days, trip.date_start, trip.tz, openShot]);
  const stamping = verdicts.owner && verdictsOn && !plan;

  // Remember the trip so Bookings and Admin can offer the way back to it.
  useEffect(() => {
    if (!verdicts.owner) return;
    try { localStorage.setItem(LAST_TRIP_KEY, JSON.stringify({ slug: trip.slug, title: trip.title })); } catch { /* private mode */ }
  }, [verdicts.owner, trip.slug, trip.title]);

  // ── maybes ─────────────────────────────────────────────────────────────────
  // Optional stops sit in an "if there's time" list under their day. The owner
  // can move one into the plan; the flip is saved on the stop (`added`) and
  // shown here at once, since the public page only revalidates every minute.
  const [addedOverride, setAddedOverride] = useState<Record<number, boolean>>({});
  const isAdded = (stop: Stop) => addedOverride[stop.id] ?? !!stop.added;
  const setAdded = useCallback(async (stop: Stop, added: boolean) => {
    setAddedOverride(cur => ({ ...cur, [stop.id]: added }));
    try {
      const res = await fetch(`/api/admin/stops?id=${stop.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ added }),
      });
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      setAddedOverride(cur => ({ ...cur, [stop.id]: !added }));
    }
  }, []);

  // ── stays ──────────────────────────────────────────────────────────────────
  const stayFor = (i: number): Stay | null =>
    trip.date_start && stays.length ? stayForDate(stays, dateForDay(trip.date_start, i)) : null;
  const firstDayOf = (stay: Stay): number => {
    if (!trip.date_start) return -1;
    for (let i = 0; i < days.length; i++) if (dateForDay(trip.date_start, i) === stay.check_in) return i;
    return -1;
  };

  // Tomorrow at a glance (lib/dayFold): the next day on this page, as this
  // viewer sees it. A part for one traveller has already dropped the other's
  // stops (lib/parts); the whole trip leaves out the stops of travellers who
  // have a part of their own, as wholeTripStays does with their beds.
  const viewer = part ? trip.parts?.find(p => p.key === part.key)?.who ?? null : null;
  const tomorrowFor = (i: number): Tomorrow | null => {
    const next = days[i + 1];
    if (!next) return null;
    const theirs = new Set((trip.parts ?? []).map(p => p.who).filter(Boolean));
    const mine = viewer ? (w: string) => w === viewer : (w: string) => !theirs.has(w);
    const stops = (next.stops ?? []).map(st => (st.is_optional && isAdded(st) ? { ...st, added: true } : st));
    const st = stayFor(i + 1);
    return tomorrowOf(next, i + 1, stops, mine, st ? stayTone(st, null) : themeInk(theme, true));
  };

  const dayContext = (i: number) => {
    const date = trip.date_start ? dateForDay(trip.date_start, i) : null;
    return { date, city: days[i]?.location_label ?? trip.location ?? null };
  };

  const openStop = (stop: Stop, i: number) => {
    const { date } = dayContext(i);
    const row = verdicts.byStop.get(stop.id);
    setSheet({
      mode: 'stop',
      context: [`day ${i + 1}`, stop.time_label].filter(Boolean).join(' · '),
      city: null,
      draft: {
        client_key: `stop:${stop.id}`,
        trip_id: trip.id,
        day_id: days[i].id,
        stop_id: stop.id,
        title: stop.title,
        maps_url: row?.maps_url ?? (appleMaps ? placeUrl(true, stop.title, dayContext(i).city) : mapsSearchUrl(stop.title, dayContext(i).city)),
        verdict: row?.verdict ?? null,
        note: row?.note ?? null,
        source: 'stop',
        visited_on: row?.visited_on ?? date,
      },
    });
  };

  const openNew = (i: number) => {
    const { date, city } = dayContext(i);
    setSheet({
      mode: 'new',
      context: `day ${i + 1} · not on the plan`,
      city,
      draft: {
        client_key: newPlaceKey(),
        trip_id: trip.id,
        day_id: days[i].id,
        stop_id: null,
        title: '',
        maps_url: null,
        verdict: null,
        note: null,
        source: 'app',
        visited_on: date,
      },
    });
  };

  // Day awareness. todayIdx is -1 outside the trip; computed on the client so
  // the server render (UTC) never disagrees with the phone.
  const [todayIdx, setTodayIdx]   = useState(-1);
  // Day in view, pinned / leaving headers, rail open: a store, not state (see DayScroll)
  const [dayScroll] = useState(createDayScroll);
  const pendingDay = useRef<number | null>(null);
  const todayTz = todayIdx >= 0 ? (days[todayIdx].tz || trip.tz || null) : null;
  const nowMin = useZonedMinutes(todayTz, todayIdx >= 0);
  // Logistics opens on tonight's stay; before the trip, the first night's.
  const tonight = useMemo(() => {
    if (!stays?.length || !trip.date_start) return null;
    const sorted = [...stays].sort((a, b) => (a.check_in < b.check_in ? -1 : 1));
    // The neighbours feed the platform sign's band on Japan and China trips.
    const around = (st: Stay) => { const i = sorted.indexOf(st); return { prev: sorted[i - 1] ?? null, next: sorted[i + 1] ?? null }; };
    const st = todayIdx >= 0 ? stayForDate(sorted, dateForDay(trip.date_start, todayIdx)) : null;
    if (st) return { stay: st, label: 'Tonight', ...around(st) };
    if (todayIdx < 0 && (nowOverride()?.date ?? fmtLocalDate(new Date())) < trip.date_start) return { stay: sorted[0], label: 'First night', ...around(sorted[0]) };
    return null;
  }, [stays, todayIdx, trip.date_start]);

  const hasCoords = (trip.lat != null && trip.lng != null && !!trip.date_start)
    || days.some(d => d.lat != null && d.lng != null);

  // ── today ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!trip.date_start) return;
    const compute = () => {
      // Each day in its own zone (lib/now.ts), not the phone's date: the flight
      // day is on LA time, the landing day on Tokyo time.
      const idx = todayIndex(days.map((_, i) => dateForDay(trip.date_start!, i)), days.map(d => d.tz || trip.tz || null));
      setTodayIdx(idx);
      return idx;
    };
    const idx = compute();
    // Open on the current day unless the URL points somewhere specific
    const hash = window.location.hash.replace('#', '');
    if (!TAB_HASHES[hash] && !hash.startsWith('day-') && !hash.startsWith('stop-') && !hash.startsWith('stay-') && idx > 0) {
      pendingDay.current = idx;
    } else if (TAB_HASHES[hash]) {
      if (!fin) setActiveTabState(TAB_HASHES[hash]);
    } else if (/^stay-\d+$/.test(hash)) {
      // Back from the Japan map (#stay-N): land on that stay's heading once
      // fonts and the sticky bar have laid out.
      requestAnimationFrame(() => requestAnimationFrame(() =>
        document.getElementById(hash)?.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior })));
    }
    // Recompute when the phone wakes up on a new day
    const onVisible = () => { if (document.visibilityState === 'visible') compute(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [trip.date_start, days.length]);

  // ── scroll to a day ──────────────────────────────────────────────────────
  const scrollToDay = useCallback((i: number, behavior: ScrollBehavior = 'smooth') => {
    const el = document.getElementById(`day-${i}`);
    if (!el) return;
    // scroll-margin-top on the section keeps the full header clear of the status bar
    el.scrollIntoView({ block: 'start', behavior });
    dayScroll.set({ active: i, railOpen: false });
  }, [dayScroll]);

  // A day jump requested before the itinerary was on screen
  useEffect(() => {
    if (activeTab !== 'itinerary' || pendingDay.current == null) return;
    const i = pendingDay.current;
    pendingDay.current = null;
    // Two frames so fonts and the sticky bar have laid out
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToDay(i, 'instant' as ScrollBehavior)));
  }, [activeTab, scrollToDay]);

  // ── track the day in view and whether its header has pinned ─────────────
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      if (activeTab !== 'itinerary') return;
      const blocks = document.querySelectorAll<HTMLElement>('[data-day-idx]');
      let current = 0;
      let currentEl: HTMLElement | null = null;
      blocks.forEach(b => {
        if (b.getBoundingClientRect().top <= 80) { current = Number(b.dataset.dayIdx); currentEl = b; }
      });
      // A header is pinned once it sits lower in its section than its own top margin
      let pinned = -1;
      if (currentEl) {
        const el = currentEl as HTMLElement;
        const header = el.querySelector<HTMLElement>('[data-day-header]');
        if (header) {
          const offset = header.getBoundingClientRect().top - el.getBoundingClientRect().top;
          if (offset > DAY_HEADER_MARGIN + 2) pinned = current;
        }
      }
      // The day before the current one, while its header is still on screen
      // being pushed up by the next section: keep it folded rather than letting
      // it spring back to two lines on its way out.
      let leaving = -1;
      blocks.forEach(b => {
        if (Number(b.dataset.dayIdx) !== current - 1) return;
        const header = b.querySelector<HTMLElement>('[data-day-header]');
        if (!header) return;
        // Judge by the section, not the header: the header moves when it folds,
        // the section does not.
        const sec = b.getBoundingClientRect();
        if (sec.bottom > 0 && header.getBoundingClientRect().top - sec.top > DAY_HEADER_MARGIN + 2) leaving = current - 1;
      });
      // One update for the frame; a change of pinned day folds the rail away
      dayScroll.set(s => ({ active: current, pinned, leaving, railOpen: s.pinned === pinned && s.railOpen }));
    };
    // rAF is paused in background tabs, so run synchronously there; otherwise
    // coalesce to one pass per frame
    const onScroll = () => {
      if (document.visibilityState === 'hidden') {
        // a frame requested before the tab went hidden would otherwise block every later pass
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        update();
        return;
      }
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [activeTab, dayScroll]);

  // ── tabs ─────────────────────────────────────────────────────────────────
  const setActiveTab = useCallback((t: Tab) => {
    setActiveTabState(t);
    try {
      // Returning to the itinerary used to drop the hash unconditionally, so a
      // trip to the weather tab and back lost the mode on the next resume.
      const target = t !== 'itinerary' ? (fin ? window.location.pathname : `#${t}`)
        : komaOn ? '#koma'
        : verdictsOn ? '#verdicts'
        : window.location.pathname;
      history.replaceState(null, '', target);
    } catch { /* see above */ }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [komaOn, verdictsOn, fin]);

  const goToday = useCallback(() => {
    if (todayIdx < 0) return;
    if (activeTab !== 'itinerary') {
      pendingDay.current = todayIdx;
      setActiveTab('itinerary');
    } else {
      scrollToDay(todayIdx);
    }
  }, [todayIdx, activeTab, setActiveTab, scrollToDay]);

  const pickDay = useCallback((i: number) => {
    if (activeTab !== 'itinerary') {
      pendingDay.current = i;
      setActiveTab('itinerary');
    } else {
      scrollToDay(i);
    }
  }, [activeTab, setActiveTab, scrollToDay]);

  // ── search: jump to a result, then flash it ──────────────────────────────
  const pickResult = useCallback((t: SearchTarget) => {
    setSearchOn(false);
    if (t.kind === 'day') { pickDay(t.index); return; }
    const tab: Tab = t.kind === 'log' ? 'logistics' : 'itinerary';
    if (activeTab !== tab) setActiveTab(tab);
    if (tab === 'itinerary' && komaOn) setMode('plan');
    const id = t.kind === 'log' ? `log-${t.id}` : `stop-${t.id}`;
    let tries = 0;
    const go = () => {
      const el = document.getElementById(id);
      if (!el) { if (++tries < 20) requestAnimationFrame(go); return; }
      el.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior });
      el.animate(
        [{ boxShadow: '0 0 0 2px var(--brass)' }, { boxShadow: '0 0 0 2px transparent' }],
        { duration: 1600, easing: 'ease-out' },
      );
    };
    requestAnimationFrame(() => requestAnimationFrame(go));
  }, [activeTab, setActiveTab, pickDay, komaOn, setMode]);

  // ── hash links on a page that's already open ─────────────────────────────
  // The hash was only read on mount, so a push alert's #stop-N tapped while the
  // PWA was already on this trip changed the URL and nothing else. Route every
  // hash form the same way here: tabs, the two owner modes, a day, a stop.
  const navRef = useRef({ pickDay, pickResult, activeTab, scrollToDay });
  navRef.current = { pickDay, pickResult, activeTab, scrollToDay };
  useEffect(() => {
    const onHash = () => {
      const hash = window.location.hash.slice(1);
      if (TAB_HASHES[hash]) {
        if (fin) return;
        setActiveTabState(TAB_HASHES[hash]);
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        return;
      }
      if (hash === 'koma' || hash === 'verdicts') {
        setKomaOn(hash === 'koma');
        setVerdictsOn(hash === 'verdicts');
        setActiveTabState('itinerary');
        return;
      }
      const day = hash.match(/^day-(\d+)$/);
      if (day) {
        // A link lands, it doesn't glide: smooth scrolling stalls in a
        // backgrounded page, which is exactly when a push alert is tapped.
        const nav = navRef.current;
        if (nav.activeTab === 'itinerary') nav.scrollToDay(Number(day[1]), 'instant' as ScrollBehavior);
        else nav.pickDay(Number(day[1]));
        return;
      }
      const stop = hash.match(/^stop-(\d+)$/);
      if (stop) navRef.current.pickResult({ kind: 'stop', id: Number(stop[1]) });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
      if (!typing && (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k'))) { e.preventDefault(); setSearchOn(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ── stale-tab refresh: a tab left open overnight re-fetches on wake ───────
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt > 10 * 60 * 1000) router.refresh();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [router]);

  // ── weather ──────────────────────────────────────────────────────────────
  function getLocationGroups(): { key: string; lat: number; lng: number; dateStart: string; dateEnd: string }[] {
    if (!trip.date_start) return [];
    const groups: Record<string, { lat: number; lng: number; dates: string[] }> = {};
    for (let i = 0; i < days.length; i++) {
      const day = days[i];
      const lat = day.lat ?? trip.lat;
      const lng = day.lng ?? trip.lng;
      if (lat == null || lng == null) continue;
      const date = dateForDay(trip.date_start, i);
      const key = `${lat},${lng}`;
      if (!groups[key]) groups[key] = { lat, lng, dates: [] };
      groups[key].dates.push(date);
    }
    return Object.entries(groups).map(([key, g]) => ({
      key,
      lat: g.lat,
      lng: g.lng,
      dateStart: g.dates[0],
      dateEnd: g.dates[g.dates.length - 1],
    }));
  }

  useEffect(() => {
    if (!hasCoords || !trip.date_start) return;

    // Trips beyond the 16-day forecast window fall back to seasonal averages:
    // the same date range from a prior year, fetched via the /api/weather proxy
    // (historical-forecast-api — reachable from Vercel, unlike archive-api).
    const forecastLimit = new Date();
    forecastLimit.setDate(forecastLimit.getDate() + 16);
    const useSeasonal = new Date(trip.date_start + 'T00:00') > forecastLimit;

    let cancelled = false;
    setLoading(true);
    setIsSeasonal(false);

    (async () => {
      const locationGroups = getLocationGroups();
      if (locationGroups.length === 0) {
        if (!cancelled) setLoading(false);
        return;
      }

      // Locations side by side (they used to go one after another, a round
      // trip each). Group order is kept: where two groups' ranges share a
      // date, the later group wins, as before. The forecast and past-trip
      // calls go straight to Open-Meteo from the phone, four at a time: it
      // refuses too many concurrent requests from one address.
      const perGroup = useSeasonal
        ? await fetchSeasonalWeatherAll(locationGroups)
        : await mapLimit(locationGroups, 4, g => fetchWeather(g.lat, g.lng, g.dateStart, g.dateEnd));
      const allResults: DayWeather[] = perGroup.flat();

      if (cancelled) return;
      if (useSeasonal && allResults.length > 0) setIsSeasonal(true);
      const map: Record<string, DayWeather> = {};
      for (const w of allResults) map[w.date] = w;
      setWeatherMap(map);
    })().catch(() => {}).finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.lat, trip.lng, trip.date_start, trip.date_end, hasCoords, days.length]);

  const tripWeather = Object.values(weatherMap).sort((a, b) => a.date.localeCompare(b.date));

  function weatherForDay(index: number): DayWeather | null {
    if (!trip.date_start) return null;
    const date = dateForDay(trip.date_start, index);
    return weatherMap[date] ?? null;
  }

  const showRail = !!trip.date_start && days.length > 1;
  const dayChip = plan ? (i: number) => `day ${i + 1}` : undefined;
  const tripActive = todayIdx >= 0;
  // How tall the weather pill came out, for the next load's shimmer (lib/hold.ts)
  const pageKey = part ? `${trip.slug}/${part.key}` : trip.slug;
  // This page as the Japan map's back value (mapBack in lib/japan).
  const mapBackTo = `t:${pageKey}`;
  const wxRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!weatherLoading && wxRef.current) rememberHeight(pageKey, 'w', wxRef.current.getBoundingClientRect().height);
  }, [weatherLoading, pageKey]);
  // The same test the weather effect makes, for the shimmer's height
  const expectSeasonal = !!trip.date_start && (() => {
    const forecastLimit = new Date();
    forecastLimit.setDate(forecastLimit.getDate() + 16);
    return new Date(trip.date_start + 'T00:00') > forecastLimit;
  })();
  // Save the trip onto this phone from SAVE_DAYS out (lib/saveTrip.ts)
  const saveOn = tripUpcoming && (() => {
    const edge = new Date();
    edge.setDate(edge.getDate() + SAVE_DAYS);
    return trip.date_start! <= fmtLocalDate(edge);
  })();
  useSaveTrip(saveOn, [`/trips/${trip.slug}`, ...(part ? [`/trips/${trip.slug}/${part.key}`] : []), '/']);
  const savedCopy = useSavedCopy();
  // The driver card's language follows the time zone of the stay's first night.
  const tonightTz = tonight ? (days[firstDayOf(tonight.stay)]?.tz || trip.tz || null) : null;

  return (
    <DayScrollContext.Provider value={dayScroll}>
    <AppleMapsProvider value={appleMaps}>
    <ReservedProvider value={liveReserved}>
    <BookingLinkProvider value={bookingLinks}>
    <DeskCardsProvider value={deskCards}>
    <FinishedProvider value={fin}>
    <DeadlinesProvider on={!tripOver && !fin} owner={verdicts.owner}>
    <div style={{
      maxWidth: 'var(--max-w)',
      margin: '0 auto',
      padding: '0 0 calc(env(safe-area-inset-bottom, 0px) + 40px)',
    }}>

      {/* Site header */}
      {/* Wraps under 260px (200% zoom), when the owner controls can't sit beside "← koji". */}
      <header style={{ padding: 'calc(env(safe-area-inset-top, 0px) + 12px) var(--px) 8px', borderBottom: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', alignItems: 'center' }}>
        <a href={komaOn ? '/koma' : '/'} className="tap" style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          minHeight: 44,
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
          letterSpacing: '0.22em',
          textTransform: 'uppercase',
          color: komaOn ? '#B83C01' : 'var(--brass)',
        }}>
          {!komaOn && <KojiMark size={22} />}
          <span>← {komaOn ? 'rolls' : 'koji'}</span>
        </a>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 2, alignItems: 'center' }}>
          {komaOn && shots.length > 0 && (
            <button
              type="button" onClick={toggleSun}
              aria-label="Sun mode" aria-pressed={sunMode}
              style={{
                // 44px of target around a 30px face: the box is the tap
                // area, the border draws the smaller square inside it.
                width: 44, height: 44, padding: 0, borderRadius: 8, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                lineHeight: 1, background: 'transparent', border: 'none',
                color: sunMode ? '#FBE7D4' : 'var(--ink-3)', fontSize: 14,
              }}
            >
              <span style={{
                width: 30, height: 30, borderRadius: 8,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                border: `1px solid ${sunMode ? '#B83C01' : 'var(--border-mid)'}`,
                background: sunMode ? '#B83C01' : 'transparent',
              }}>☀</span>
            </button>
          )}
          {/* koma is owner only, so the owner pill is normally the way out.
              This is the fallback if the verdicts check hasn't answered yet. */}
          {komaOn && !verdicts.owner && <KomaMark on tap onToggle={toggleKoma} />}
          {verdicts.owner && !plan && (
            <span style={{ marginRight: 2 }}>
              <OwnerSwitch mode={mode} onMode={m => { if (activeTab !== 'itinerary') setActiveTab('itinerary'); setMode(m); }} tripId={trip.id} hasShots={shots.length > 0} slug={trip.slug} parts={trip.parts ?? []} />
            </span>
          )}
          <button
            type="button"
            onClick={() => setSearchOn(true)}
            className="tap"
            aria-label="Search this trip"
            style={{
              color: 'var(--ink-4)', background: 'transparent', border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 44, minHeight: 44, padding: 0,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>
            </svg>
          </button>
        </span>
      </header>

      {/* Trip hero: rounded dark card with the title, dates, weather and day rail */}
      <div style={{ margin: '12px 12px 0', background: theme.bg, color: theme.fg, borderRadius: 18, padding: '20px 18px 16px' }}>
        <h1 style={{
          fontFamily: 'var(--font-serif)',
          fontWeight: 300,
          fontSize: 26,
          letterSpacing: '-0.01em',
          lineHeight: 1.15,
          color: theme.fg,
          marginBottom: 4,
          // A finished trip's planner title is a place name, set whole on a phone.
          ...(fin ? { textWrap: 'balance' as const } : null),
        }}>
          {trip.title}
        </h1>
        <div style={{
          fontFamily: 'var(--font-serif)',
          fontWeight: 300,
          fontStyle: 'italic',
          fontSize: 15,
          // 75% falls under 4.5:1 on a light band; a light band keeps 90%.
          opacity: heroIsLight(theme.bg) ? 0.9 : 0.75,
          marginBottom: trip.date_start || hasCoords ? 14 : 4,
        }}>
          {trip.subtitle}
          {/* The dot goes with the dates, so a line never ends on "·". */}
          {trip.subtitle && trip.date_start && !plan && ' '}
          {trip.date_start && !plan && (
            <span style={{ whiteSpace: 'nowrap' }}>
              {trip.subtitle && <span style={{ opacity: 0.65 }}>·{'\u00a0'}</span>}
              <span style={{ fontStyle: 'normal', fontFamily: 'var(--font-sans)', fontSize: 12, letterSpacing: '0.02em' }}>
                {formatTripDateRange(trip.date_start, trip.date_end)}
              </span>
            </span>
          )}
        </div>

        {hasCoords && (
          <div ref={wxRef}>
            <WeatherHeroCard
              loading={weatherLoading}
              weather={tripWeather}
              isSeasonal={isSeasonal}
              // A past trip's pill carries "As it was" on a second line too.
              expectSeasonal={expectSeasonal || tripOver}
              past={tripOver}
              fg={theme.fg}
              light={heroIsLight(theme.bg)}
            />
          </div>
        )}

        {stays.length > 0 && trip.date_start && (
          <div style={{ marginTop: 12 }}>
            <StaysStrip stays={stays} theme={theme} onPick={st => { const i = firstDayOf(st); if (i >= 0) pickDay(i); }} />
          </div>
        )}

        {fin?.mode === 'family' && fin.albumUrl && (
          <a href={fin.albumUrl} target="_blank" rel="noopener noreferrer" className="pressable" style={{
            marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: 999,
            background: heroIsLight(theme.bg) ? LIGHT_TAB_CREAM : theme.fg, color: heroIsLight(theme.bg) ? theme.fg : theme.bg,
            fontFamily: 'var(--font-serif)', fontSize: 17, textDecoration: 'none',
          }}>
            The photo album <span aria-hidden>↗</span>
          </a>
        )}

        <div style={{ marginTop: 14 }}>
          <HeroTabs active={activeTab} onChange={setActiveTab} theme={theme} tabs={fin ? (plan ? PLANNER_TABS : FAMILY_TABS) : undefined} />
        </div>
        {showRail && activeTab === 'itinerary' && (
          <div style={{ marginTop: 10 }}>
            <LiveDayRail days={days} dateStart={trip.date_start!} todayIdx={todayIdx} onPick={pickDay} variant="dark" theme={theme} dress={railDress} label={dayChip}
              toneFor={i => { const st = stayFor(i); return st ? stayTone(st, theme) : null; }} />
          </div>
        )}
      </div>

      {part && (
        <div style={{ margin: '10px 16px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
          <span style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 300, fontSize: 15, color: 'var(--ink-2)' }}>
            {part.label}, part of a longer trip
          </span>
          <a href={part.wholeHref} style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--brass)', whiteSpace: 'nowrap', textDecoration: 'none', borderBottom: '1px solid currentColor' }}>
            Whole trip ›
          </a>
        </div>
      )}

      {plan && verdicts.owner && !fin?.planOpen && (
        <p style={{ margin: '12px 16px 0', fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 300, fontSize: 15, color: 'var(--ink-2)' }}>
          Only you can see this page until it has a name.
        </p>
      )}

      {/* ITINERARY TAB */}
      {activeTab === 'itinerary' && komaOn && (
        <KomaView
          trip={trip}
          days={days}
          shots={shots}
          carry={carry}
          dateForDay={(i) => (trip.date_start ? dateForDay(trip.date_start, i) : null)}
          todayIdx={todayIdx}
          sunMode={sunMode}
          // Only the dates the forecast actually covers. A trip beyond the
          // ~16-day window contributes nothing here, and koma draws nothing —
          // a missing forecast must never render as "clear".
          cloudByDate={Object.fromEntries(
            Object.entries(weatherMap).map(([d, w]) => [d, w.wmoCode]),
          )}
          onShotChange={applyShot}
        />
      )}

      {focusShot && bigShotsOn && !komaOn && (
        <KomaShotCard
          trip={trip}
          days={days}
          shots={shots}
          shotId={focusShot.id}
          dateForDay={i => (trip.date_start ? dateForDay(trip.date_start, i) : null)}
          sunMode={sunMode}
          onClose={closeShot}
          onShotChange={applyShot}
          onOpenKoma={() => openKomaDay(focusShot.id)}
        />
      )}

      {activeTab === 'itinerary' && !komaOn && (
        <>
          {tripUpcoming && <TripAlerts slug={part ? `${trip.slug}/${part.key}` : trip.slug} title={trip.title} theme={theme} hideWhenOn />}
          <main>
            {verdicts.owner && mode === 'plan' && !fin && !tripOver && (
              <PrepList notes={prep.byStop} todo={prep.todo} days={days} dateStart={trip.date_start} dateEnd={trip.date_end} />
            )}
            {tripDress && <GlossTip />}
            {tripDress && (!part || part.opensTrip) && (
              <div style={{ margin: '22px 16px -4px' }}><DoorLine dress={tripDress} which="out" /></div>
            )}
            {days.map((day, i) => {
              const stay = stayFor(i);
              const opens = !!stay && !!trip.date_start && dateForDay(trip.date_start, i) === stay.check_in;
              const firstNight = stay ? 1 + stays.reduce((n, o) => (o.check_in < stay.check_in ? n + o.nights : n), 0) : 1;
              const all = day.stops ?? [];
              const timeline = all.map(st => (st.is_optional && isAdded(st) ? { ...st, added: true } : st));
              return (
              <Fragment key={day.id}>
              {opens && stay && <StayHeading stay={stay} dress={dayDress(i)} firstNight={firstNight} mapBack={mapBackTo} />}
              <DayBlock
                day={day}
                stay={stay}
                checkIn={opens && stay ? { stay, firstNight, tz: day.tz || trip.tz || null } : null}
                stopDress={dayDress(i) ?? tripDress}
                dawn={!!days[i - 1]?.stops?.some(st => (!st.is_optional || isAdded(st)) && arrivesNextMorning(st))}
                stops={timeline}
                footerFor={verdicts.owner && !fin ? (st => {
                  const shot = bigShots.find(s => s.stop_id === st.id && s.day_id === day.id);
                  const remove = st.is_optional ? <RemoveFromPlan onRemove={() => setAdded(st, false)} /> : null;
                  // Planning notes show in Plan mode only, never to Dez
                  const notes = mode === 'plan' ? prep.notesAt.get(st.id) : undefined;
                  // Last, so the stub is the card's foot.
                  const strip = notes ? <PrepStubs notes={notes} host={st.id} onDone={prep.toggle} onBooked={prep.markBooked} /> : null;
                  if (!shot) return <>{remove}{strip}</>;
                  return <>{remove}<ShotNote {...noteFor(shot, i)} />{strip}</>;
                }) : undefined}
                afterStop={bigShotsOn ? (st => {
                  // Shots with no stop on this day, after the last planned stop
                  // that starts at or before them (null: before the first).
                  const planned = timeline.filter(t => !(t.is_optional && !t.added));
                  const loose = bigShots.filter(s => s.day_id === day.id
                    && !(s.stop_id != null && all.some(t => t.id === s.stop_id)));
                  const here = loose.filter(s => {
                    const h = parseClock(s.at_time);
                    let anchor: Stop | null = null;
                    for (const t of planned) {
                      const th = parseTimeLabel(t.time_label);
                      if (th != null && h != null && th <= h) anchor = t;
                    }
                    if (h == null) anchor = planned[planned.length - 1] ?? null;
                    return (anchor?.id ?? null) === (st?.id ?? null);
                  });
                  if (!here.length) return null;
                  return here.map(s => (
                    <TimedShot key={s.id} time={s.at_time ? fmtHour(parseClock(s.at_time)) : ''} {...noteFor(s, i)} />
                  ));
                }) : undefined}
                maybe={(st, accent) => {
                  if (!(st.is_optional && !st.added)) return null;
                  const notes = verdicts.owner && mode === 'plan' && !fin ? prep.notesAt.get(st.id) : undefined;
                  return <>
                    <MaybeCard stop={st} owner={verdicts.owner && !fin} accent={accent} onAdd={s => setAdded(s, true)} />
                    {notes && <PrepStubs notes={notes} host={st.id} onDone={prep.toggle} onBooked={prep.markBooked} />}
                  </>;
                }}
                weather={hasCoords ? weatherForDay(i) : null}
                dayIndex={i}
                dayTotal={days.length}
                themeColor={theme}
                isToday={i === todayIdx}
                // The saved-places map is Japan only: a day on Tokyo time
                // (dressFor, as the stay heading's map link), and only today.
                nearMe={i === todayIdx && dayDress(i) === 'ja' ? nearMeHref(mapBackTo) : null}
                nowMin={i === todayIdx ? nowMin : null}
                tomorrow={i === todayIdx ? tomorrowFor(i) : null}
                onSeeTomorrow={i === todayIdx ? () => pickDay(i + 1) : undefined}
                showToday={tripActive && i !== todayIdx}
                onToday={goToday}
                stampFor={stamping ? (stop => (
                  <VerdictStamp row={verdicts.byStop.get(stop.id)} label={stop.title} onOpen={() => openStop(stop, i)} />
                )) : undefined}
                afterStops={stamping ? (
                  <>
                    {(verdicts.extras.get(day.id) ?? []).map(row => (
                      <ExtraPlaceRow
                        key={row.client_key}
                        row={row}
                        onOpen={() => setSheet({
                          mode: 'extra',
                          context: `day ${i + 1} · ${row.source === 'share' ? 'shared from maps' : row.source === 'photo' ? 'from photos' : 'not on the plan'}`,
                          city: dayContext(i).city,
                          draft: {
                            client_key: row.client_key, trip_id: row.trip_id, day_id: row.day_id, stop_id: null,
                            title: row.title, maps_url: row.maps_url, verdict: row.verdict, note: row.note,
                            source: row.source, visited_on: row.visited_on,
                          },
                        })}
                      />
                    ))}
                    <AddPlaceButton onAdd={() => openNew(i)} />
                  </>
                ) : undefined}
                rail={showRail ? (
                  <LiveDayRail days={days} dateStart={trip.date_start!} todayIdx={todayIdx} onPick={pickDay} variant="glass" theme={theme} dress={railDress} label={dayChip}
                    toneFor={j => { const st = stayFor(j); return st ? stayTone(st, null) : null; }} />
                ) : null}
              />
              </Fragment>
              );
            })}
          </main>
        </>
      )}

      {/* LOGISTICS TAB */}
      {/* A finished trip's own tabs */}
      {fin && activeTab === 'places' && <FinishedPlaces days={days} stays={stays} dateStart={trip.date_start} theme={theme} />}
      {plan && activeTab === 'around' && (
        <main>
          {[...stays].sort((a, b) => (a.check_in < b.check_in ? -1 : 1)).map(st => {
            const first = 1 + stays.reduce((n, o) => (o.check_in < st.check_in ? n + o.nights : n), 0);
            const legs = days.flatMap((d, i) => (stayFor(i)?.id === st.id ? (d.stops ?? []) : [])
              .filter(s => !(s.is_optional && !s.added) && (/^travel$/i.test(s.tag) || !!s.hop_mode))
              .map(s => ({ s, i })));
            const ink = stayTone(st, null);
            return (
              <Fragment key={st.id}>
                <StayHeading stay={st} firstNight={first} dress={dayDress(Math.max(0, firstDayOf(st)))} photo={false} />
                <div style={{ padding: '0 12px' }}>
                  {legs.map(({ s, i }) => (
                    <StopRow key={s.id} stop={s} accent={ink} tz={days[i].tz} dress={dayDress(i) ?? tripDress} />
                  ))}
                </div>
              </Fragment>
            );
          })}
        </main>
      )}

      {activeTab === 'logistics' && !fin && (
        <>
          {tripUpcoming && <TripAlerts slug={part ? `${trip.slug}/${part.key}` : trip.slug} title={trip.title} theme={theme} />}
          {/* Book Ahead is Nathan's to-do list (it mirrors the bookings board):
              Dez's copy of the tab leaves it out. */}
          <LogisticsSection logistics={ownerLogistics} theme={theme} tonight={tonight && { ...tonight, tz: tonightTz }} past={tripOver} emergency={emergencyRows(days.map(d => d.tz), trip.tz)} />
        </>
      )}

      {/* WEATHER TAB */}
      {activeTab === 'weather' && !fin && (() => {
        const hasData = Object.keys(weatherMap).length > 0;
        if (!hasData) {
          return (
            <div style={{
              padding: '60px 24px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
            }}>
              <span style={{ fontSize: 32 }}>{weatherLoading ? '🌤️' : '🗓️'}</span>
              <div style={{
                fontFamily: 'var(--font-serif)',
                fontSize: 18,
                color: 'var(--ink)',
                fontWeight: 400,
              }}>
                {weatherLoading ? 'Loading weather…' : 'Weather unavailable'}
              </div>
              {!weatherLoading && (
                <div style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: 'var(--ink-4)',
                  maxWidth: 240,
                  lineHeight: 1.6,
                }}>
                  Live forecasts within 16 days of departure · seasonal averages otherwise
                </div>
              )}
            </div>
          );
        }
        return (
          <WeatherTab
            days={days}
            weatherMap={weatherMap}
            trip={trip}
            isSeasonal={isSeasonal}
            theme={theme}
            toneFor={j => { const st = stayFor(j); return st ? stayTone(st, null) : null; }}
          />
        );
      })()}

      {searchOn && <TripSearch days={days} logistics={ownerLogistics} onPick={pickResult} onClose={closeSearch} />}

      {/* Footer: the end date and the way home; the last stop is just above.
          After the trip, the owner gets a way into Verdicts. */}
      {(() => {
        const lastDate = trip.date_start && days.length ? dateForDay(trip.date_start, days.length - 1) : null;
        const when = lastDate ? new Date(lastDate + 'T00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : null;
        const over = tripOver;
        return (
          <footer style={{
            padding: '28px var(--px) 36px',
            textAlign: 'center',
            borderTop: '1px solid var(--border)',
            display: 'grid',
            gap: 6,
            justifyItems: 'center',
          }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--ink-4)' }}>
              {plan ? 'The end' : when ? `The end · ${when}` : trip.title}
            </div>
            {tripDress && (!part || part.endsTrip) && <DoorLine dress={tripDress} which="home" />}
            {(saveOn || !savedCopy.online) && savedCopy.savedAt && (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.06em', color: 'var(--ink-4)' }}>
                {savedCopy.online ? 'Saved on this phone' : 'Offline · saved'} · {fmtSaved(savedCopy.savedAt)}
              </div>
            )}
            {fin && (fin.mode === 'plan' || fin.planOpen || verdicts.owner) && (
              // A part's two versions link to each other's same part.
              <a href={`/trips/${trip.slug}${plan ? '' : '/plan'}${part ? `/${part.key}` : ''}`} style={{
                marginTop: 6, fontFamily: 'var(--font-serif)', fontSize: 16, color: 'var(--ink-2)',
                textDecoration: 'none', borderBottom: '1px solid var(--border-mid)',
              }}>
                {plan ? 'What we did' : 'The full itinerary'}
              </a>
            )}
            {over && verdicts.owner && !plan && (
              <button type="button" onClick={() => { setMode('verdicts'); window.scrollTo({ top: 0 }); }} style={{
                marginTop: 6, fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase',
                color: 'var(--brass)', background: 'none', border: '1px solid var(--brass)', borderRadius: 999, padding: '7px 14px', cursor: 'pointer',
              }}>
                Stamp the verdicts
              </button>
            )}
          </footer>
        );
      })()}

      {verdicts.owner && sheet && (
        <VerdictSheet
          key={sheet.draft.client_key}
          target={sheet}
          onSave={verdicts.save}
          onRemove={verdicts.remove}
          onClose={() => setSheet(null)}
        />
      )}

    </div>
    </DeadlinesProvider>
    </FinishedProvider>
    </DeskCardsProvider>
    </BookingLinkProvider>
    </ReservedProvider>
    </AppleMapsProvider>
    </DayScrollContext.Provider>
  );
}
