import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { WalkingControls } from '../src/components/WalkingControls';
import { useGeo } from '../src/lib/geo';
import { demoRequest } from '../src/lib/demoApi';
import '../src/index.css';

let mode = 'granted', calls = 0;
let pending: PositionCallback | undefined;
let latest: ReturnType<typeof useGeo>;
let root: Root | undefined;
const fixture = document.querySelector<HTMLDivElement>('#fixture')!;
const results = document.querySelector<HTMLPreElement>('#results')!;
const run = document.querySelector<HTMLButtonElement>('#run')!;
const wait = () => new Promise(resolve => setTimeout(resolve, 20));
const assert = (ok: unknown, message: string) => { if (!ok) throw new Error(message); };
async function until(check: () => unknown) { const end = Date.now() + 5000; while (!check()) { if (Date.now() > end) throw new Error('Expected UI state did not arrive'); await wait(); } }
const position = { coords: { latitude: 3.1176356, longitude: 101.6572283, accuracy: 20 }, timestamp: Date.now() } as GeolocationPosition;
Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query: async () => ({ state: 'prompt' }) } });
Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition(success: PositionCallback, error: PositionErrorCallback) {
  calls++;
  if (mode === 'pending') pending = success;
  else if (mode === 'granted') success(position);
  else error({ code: mode === 'denied' ? 1 : mode === 'timeout' ? 3 : 2 } as GeolocationPositionError);
} } });
function Fixture() { latest = useGeo(); return <WalkingControls geo={latest} />; }
async function mount(next: string, preserve = false) {
  if (!preserve && latest) latest.setStartingPoint(null);
  root?.unmount(); mode = next; calls = 0; pending = undefined;
  root = createRoot(fixture); root.render(<StrictMode><Fixture /></StrictMode>);
  await until(() => fixture.querySelector('select'));
}
function choose(code: string) { const select = fixture.querySelector('select')!; select.value = code; select.dispatchEvent(new Event('change', { bubbles: true })); }
function locate() { fixture.querySelector<HTMLButtonElement>('button')!.click(); }

