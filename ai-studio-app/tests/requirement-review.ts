import { api, ApiError, getToken, isDemoMode, request, setToken } from '../src/lib/api';
import { streamChat } from '../src/lib/agent';
import { savedCompactView } from '../src/lib/profile';

const button = document.querySelector<HTMLButtonElement>('#run')!;
const results = document.querySelector<HTMLPreElement>('#results')!;
const assert = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
async function failure(action: () => Promise<unknown>, code: string) {
  try { await action(); } catch (error) { assert(error instanceof ApiError && error.code === code, `Expected ${code}: ${String(error)}`); return; }
  throw new Error('Expected a failure instead of a successful simulated transaction');
}

button.onclick = async () => {
  button.disabled = true; results.textContent = '';
  const originalFetch = window.fetch; let count = 0;
  async function test(name: string, action: () => Promise<void>) { await action(); count++; results.textContent += `PASS: ${name}\n`; }
  try {
    await test('A local Java outage cannot silently switch borrowing to demo data', async () => {
      window.fetch = async () => { throw new TypeError('Synthetic connection failure'); };
      await failure(() => api.borrow('KK1-01', 'LOC-KK1'), 'OFFLINE');
      assert(!isDemoMode(), 'An outage enabled demo mode');
    });
    await test('A local Java outage cannot simulate a successful return', async () => {
      await failure(() => api.returnBox('LOC-KK2', 'fixture-hash', 'fixture-photo'), 'OFFLINE');
      assert(!isDemoMode(), 'An outage enabled demo mode');
    });
    await test('Ask EcoBox reports the missing local backend without changing data mode', async () => {
      await failure(() => streamChat({ sessionId: '', message: 'Rules' }, () => {}, new AbortController().signal), 'OFFLINE');
      assert(!isDemoMode(), 'Chat enabled demo data during an outage');
    });
    await test('A malformed backend reply never confirms a borrowing transaction', async () => {
      window.fetch = async () => new Response('<html>unavailable</html>', { status: 502, headers: { 'Content-Type': 'text/html' } });
      await failure(() => api.borrow('KK1-01', 'LOC-KK1'), 'BAD_RESPONSE');
      assert(!isDemoMode(), 'An invalid reply enabled demo mode');
    });
    await test('An expired protected request clears the old session and informs the interface', async () => {
      let expired = 0; const notify = () => expired++;
      window.addEventListener('ecobox-session-expired', notify);
      setToken('audit-old-token');
      window.fetch = async () => json({ ok: false, code: 'INVALID_LOGIN', error: 'Expired session' }, 401);
      await failure(() => api.me(), 'INVALID_LOGIN');
      window.removeEventListener('ecobox-session-expired', notify);
      assert(getToken() === '' && expired === 1, 'Expired session stayed in the interface');
    });
    await test('A delayed failure from an older session does not clear a newer login', async () => {
      setToken('audit-old-token');
      window.fetch = async () => { setToken('audit-new-token'); return json({ ok: false, code: 'INVALID_LOGIN', error: 'Old request' }, 401); };
      await failure(() => request('/api/me'), 'INVALID_LOGIN');
      assert(getToken() === 'audit-new-token', 'A stale request removed the new login');
    });
    await test('An expired chat request also protects a newer login', async () => {
      setToken('audit-old-token');
      await failure(() => streamChat({ sessionId: '', message: 'Rules' }, () => {}, new AbortController().signal), 'INVALID_LOGIN');
      assert(getToken() === 'audit-new-token', 'A stale chat removed the new login');
    });
    await test('Compact dashboard preference is account-specific and ignores broken stored JSON', async () => {
      localStorage.setItem('ecobox.profile.audit-user', '{"compactView":true}');
      assert(savedCompactView('audit-user') && !savedCompactView('different-user'), 'Compact setting leaked between users');
      localStorage.setItem('ecobox.profile.audit-user', 'broken');
      assert(!savedCompactView('audit-user'), 'Malformed preferences crashed the dashboard');
      localStorage.removeItem('ecobox.profile.audit-user');
    });
    results.textContent += `\nCompleted ${count} browser regression checks.`;
  } catch (error) { results.textContent += `FAIL: ${String(error)}`; }
  finally { window.fetch = originalFetch; setToken(''); button.disabled = false; }
};
