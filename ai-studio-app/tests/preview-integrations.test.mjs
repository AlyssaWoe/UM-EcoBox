import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/container-check.js';
import { calendarIcs, googleCalendarUrl } from '../src/lib/calendar.ts';
import { whatsappUrl } from '../src/lib/format.ts';
import { directionsUrl } from '../src/lib/geo.ts';

const loan = { recordId: 'REC-123', containerId: 'KK3-01', borrowTime: Date.parse('2026-12-03T02:03:04Z') / 1000, dueTime: Date.parse('2026-12-06T02:03:04Z') / 1000 };
test('Google Calendar uses the saved exact due second and Malaysia timezone', () => {
  const url = new URL(googleCalendarUrl(loan));
  assert.equal(url.hostname, 'calendar.google.com');
  assert.equal(url.searchParams.get('dates'), '20261206T020304Z/20261206T021804Z');
  assert.equal(url.searchParams.get('ctz'), 'Asia/Kuala_Lumpur');
  assert.equal(url.searchParams.get('text'), 'Return EcoBox KK3-01');
});
test('ICS is RFC 5545 text with matching dates, CRLF, escaping and octet folding', () => {
  const value = calendarIcs({ ...loan, containerId: 'KK3-01, lunch; \\ ' + '容器'.repeat(40) });
  assert.equal(value.replace(/\r\n/g, '').includes('\n'), false);
  assert(value.endsWith('END:VCALENDAR\r\n'));
  assert(value.includes('DTSTART:20261206T020304Z\r\n'));
  assert(value.includes('DTEND:20261206T021804Z\r\n'));
  assert(value.includes('DTSTAMP:20261203T020304Z\r\n'));
  assert(value.includes('SUMMARY:Return EcoBox KK3-01\\, lunch\\; \\\\ '));
  for (const line of value.split('\r\n')) assert(Buffer.byteLength(line) <= 75);
});
test('WhatsApp preserves the intended phone and the exact prefilled message', () => {
  const text = "Hi EcoBox PIC, I'm Mei Ling (student@siswa.um.edu.my). I'd like to return it.";
  const url = new URL(whatsappUrl('+6011-63108100', text));
  assert.equal(url.hostname, 'wa.me'); assert.equal(url.pathname, '/601163108100');
  assert.equal(url.searchParams.get('text'), text);
});
test('Google Maps navigation keeps the selected KK destination and optional origin', () => {
  const url = new URL(directionsUrl(3.1240943, 101.6504647, { lat: 3.11519, lng: 101.65286 }));
  assert.equal(url.hostname, 'www.google.com'); assert.equal(url.searchParams.get('api'), '1');
  assert.equal(url.searchParams.get('destination'), '3.1240943,101.6504647');
  assert.equal(url.searchParams.get('origin'), '3.11519,101.65286');
  assert.equal(url.searchParams.get('travelmode'), 'walking');
});

let sequence = 0;
const image = 'data:image/jpeg;base64,' + Buffer.from([255,216,255,...Array(40).fill(1)]).toString('base64');
async function call(overrides = {}) {
  let status, body; const headers = {};
  const req = { method: 'POST', headers: { host: 'preview.example', origin: 'https://preview.example', authorization: 'Bearer demo-U001', 'x-real-ip': `test-${sequence++}` }, body: { image }, ...overrides };
  const res = { setHeader: (k,v) => { headers[k] = v; }, status: code => { status=code;return res; }, json: value => { body=value;return res; } };
  await handler(req,res); return { status, body, headers };
}
test('Image endpoint rejects unsupported methods and unauthenticated/cross-origin requests', async () => {
  assert.equal((await call({ method:'GET' })).status,405);
  assert.equal((await call({ headers:{host:'preview.example'} })).status,401);
  assert.equal((await call({ headers:{host:'preview.example',origin:'https://other.example'} })).status,403);
});
test('Invalid image data never reaches Gemini', async () => {
  const original=globalThis.fetch;let called=false;
  globalThis.fetch=async()=>{called=true;throw Error('unexpected');};
  try { assert.equal((await call({body:{image:'data:image/jpeg;base64,not-an-image'}})).status,400);assert.equal(called,false); }
  finally { globalThis.fetch=original; }
});
test('Missing provider configuration never accepts a return photo', async () => {
  const old=process.env.GEMINI_API_KEY;delete process.env.GEMINI_API_KEY;
  try { const r=await call();assert.equal(r.status,503);assert.equal(r.body.result,undefined); }
  finally { if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old; }
});
test('Image endpoint returns only a Yes/No decision and fails closed on provider errors', async () => {
  const oldKey=process.env.GEMINI_API_KEY,oldFetch=globalThis.fetch;
  process.env.GEMINI_API_KEY='test-only-provider-credential';
  try {
    for(const decision of [true,false]) {
      globalThis.fetch=async(url,init)=>{
        assert.equal(new URL(url).hostname,'generativelanguage.googleapis.com');
        assert.equal(init.headers['x-goog-api-key'],process.env.GEMINI_API_KEY);
        const input=JSON.parse(init.body);assert.equal(input.contents[0].parts[1].inlineData.mimeType,'image/jpeg');
        return new Response(JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify({containsContainer:decision})}]}}]}),{status:200});
      };
      const r=await call();assert.deepEqual(r.body,{ok:true,result:decision?'Yes':'No'});assert.equal(r.headers['Cache-Control'],'no-store');
    }
    for(const response of [new Response('unavailable',{status:503}),new Response(JSON.stringify({candidates:[{content:{parts:[{text:'{"containsContainer":"yes"}'}]}}]}))]) {
      globalThis.fetch=async()=>response;
      const r=await call();assert.equal(r.status,502);assert.equal(r.body.result,undefined);
      assert(!JSON.stringify(r.body).includes(process.env.GEMINI_API_KEY));
    }
  } finally { globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey; }
});
