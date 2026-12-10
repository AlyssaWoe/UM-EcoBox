import type { College, Stall } from '../../lib/api';

/** Crown + hub colours shared by the SVG map and the street-map pins. */
export const CROWN = ['', '#e8b923', '#b9c0c4', '#b87333'] as const;
export const HUB_FILL = '#f2b23c';
export const HUB_INK = '#3d2705';
export const LABEL_FILL = '#fbfaf6';
export const LABEL_INK = '#244b39';

const CROWN_PATH = 'M2 14 L1 4 L6 9 L12 1 L18 9 L23 4 L22 14 Z';

/** Small crown SVG for a ranked kkCode (1 gold, 2 silver, 3 bronze). */
export function crownSvg(rank: number): string {
  if (rank < 1 || rank > 3) return '';
  return `<svg viewBox="0 0 24 16" width="24" height="16" aria-hidden="true"><path d="${CROWN_PATH}" fill="${CROWN[rank]}" stroke="#13251b" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
}

/**
 * One pin design shared by the Google and OpenStreetMap views (and matching
 * the teardrop pins of the built-in campus map), so switching provider never
 * changes how a stall looks.
 */
export const PIN_CSS = `
.eb-pin{position:absolute;left:0;top:0;transform:translate(-50%,calc(-100% + 7px));display:flex;flex-direction:column;align-items:center;gap:7px;border:0;background:none;padding:0;cursor:pointer;font-family:Geist,system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
.eb-pin:focus-visible{outline:none}
.eb-pin:focus-visible .eb-pin__drop{box-shadow:0 0 0 4px rgb(213 240 106/.95)}
.eb-pin__label{background:${LABEL_FILL};color:${LABEL_INK};font-size:12px;font-weight:600;line-height:1;padding:6px 10px;border-radius:999px;white-space:nowrap;box-shadow:0 0 0 1.5px ${LABEL_INK},0 6px 16px -8px rgb(13 26 19/.6)}
.eb-pin__drop{width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#fbfaf6;border:2.5px solid #13251b;display:grid;place-items:center;box-shadow:0 8px 16px -8px rgb(13 26 19/.65);transition:transform .25s cubic-bezier(.16,1,.3,1),background-color .2s}
.eb-pin__n{transform:rotate(45deg);font:700 14px 'Geist Mono',ui-monospace,monospace;color:#13251b}
.eb-pin[data-selected=true]{z-index:5}
.eb-pin[data-selected=true] .eb-pin__drop{background:#13251b;transform:rotate(-45deg) scale(1.15)}
.eb-pin[data-selected=true] .eb-pin__n{color:#d5f06a}
.eb-pin[data-selected=true] .eb-pin__label{background:${LABEL_INK};color:${LABEL_FILL};box-shadow:0 0 0 2px ${LABEL_INK}}
.eb-pin[data-empty=true]{opacity:.55}
.eb-pin[data-hub=true] .eb-pin__drop{background:#f2b23c;border-color:#3d2705;box-shadow:0 0 0 4px rgb(242 178 60/.35),0 8px 16px -8px rgb(13 26 19/.65)}
.eb-pin[data-hub=true] .eb-pin__n{color:#3d2705}
.eb-pin[data-labels=false]:not([data-selected=true]) .eb-pin__label{display:none}
.eb-kkCode{position:absolute;left:0;top:0;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:3px;border:0;background:none;padding:0;cursor:pointer;font-family:Geist,system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
.eb-kkCode:focus-visible{outline:none}
.eb-kkCode:focus-visible .eb-kkCode__label{box-shadow:0 0 0 4px rgb(213 240 106/.95)}
.eb-kkCode__crown{height:16px;margin-bottom:-2px;filter:drop-shadow(0 1px 1px rgb(0 0 0/.25))}
.eb-kkCode__label{background:#fbfaf6;border:2.5px solid #13251b;color:#13251b;font:700 11.5px/1 'Geist Mono',ui-monospace,monospace;padding:6px 9px;border-radius:999px;white-space:nowrap;box-shadow:0 6px 14px -8px rgb(13 26 19/.7);transition:transform .2s,background-color .2s}
.eb-kkCode__dot{display:none;width:14px;height:14px;border-radius:999px;background:#fbfaf6;border:2.5px solid #13251b;box-shadow:0 4px 10px -6px rgb(13 26 19/.7)}
.eb-kkCode[data-selected=true]{z-index:6}
.eb-kkCode[data-selected=true] .eb-kkCode__label{background:#13251b;border-color:#13251b;color:#d5f06a;transform:scale(1.1)}
.eb-kkCode[data-labels=false] .eb-kkCode__label{display:none}
.eb-kkCode[data-labels=false] .eb-kkCode__dot{display:block}
.eb-kkCode[data-labels=false][data-selected=true] .eb-kkCode__dot{background:#13251b}
.eb-you{position:absolute;left:0;top:0;width:18px;height:18px;transform:translate(-50%,-50%);border-radius:999px;background:#2f8a5a;border:3px solid #fff;box-shadow:0 2px 8px rgb(0 0 0/.25)}
.eb-you::after{content:'';position:absolute;inset:-12px;border-radius:999px;background:rgb(47 138 90/.25);animation:eb-pulse 2.2s ease-out infinite}
.eb-origin{position:absolute;left:0;top:0;transform:translate(-50%,-50%);width:16px;height:16px;border-radius:999px;background:#fbfaf6;border:4px solid #13251b}
@keyframes eb-pulse{from{transform:scale(.4);opacity:1}to{transform:scale(1.4);opacity:0}}
@media (prefers-reduced-motion:reduce){.eb-you::after{animation:none}}
`;

let injected = false;
export function injectPinCss(): void {
  if (injected || typeof document === 'undefined') return;
  injected = true;
  const style = document.createElement('style');
  style.textContent = PIN_CSS;
  document.head.appendChild(style);
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** Builds (or updates) a pin element for a stall. */
export function pinElement(stall: Stall, existing?: HTMLButtonElement): HTMLButtonElement {
  const el = existing ?? document.createElement('button');
  const hub = /^KK/.test(stall.zone);
  const label = stall.name;
  el.type = 'button';
  el.className = 'eb-pin';
  el.setAttribute('aria-label', `${stall.name}, ${stall.stock} boxes`);
  el.dataset.empty = stall.stock === 0 ? 'true' : 'false';
  el.dataset.hub = hub ? 'true' : 'false';
  el.innerHTML = `<span class="eb-pin__label">${escapeHtml(label)}</span><span class="eb-pin__drop"><span class="eb-pin__n">${stall.stock}</span></span>`;
  return el;
}

export function setPinState(el: HTMLElement, selected: boolean, labels: boolean): void {
  el.dataset.selected = selected ? 'true' : 'false';
  el.dataset.labels = labels ? 'true' : 'false';
}

/** Builds (or updates) a kkCode pin: short name and a crown for the top 3; no counts. */
export function kkCodeElement(kkCode: College, existing?: HTMLButtonElement): HTMLButtonElement {
  const el = existing ?? document.createElement('button');
  el.type = 'button';
  el.className = 'eb-kkCode';
  el.setAttribute('aria-label', `${kkCode.name}: show borrowed and returned counts`);
  el.innerHTML = `${crownSvg(kkCode.rank)}<span class="eb-kkCode__label">${escapeHtml(kkCode.short)}</span><span class="eb-kkCode__dot"></span>`;
  return el;
}

export function setCollegeState(el: HTMLElement, selected: boolean, labels: boolean): void {
  el.dataset.selected = selected ? 'true' : 'false';
  el.dataset.labels = labels ? 'true' : 'false';
}

export type LatLng = { lat: number; lng: number };

/** Route drawing colours, shared by both providers. */
export const ROUTE = { ink: '#13251b', casing: '#fbfaf6' };

/** Calls draw(points so far) over ~0.9 s so the route draws itself; respects reduced motion. */
export function animateRoute(points: LatLng[], draw: (pts: LatLng[]) => void): () => void {
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || points.length < 2) {
    draw(points);
    return () => undefined;
  }
  let raf = 0;
  const start = performance.now();
  const total = 900;
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / total);
    const eased = 1 - Math.pow(1 - t, 3);
    const n = Math.max(2, Math.ceil(eased * points.length));
    draw(points.slice(0, n));
    if (t < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

/** Straight route split into points, so estimates animate like real routes. */
export function straightLine(a: LatLng, b: LatLng, segments = 24): LatLng[] {
  return Array.from({ length: segments + 1 }, (_, i) => ({ lat: a.lat + ((b.lat - a.lat) * i) / segments, lng: a.lng + ((b.lng - a.lng) * i) / segments }));
}
