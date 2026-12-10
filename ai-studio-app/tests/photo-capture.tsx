/** Browser regression fixture: run with Vite, open /tests/photo-capture.html.
 * This entry is excluded from the production build and never opens hardware.
 */
import { StrictMode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PhotoCapture, type CapturedPhoto } from '../src/components/PhotoCapture';
import { compressedJpegDataUrl, screenPhotoFile, sha256Hex } from '../src/lib/photo';
import '../src/index.css';

let mode = 'working';
let playCalls = 0;
let calls: MediaStreamConstraints[] = [];
let streams: MediaStream[] = [];
let pending: ((value: MediaStream) => void) | undefined;
let lastPhoto: CapturedPhoto | null = null;
let root: Root | undefined;
const fixture = document.querySelector<HTMLDivElement>('#fixture')!;
const results = document.querySelector<HTMLPreElement>('#results')!;
const run = document.querySelector<HTMLButtonElement>('#run')!;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const assert = (ok: unknown, message: string) => { if (!ok) throw new Error(message); };
async function until(check: () => unknown, message: string, timeout = 5000) {
  const deadline = Date.now() + timeout;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(message);
    await wait(25);
  }
}
function button(label: string) {
  return Array.from(fixture.querySelectorAll<HTMLButtonElement>('button')).find((item) => item.textContent?.trim() === label || item.getAttribute('aria-label') === label);
}
function click(label: string) {
  const found = button(label);
  assert(found && !found.disabled, 'Button not ready: ' + label);
  found!.click();
}
function syntheticStream() {
  const canvas = document.createElement('canvas');
  canvas.width = 640; canvas.height = 480;
  const context = canvas.getContext('2d')!;
  const paint = () => {
    context.fillStyle = '#e7edda'; context.fillRect(0, 0, 640, 480);
    context.fillStyle = '#335a37'; context.fillRect(130, 100, 380, 280);
    context.fillStyle = '#d5f06a'; context.fillRect(120, 90, 400, 45);
    context.fillStyle = '#ffffff'; context.font = '24px sans-serif'; context.fillText('Synthetic test box', 200, 260);
  };
  paint();
  const stream = canvas.captureStream(10);
  const interval = setInterval(() => {
    if (stream.getTracks().every((track) => track.readyState === 'ended')) clearInterval(interval);
    else paint();
  }, 100);
  streams.push(stream);
  return stream;
}
const media = {
  async getUserMedia(constraints: MediaStreamConstraints) {
    calls.push(constraints);
    if (mode === 'denied') throw new DOMException('Test denied', 'NotAllowedError');
    if (mode === 'system-denied') throw new DOMException('Permission denied by system', 'NotAllowedError');
    if (mode === 'missing') throw new DOMException('Test missing', 'NotFoundError');
    if (mode === 'busy') throw new DOMException('Test busy', 'NotReadableError');
    if (mode === 'constraints' && calls.length === 1) throw new DOMException('Test settings', 'OverconstrainedError');
    if (mode === 'pending') return new Promise<MediaStream>((resolve) => { pending = resolve; });
    if (mode === 'no-frame') { const stream = new MediaStream(); streams.push(stream); return stream; }
    return syntheticStream();
  },
};
Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: media });
const originalPlay = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function () {
  playCalls++;
  if (mode === 'play-fail') return Promise.reject(new DOMException('Test playback blocked', 'NotAllowedError'));
  if (mode === 'play-abort' && playCalls === 1) return Promise.reject(new DOMException('Test interrupted playback', 'AbortError'));
  if (mode === 'late-play-rejection') {
    return originalPlay.call(this).then(async () => { await wait(1200); throw new DOMException('Test late rejection', 'AbortError'); });
  }
  return originalPlay.call(this);
};
const originalToBlob = HTMLCanvasElement.prototype.toBlob;
HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
  if (mode === 'empty-photo') callback(null);
  else originalToBlob.call(this, callback, type, quality);
};