run.onclick = async () => {
  run.disabled = true; results.textContent = ''; let count = 0;
  async function test(name: string, action: () => Promise<void>) { await action(); count++; results.textContent += 'PASS: ' + name + '\n'; }
  try {
    await test('All 23 campus starting points work without device location', async () => {
      await mount('denied'); assert(fixture.querySelectorAll('option').length === 24, 'Missing starting points');
      assert(!Array.from(fixture.querySelectorAll('option')).some(option => /^KK\d+$/.test(option.value)), 'Residence choices remain in walking origins');
      choose('UM_CENTRAL'); await until(() => latest.point?.source === 'manual');
      assert(latest.point?.label === 'Universiti Malaya Central (UM Central)' && calls === 0, 'Manual start accessed GPS');
    });
    await test('Granted GPS produces a current-location starting point', async () => {
      await mount('granted'); locate(); await until(() => latest.state === 'granted');
      assert(latest.point?.source === 'gps' && calls === 1, 'GPS origin missing');
    });
    await test('Permission denial still allows a selected campus starting point', async () => {
      await mount('denied'); locate(); await until(() => latest.state === 'denied');
      assert(calls === 1, 'Denied request was repeated'); choose('ENGINEERING'); await until(() => latest.point?.source === 'manual');
    });
    for (const state of ['timeout', 'unavailable']) await test(state + ' retries approximate positioning without being called denied', async () => {
      await mount(state); locate(); await until(() => latest.state === state);
      assert(calls === 2, 'Approximate retry missing'); choose('SCIENCE'); await until(() => latest.point?.source === 'manual');
    });
    await test('A late GPS result cannot override the selected campus start', async () => {
      await mount('pending'); locate(); await until(() => pending); choose('LAW'); await until(() => latest.point?.source === 'manual');
      pending!(position); await wait(); assert(latest.point?.label === 'Faculty of Law', 'Late GPS overwrote the chosen start');
    });
    await test('Manual starting point survives page-component navigation', async () => {
      await mount('granted', true); assert(latest.point?.label === 'Faculty of Law' && calls === 0, 'Starting point lost');
    });
    await test('Closing the page invalidates pending GPS callbacks', async () => {
      await mount('pending'); locate(); await until(() => pending); root!.unmount(); root = undefined; pending!(position); await wait();
      assert(!fixture.querySelector('select'), 'Unmounted page returned');
    });

    const now = Math.floor(Date.now() / 1000);
    for (const key of ['ecobox.demo.v5', 'ecobox.demo.backup.v32']) localStorage.removeItem(key);
    const record = (recordId: string, code: string, hub: string, time: number, status = 'RETURNED', userId = 'U001') => ({ recordId, userId, containerId: code, borrowLocId: hub, borrowLocName: hub === 'LOC-NOVI' ? 'Novi Cafe' : hub.replace('LOC-', '') + ' EcoBox hub', returnLocId: time ? hub : '', returnLocName: '', borrowTime: now - 11 * 86400, dueTime: now - 8 * 86400, blockTime: now - 86400, returnTime: time, onTime: recordId === 'NEW1', status });
    localStorage.setItem('ecobox.demo.v4', JSON.stringify({ version: 4, nextStudent: 4, nextRecord: 200, students: [
      { userId: 'U001', name: 'Test Student', email: 'test@siswa.um.edu.my', password: 'ecobox123', kkCode: 'KK8', points: 999, plasticG: 999, cycles: 999, status: 'ACTIVE' },
      { userId: 'U003', name: 'Mei Ling', email: 'u2309999@siswa.um.edu.my', password: 'ecobox123', kkCode: 'KK13', points: 999, plasticG: 999, cycles: 999, status: 'BLOCKED' },
    ], inventory: [{ containerId: 'KK8-01', locId: 'LOC-KK8', status: 'AVAILABLE' }, { containerId: 'KK8-02', locId: 'LOC-KK8', status: 'AVAILABLE' }, { containerId: 'WS-11', locId: 'LOC-KK11', status: 'IN_USE' }], records: [record('OLD', 'WS-01', 'LOC-NOVI', now - 5000), record('NEW1', 'KK8-01', 'LOC-KK8', now - 3000), record('NEW2', 'KK8-02', 'LOC-KK8', now - 2000), record('BLOCKED', 'WS-11', 'LOC-NOVI', 0, 'BORROWING', 'U003')] }));
    const login = async (email: string) => { const result = await demoRequest('/api/auth/login', 'POST', { email, password: 'ecobox123' }) as any; localStorage.setItem('ecobox.token.v2', result.token); return result.user; };
    await test('Browser demo migration excludes legacy returns and rebuilds exact KK impact', async () => {
      const user = await login('test@siswa.um.edu.my');
      assert(user.returnCount === 2 && user.cycles === 2 && user.plasticG === 60 && user.points === 10, 'Inflated demo impact remains');
      const league = await demoRequest('/api/league', 'GET') as { league: { kkCode: string; returns: number; members: number; plasticG: number }[] };
      assert(league.league.find(row => row.kkCode === 'KK8')?.returns === 1, 'On-time league includes a late return');
      assert(league.league.length === 13 && new Set(league.league.map(row => row.kkCode)).size === 13, 'Ranking omits a KK');
      assert(league.league.find(row => row.kkCode === 'KK2')?.members === 0, 'KK with no students is missing');
      assert(league.league.slice(1).every(row => row.returns === 0 && row.plasticG === 0), 'Zero-activity rows show invented impact');
      assert(league.league.slice(1).map(row => row.kkCode).join(',') === Array.from({ length: 13 }, (_, i) => 'KK' + (i + 1)).filter(code => code !== 'KK8').join(','), 'Tied KKs are not in KK-number order');
      const map = await demoRequest('/api/college-activity', 'GET') as { colleges: { code: string; hub: boolean; rank: number; borrowed: number }[] };
      assert(map.colleges.filter(row => row.code === 'KK9' || row.code === 'KK13').every(row => row.rank === 0), 'Non-hub KK has a map crown');
      assert(map.colleges.filter(row => row.rank > 0).every(row => row.hub), 'Map crown assigned outside participating hubs');
      assert(map.colleges.find(row => row.code === 'KK13')?.borrowed === 1 && map.colleges.find(row => row.code === 'KK8')?.rank === 1, 'Map activity counts or eligible crown changed incorrectly');
      assert(localStorage.getItem('ecobox.demo.backup.v32')?.includes('WS-01'), 'Legacy demo backup missing');
    });
    await test('Browser demo blocked loan uses a matching KK container and hub', async () => {
      const user = await login('u2309999@siswa.um.edu.my');
      assert(user.openRecord.containerId.startsWith('KK11-') && user.openRecord.borrowLocId === 'LOC-KK11', 'Legacy blocked identifiers remain');
      assert(user.openRecord.dueTime === now - 8 * 86400, 'Deadline changed');
    });
    await test('Browser demo rejects retired borrowing codes', async () => {
      await login('test@siswa.um.edu.my'); let rejected = false;
      try { await demoRequest('/api/borrow', 'POST', { containerId: 'WS-01', locId: 'LOC-KK8' }); } catch { rejected = true; }
      assert(rejected, 'Retired code accepted');
    });
    await test('Browser committee return counts once and frees its KK inventory', async () => {
      await login('admin@um.edu.my'); await demoRequest('/api/admin/unblock', 'POST', { studentEmail: 'u2309999@siswa.um.edu.my' });
      const user = await login('u2309999@siswa.um.edu.my');
      assert(user.returnCount === 1 && user.cycles === 1 && user.points === 0 && user.plasticG === 30, 'Committee return not counted');
    });
    results.textContent += '\n' + count + ' KK checks passed. No real location or backend used.';
    await mount('denied');
  } catch (error) { results.textContent += 'FAIL: ' + (error instanceof Error ? error.message : String(error)); }
  finally { run.disabled = false; }
};
void mount('denied');
