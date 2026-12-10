import assert from 'node:assert/strict';
import { createServer } from 'vite';

// Execute the actual frontend client modules against the disposable Java test server.
const base = process.argv[2];
assert(base, 'Pass the isolated Java test URL as the first argument.');
const storage = new Map();
globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) };
globalThis.window = Object.assign(new EventTarget(), { location: { hostname: 'assignment.example' } });
const nativeFetch = globalThis.fetch;
let offline = false;
const paths = [];
globalThis.fetch = async (url, options) => {
  if (offline) throw new TypeError('Test-only backend outage');
  paths.push(String(url));
  return nativeFetch(new URL(url, base), options);
};

let server = await createServer({ mode: 'java', server: { middlewareMode: true }, appType: 'custom' });
try {
  const client = await server.ssrLoadModule('/src/lib/api.ts');
  assert.equal(client.canUseDemoFallback(), false);
  assert.throws(() => client.enterDemoMode(), /requires the Java backend/);
  console.log('PASS: Assignment build refuses Demo mode even on a non-local hostname');
  assert.equal((await client.api.config()).aiConfigured, true);
  const registered = await client.api.register({ name: 'Frontend Client', email: 'frontend@siswa.um.edu.my', kkCode: 'KK13', password: 'ecobox123' });
  client.setToken(registered.token);
  assert.equal((await client.api.me()).kkCode, 'KK13');
  const profile = await server.ssrLoadModule('/src/lib/profile.ts');
  const legacy = { ...profile.defaultProfile('Legacy profile'), productUpdates: true, compactView: true };
  storage.set(`ecobox.profile.${registered.user.userId}`, JSON.stringify(legacy));
  assert.equal((await profile.loadProfile(registered.user)).displayName, 'Legacy profile');
  assert.equal((await client.api.profile()).stored, true);
  console.log('PASS: Existing browser profile is migrated into Java through the frontend profile client');
  const updated = { ...legacy, displayName: 'Java Client Profile', compactView: false, emailUpdates: false };
  await profile.saveProfile(registered.user.userId, updated);
  storage.delete(`ecobox.profile.${registered.user.userId}`);
  assert.deepEqual(await profile.loadProfile(registered.user), updated);
  console.log('PASS: Frontend reload restores all profile fields from Java without its browser profile cache');
  assert.equal((await client.api.ask('Frontend client AI routing')).source, 'ai');
  assert(paths.includes('/api/assistant') && paths.includes('/api/me/profile'));
  assert(!paths.includes('/api/ai') && !paths.includes('/api/container-check'));
  console.log('PASS: Assessed frontend calls Java endpoints instead of JavaScript Gemini endpoints');
  offline = true;
  await assert.rejects(client.api.stats(), error => error.code === 'OFFLINE');
  assert.equal(client.isDemoMode(), false);
  console.log('PASS: Backend failure reports an error and never creates a Demo transaction');
} finally {
  await server.close();
}

storage.clear();
globalThis.fetch = async () => new Response('<html>Static-host 404</html>', { status: 404, headers: { 'Content-Type': 'text/html' } });
server = await createServer({ mode: 'production', server: { middlewareMode: true }, appType: 'custom' });
try {
  const client = await server.ssrLoadModule('/src/lib/api.ts');
  assert.equal(client.canUseDemoFallback(), true);
  assert.equal((await client.api.config()).demo, true);
  const registered = await client.api.register({ name: 'Demo Profile', email: 'demo-profile@siswa.um.edu.my', kkCode: 'KK9', password: 'ecobox123' });
  client.setToken(registered.token);
  const settings = { displayName: 'Demo preserved', photoDataUrl: '', emailUpdates: false, productUpdates: true, publicImpact: false, compactView: true };
  await client.api.saveProfile(settings);
  assert.deepEqual((await client.api.profile()).profile, settings);
  assert.equal(client.isDemoMode(), true);
  console.log('PASS: Ordinary static build retains Demo registration, KK selection and profile settings');
} finally {
  await server.close();
  globalThis.fetch = nativeFetch;
}