function CaptureFixture() {
  const [photo, setPhoto] = useState<CapturedPhoto | null>(null);
  return <PhotoCapture value={photo} onChange={(value) => { lastPhoto = value; setPhoto(value); }} />;
}
async function mount(next: string) {
  root?.unmount();
  streams.forEach((stream) => stream.getTracks().forEach((track) => track.stop()));
  mode = next; playCalls = 0; calls = []; streams = []; pending = undefined; lastPhoto = null;
  root = createRoot(fixture);
  root.render(<StrictMode><CaptureFixture /></StrictMode>);
  await until(() => button('Open camera'), 'Fixture did not mount');
}
async function openReady() {
  click('Open camera');
  await until(() => button('Take photo') && !button('Take photo')!.disabled, 'Camera did not receive a frame');
}
async function captured() {
  click('Take photo');
  await until(() => lastPhoto && button('Retake') && !button('Retake')!.disabled, 'Photo was not delivered');
  assert(/^[0-9a-f]{64}$/.test(lastPhoto!.hash), 'Invalid fingerprint');
  assert(lastPhoto!.dataUrl.startsWith('data:image/jpeg;base64,'), 'Missing JPEG proof');
  assert(fixture.querySelector('img')?.getAttribute('alt') === 'Your return photo', 'Missing preview');
}
async function pickedFile(name: string, blob: Blob) {
  const input = fixture.querySelector<HTMLInputElement>('input[type=file]')!;
  const transfer = new DataTransfer();
  transfer.items.add(new File([blob], name, { type: blob.type }));
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}
run.addEventListener('click', async () => {
  run.disabled = true; results.textContent = '';
  let count = 0;
  async function test(name: string, action: () => Promise<void>) {
    await action(); count++; results.textContent += 'PASS: ' + name + '\n';
  }
  try {
    await test('Preview fills its container and instructions are centred', async () => {
      await mount('working');
      const paragraph = Array.from(fixture.querySelectorAll('p')).find(item => item.textContent?.startsWith('Put the box'))!;
      const placeholder = paragraph.parentElement!;
      const frame = placeholder.parentElement!.getBoundingClientRect();
      const container = fixture.getBoundingClientRect();
      const text = paragraph.getBoundingClientRect();
      const icon = placeholder.querySelector('svg')!.getBoundingClientRect();
      const groupMiddle = (Math.min(text.top, icon.top) + Math.max(text.bottom, icon.bottom)) / 2;
      assert(Math.abs(frame.width - container.width) < 1, 'Preview shrank against the left edge');
      assert(Math.abs(text.left + text.width / 2 - (frame.left + frame.width / 2)) < 1, 'Instructions not horizontally centred');
      assert(Math.abs(groupMiddle - (frame.top + frame.height / 2)) < 1, 'Instructions not vertically centred');
    });
    await test('Live preview, capture, JPEG proof, SHA-256 and retake', async () => {
      await mount('working'); await openReady(); await captured();
      assert(streams.every((stream) => stream.getTracks().every((track) => track.readyState === 'ended')), 'Camera stayed on after capture');
      click('Retake'); await until(() => button('Open camera'), 'Retake failed');
      assert(lastPhoto === null, 'Retake retained proof');
      await openReady(); await captured();
    });
    await test('Capture disabled until a video frame is available', async () => {
      await mount('no-frame'); click('Open camera');
      await until(() => button('Starting camera…'), 'Missing waiting state');
      assert(button('Starting camera…')!.disabled, 'Capture enabled without a frame');
      click('Cancel camera'); await until(() => button('Open camera'), 'Cancel failed');
    });
    for (const [scenario, text] of [['denied', 'This browser refused the camera request'], ['system-denied', 'The system refused camera access for this app'], ['missing', 'No camera was found'], ['busy', 'The camera is busy']]) {
      await test('Actionable camera error: ' + scenario, async () => {
        await mount(scenario); click('Open camera');
        await until(() => fixture.textContent?.includes(text), 'Missing error: ' + text);
        assert(button('Choose photo') && !button('Choose photo')!.disabled, 'File chooser unavailable');
        assert(!fixture.querySelector('details') && !fixture.textContent?.includes('How to allow'), 'Permission guide remains');
      });
    }
    await test('Unsupported browser has a working fallback control', async () => {
      await mount('working'); Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
      click('Open camera'); await until(() => fixture.textContent?.includes('does not provide live camera access'), 'Missing unsupported error');
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: media });
    });
    await test('Camera settings retry uses video only', async () => {
      await mount('constraints'); await openReady();
      assert(calls.length === 2 && calls[1].video === true && calls[1].audio === false, 'No basic camera retry');
    });
    await test('Cancel stops a late permission result', async () => {
      await mount('pending'); click('Open camera'); await until(() => pending, 'No pending request');
      click('Cancel camera'); const stream = syntheticStream(); pending!(stream);
      await until(() => stream.getTracks().every((track) => track.readyState === 'ended'), 'Late camera was not stopped');
      assert(!fixture.querySelector('video'), 'Cancelled camera came back');
    });
    await test('Closing the component stops a pending camera', async () => {
      await mount('pending'); click('Open camera'); await until(() => pending, 'No pending request');
      root!.unmount(); root = undefined; const stream = syntheticStream(); pending!(stream);
      await until(() => stream.getTracks().every((track) => track.readyState === 'ended'), 'Unmount leaked camera');
    });
    await test('Closing the component stops an active camera', async () => {
      await mount('working'); await openReady(); root!.unmount(); root = undefined;
      assert(streams.every((stream) => stream.getTracks().every((track) => track.readyState === 'ended')), 'Active stream leaked');
    });
    await test('Granted camera stays open after playback failure and resumes', async () => {
      await mount('play-fail'); click('Open camera');
      await until(() => button('Resume camera'), 'Missing playback recovery');
      assert(fixture.querySelector('video'), 'Preview disappeared');
      assert(streams.every((stream) => stream.getTracks().every((track) => track.readyState === 'live')), 'Granted camera stopped on playback failure');
      mode = 'working'; click('Resume camera');
      await until(() => button('Take photo') && !button('Take photo')!.disabled, 'Preview did not resume');
      assert(calls.length === 1, 'Resuming unnecessarily requested camera again');
      await captured();
    });
    await test('Interrupted playback retries without closing the camera', async () => {
      await mount('play-abort'); await openReady();
      assert(playCalls === 2 && calls.length === 1, 'Interrupted play was not retried');
      await captured();
    });
    await test('Late playback rejection after one second keeps the live preview', async () => {
      await mount('late-play-rejection'); await openReady(); await wait(1600);
      assert(button('Take photo') && !button('Take photo')!.disabled && fixture.querySelector('video'), 'Live preview closed after one second');
      assert(streams.every((stream) => stream.getTracks().every((track) => track.readyState === 'live')), 'Live tracks were stopped');
      await captured();
    });
    await test('Choose photo only selects an image and contains no native camera capture hint', async () => {
      await mount('working');
      assert(button('Choose photo'), 'Wrong chooser label');
      assert(!fixture.querySelector('input[type=file]')!.hasAttribute('capture'), 'Choose photo still opens native camera');
      assert(!fixture.textContent?.includes('Take / choose photo'), 'Old label remains');
    });
    await test('Empty capture shows an error instead of failing silently', async () => {
      await mount('empty-photo'); await openReady(); click('Take photo');
      await until(() => fixture.textContent?.includes('photo could not be captured'), 'Missing encoding error');
      assert(lastPhoto === null, 'Empty capture accepted');
    });
    await test('Native photo picker processing and bitmap fallback', async () => {
      await mount('working');
      const canvas = document.createElement('canvas'); canvas.width = 1000; canvas.height = 800;
      const context = canvas.getContext('2d')!;
      const pixels = context.createImageData(1000, 800);
      for (let i = 0; i < pixels.data.length; i += 4) { pixels.data[i] = (i * 13) % 255; pixels.data[i + 1] = (i * 7) % 255; pixels.data[i + 2] = 60; pixels.data[i + 3] = 255; }
      context.putImageData(pixels, 0, 0);
      const blob = await new Promise<Blob>((resolve) => canvas.toBlob((value) => resolve(value!), 'image/jpeg', 0.9));
      const bitmap = window.createImageBitmap;
      window.createImageBitmap = (() => Promise.reject(new Error('Simulated unsupported bitmap'))) as typeof createImageBitmap;
      try {
        const jpeg = await compressedJpegDataUrl(blob);
        const resized = new Image(); resized.src = jpeg; await resized.decode();
        assert(resized.naturalWidth === 900 && resized.naturalHeight === 720, 'Incorrect compressed size');
        await pickedFile('IMG_CAMERA.jpg', blob); await until(() => lastPhoto && button('Retake') && !button('Retake')!.disabled, 'Picker photo was not accepted');
        assert(lastPhoto!.dataUrl.startsWith('data:image/jpeg;base64,'), 'Picker proof missing');
        click('Retake'); await until(() => button('Open camera'), 'Retake failed');
        await pickedFile('screenshot.jpg', blob);
        await until(() => fixture.textContent?.includes('Screenshots and downloaded images are not accepted'), 'Screenshot filter removed');
      } finally { window.createImageBitmap = bitmap; }
    });
    await test('Fingerprint correctness and existing file restrictions', async () => {
      assert(await sha256Hex(new Blob(['abc'])) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'Wrong SHA-256');
      assert(screenPhotoFile(new File(['text'], 'note.txt', { type: 'text/plain' })), 'Non-photo allowed');
      assert(screenPhotoFile(new File(['tiny'], 'IMG.jpg', { type: 'image/jpeg' })), 'Tiny file allowed');
    });
    results.textContent += '\n' + count + ' checks passed. No hardware or backend used.\n';
    await mount('working');
  } catch (reason) {
    results.textContent += 'FAIL: ' + (reason instanceof Error ? reason.message : String(reason)) + '\n';
  } finally { run.disabled = false; }
});
void mount('working');
