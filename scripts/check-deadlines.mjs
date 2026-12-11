// node scripts/check-deadlines.mjs [outFile]
//
// Checks lib/deadlines.ts against Japan 2027's Thu Feb 18 (mockup 3a-3c), read
// live through the public anon key in .env.local (read only). Compiles the two
// lib files with the repo's own tsc into a temp folder, then prints the Now
// card state at six moments, the day's alarms and its pushes, and fails if the
// mockup's numbers don't come out. Not a test runner: koji has none.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), 'koji-deadlines-'));
execFileSync(join(root, 'node_modules/.bin/tsc'), [
  '--outDir', out, '--module', 'commonjs', '--target', 'es2022', '--skipLibCheck',
  join(root, 'src/lib/deadlines.ts'), join(root, 'src/lib/tripAlerts.ts'),
], { stdio: 'inherit' });
const require = createRequire(import.meta.url);
const dl = require(join(out, 'deadlines.js'));
const ta = require(join(out, 'tripAlerts.js'));

const env = Object.fromEntries(readFileSync(join(root, '.env.local'), 'utf8').split('\n')
  .map(l => l.match(/^([A-Z_]+)=(.*)$/)).filter(Boolean).map(m => [m[1], m[2].replace(/^["']|["']$/g, '')]));
const get = async path => {
  const r = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY } });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json();
};
const [trip] = await get('koji_trips?slug=eq.japan-2027&select=*');
const days = await get(`koji_days?trip_id=eq.${trip.id}&select=*,stops:koji_stops(*,fixed:koji_fixed(*))&order=sort_order&stops.order=sort_order`);
for (const d of days) for (const s of d.stops) s.fixed?.sort((a, b) => a.sort_order - b.sort_order);
const i = days.findIndex(d => d.sort_order === 80);
const day = days[i];

const lines = [];
const log = s => { lines.push(s); console.log(s); };
let bad = 0;
const expect = (what, got, want) => { if (got !== want) { bad++; log(`  ✗ ${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); } };
const at = t => ta.parseClock(t);

log(`# ${day.label}`);
log(`out_by ${day.out_by} → shown ${dl.shortClock(dl.outTimes(day).shown)}, alarm ${dl.shortClock(dl.outTimes(day).alarm)}`);
log('');
log('## Now card');
const cases = {
  '3:10pm': s => { expect('3:10 kind', s?.kind, 'next-fixed'); expect('3:10 in', s?.minutes, 80); expect('3:10 label', s?.p.f.label, 'Ferry home'); },
  '4:18pm': s => { expect('4:18 kind', s?.kind, 'leave-soon'); expect('4:18 min', s?.minutes, 12); expect('4:18 chain', s?.chain.join(' | '), '4:30 leave | 5:10 e-bikes back | 5:35 ferry home'); },
  '4:36pm': s => { expect('4:36 kind', s?.kind, 'leave-go'); expect('4:36 behind', s?.behind, 6); },
  '6:50am': s => { expect('6:50 kind', s?.kind, 'out-before'); },
  '7:04am': s => { expect('7:04 kind', s?.kind, 'out-late'); expect('7:04 left', s?.left, 11); },
  '7:20am': s => { expect('7:20 kind', s?.kind, 'out-go'); expect('7:20 behind', s?.behind, 5); },
};
for (const [t, check] of Object.entries(cases)) {
  const s = dl.deadlineNow(day, day.stops, at(t));
  const { p, ...rest } = s ?? {};
  log(`${t.padStart(6)}  ${JSON.stringify({ ...rest, ...(p ? { fixed: `${p.f.at} ${p.f.label}` } : {}) })}`);
  check(s);
}
log('');
log(`## /api/alarms for ${day.label.split(' - ')[0]} (HH:mm<TAB>label)`);
const alarms = dl.alarmText(dl.alarmLines(day, day.stops));
log(alarms);
expect('alarms', alarms.split('\n').map(l => l.split('\t')[0]).join(' '), '06:00 06:45 07:00 16:15');
log('');
log('## Pushes planned for that day (Asia/Tokyo)');
const date = '2027-02-18';
const fmt = ms => new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(ms);
const startMs = ta.zonedMs('2027-02-17', 18 * 60, 'Asia/Tokyo'), endMs = ta.zonedMs(date, 24 * 60, 'Asia/Tokyo');
for (const a of ta.planTripAlerts(trip, days).filter(a => a.at >= startMs && a.at < endMs)) {
  log(`${fmt(a.at).padEnd(16)} [${a.key}] ${a.title}\n${' '.repeat(17)}${a.body}`);
}
log('');
log(bad ? `${bad} check(s) failed` : 'all checks passed');
if (process.argv[2]) writeFileSync(process.argv[2], lines.join('\n') + '\n');
process.exit(bad ? 1 : 0);
