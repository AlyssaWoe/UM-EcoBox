import { memo, useId, useMemo, type ReactNode } from 'react';
import type { College, Stall } from '../lib/api';
import { METRES_PER_UNIT, project } from '../lib/campus';
import { useCampusGeo } from '../lib/useCampusGeo';
import { cx } from '../lib/format';
import { CROWN, HUB_FILL, HUB_INK, LABEL_FILL, LABEL_INK } from './maps/pins';

interface CampusMapProps {
  stalls: Stall[];
  selectedId?: string | null;
  onSelect?: (stall: Stall) => void;
  /** Colleges with recorded activity; the KK hub is drawn as the stall pin. */
  colleges?: College[];
  selectedCollege?: string | null;
  onSelectCollege?: (kkCode: College) => void;
  you?: { lat: number; lng: number } | null;
  /** Show every stall name and kkCode label (off on small thumbnails). */
  labels?: boolean;
  /** Extra SVG drawn above the ground and below the pins (e.g. a journey path). */
  children?: ReactNode;
  /** Characters and annotations that must stay above all location pins. */
  foreground?: ReactNode;
  className?: string;
  /** Mark stalls whose stock is 0 as faded. */
  dimEmpty?: boolean;
  title?: string;
  /** Part of the 1000x1000 map to frame. With fit 'meet' the whole frame stays visible. */
  view?: { x: number; y: number; w: number; h: number };
  fit?: 'slice' | 'meet';
  /** Draw the north arrow (the scale bar is always drawn). */
  compass?: boolean;
  /** Draw the 200 m scale bar. */
  scaleBar?: boolean;
  /** Shrink pins and their labels (map units); 1 is the normal size. */
  pinScale?: number;
  /** Let map names remain readable when the illustrative pins are small. */
  labelScale?: number;
  labelPlacement?: 'above' | 'below';
  attribution?: boolean;
}

const INK = '#13251b';
const CROWN_PATH = 'M2 14 L1 4 L6 9 L12 1 L18 9 L23 4 L22 14 Z';

/**
 * Campus map drawn as SVG from OpenStreetMap geometry (roads, buildings,
 * greens, water; pre-projected in lib/campus-geo.ts) plus labels and stall
 * pins. Needs no API key and no network, stays in the product's palette, and
 * uses the same coordinates as the street maps, so pins line up everywhere.
 * College positions and the borrow/return counters come from Java; counts
 * appear only when a kkCode is selected.
 */
export const CampusMap = memo(function CampusMap({
  stalls,
  selectedId,
  onSelect,
  colleges = [],
  selectedCollege,
  onSelectCollege,
  you,
  labels = true,
  children,
  foreground,
  className,
  dimEmpty = true,
  title = 'Map of the UM campus: residential colleges and participating KK hubs',
  view = { x: -80, y: -80, w: 1160, h: 1160 },
  fit = 'slice',
  compass = true,
  scaleBar = true,
  pinScale = 1,
  labelScale = pinScale,
  labelPlacement = 'above',
  attribution = true,
}: CampusMapProps) {
  const uid = useId().replace(/:/g, '');
  const youPt = you ? project(you.lat, you.lng) : null;
  const youOnMap = youPt && youPt.x > -40 && youPt.x < 1040 && youPt.y > -40 && youPt.y < 1040;
  const scaleUnits = 200 / METRES_PER_UNIT; // 200 m

  const geo = useCampusGeo();

  // Draw the selected pin last so it sits on top.
  const ordered = useMemo(() => [...stalls].sort((a, b) => Number(a.locId === selectedId) - Number(b.locId === selectedId)), [stalls, selectedId]);

  return (
    <svg
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      role="img"
      aria-label={title}
      className={cx('block h-full w-full select-none', className)}
      preserveAspectRatio={`xMidYMid ${fit}`}
    >
      <defs>
        <radialGradient id={`glow-${uid}`}>
          <stop offset="0%" stopColor="#d5f06a" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#d5f06a" stopOpacity="0" />
        </radialGradient>
        <pattern id={`trees-${uid}`} width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
          <circle cx="4" cy="4" r="2.2" fill="#c3d4ae" />
          <circle cx="13" cy="12" r="1.8" fill="#c3d4ae" />
        </pattern>
        <filter id={`shadow-${uid}`} x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="5" stdDeviation="5" floodColor="#0d1a13" floodOpacity="0.28" />
        </filter>
      </defs>

      {/* Land, then OpenStreetMap layers: campus, greens, water, roads, buildings */}
      <rect x="-1000" y="-1000" width="3000" height="3000" fill="#e9e5da" />
      {geo && (
        <g aria-hidden="true" className="eb-geo-fade">
          <path d={geo.GEO.campus} fill="#f2efe7" stroke="#ddd6c6" strokeWidth="1.5" strokeDasharray="8 6" />
          <path d={geo.GEO.green} fill="#dbe6cb" />
          <path d={geo.GEO.green} fill={`url(#trees-${uid})`} />
          <path d={geo.GEO.pitch} fill="#d3e2c0" stroke="#c4d6ae" strokeWidth="1" />
          <path d={geo.GEO.water} fill="#c9dccf" stroke="#b6cfbf" strokeWidth="1" />
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={geo.GEO.path} stroke="#cfc6b2" strokeWidth="1.6" strokeDasharray="1 5" />
            <path d={geo.GEO.service} stroke="#d6cfbf" strokeWidth="6" />
            <path d={geo.GEO.minor} stroke="#d6cfbf" strokeWidth="9" />
            <path d={geo.GEO.secondary} stroke="#d6cfbf" strokeWidth="12" />
            <path d={geo.GEO.primary} stroke="#d9cfae" strokeWidth="16" />
            <path d={geo.GEO.service} stroke="#fffdf8" strokeWidth="3.5" />
            <path d={geo.GEO.minor} stroke="#fffdf8" strokeWidth="6" />
            <path d={geo.GEO.secondary} stroke="#fffdf8" strokeWidth="8.5" />
            <path d={geo.GEO.primary} stroke="#fff3cf" strokeWidth="12" />
          </g>
          <path d={geo.GEO.building} fill="#e1dccf" stroke="#d0c8b6" strokeWidth="1" />
        </g>
      )}

      {children}

      {colleges.filter(c => !c.hub).map((f) => {
        const p = project(f.lat, f.lng);
        const selected = f.code === selectedCollege;
        const width = Math.max(48, f.short.length * 8.4 + 22);
        return (
          <g
            key={f.code}
            transform={`translate(${p.x} ${p.y})`}
            className={cx(onSelectCollege && 'cursor-pointer', 'outline-none')}
            role={onSelectCollege ? 'button' : undefined}
            tabIndex={onSelectCollege ? 0 : undefined}
            aria-label={onSelectCollege ? `${f.name}: show borrowed and returned counts` : f.name}
            aria-pressed={onSelectCollege ? selected : undefined}
            onClick={onSelectCollege ? () => onSelectCollege(f) : undefined}
            onKeyDown={
              onSelectCollege
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCollege(f);
                    }
                  }
                : undefined
            }
          >
            {f.rank >= 1 && f.rank <= 3 && (
              <g transform="translate(-12 -42)" aria-hidden="true">
                <path d={CROWN_PATH} fill={CROWN[f.rank]} stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
              </g>
            )}
            {labels ? (
              <>
                <rect
                  x={-width / 2}
                  y="-15"
                  width={width}
                  height="30"
                  rx="15"
                  fill={selected ? INK : '#fbfaf6'}
                  stroke={INK}
                  strokeWidth="2.5"
                  filter={`url(#shadow-${uid})`}
                />
                <text y="5" textAnchor="middle" fontSize="14.5" fontWeight="700" fontFamily="Geist Mono, monospace" fill={selected ? '#d5f06a' : INK}>
                  {f.short}
                </text>
              </>
            ) : (
              <circle r="10" fill={selected ? INK : '#fbfaf6'} stroke={INK} strokeWidth="2.5" filter={`url(#shadow-${uid})`} />
            )}
          </g>
        );
      })}

      {ordered.map((s) => {
        const p = project(s.lat, s.lng);
        const selected = s.locId === selectedId;
        const empty = s.stock === 0;
        const hub = /^KK/.test(s.zone);
        const scale = selected ? 1.18 : 1;
        return (
          <g
            key={s.locId}
            transform={`translate(${p.x} ${p.y})`}
            className={cx(onSelect && 'cursor-pointer', 'outline-none')}
            role={onSelect ? 'button' : undefined}
            tabIndex={onSelect ? 0 : undefined}
            aria-label={onSelect ? `${s.name}, ${s.stock} boxes` : undefined}
            aria-pressed={onSelect ? selected : undefined}
            onClick={onSelect ? () => onSelect(s) : undefined}
            onKeyDown={
              onSelect
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(s);
                    }
                  }
                : undefined
            }
            opacity={dimEmpty && empty ? 0.55 : 1}
          >
            <g transform={`scale(${pinScale})`}>
            {selected && <circle r="84" fill={`url(#glow-${uid})`} />}
            <ellipse rx="13" ry="5" fill="#0d1a13" opacity="0.22" />
            {hub && <circle r="30" fill="none" stroke={HUB_FILL} strokeWidth="3" opacity="0.55" aria-hidden="true" />}
            <g transform={`scale(${scale})`} filter={`url(#shadow-${uid})`}>
              <path
                d="M 0 0 C -5 -12, -23 -22, -23 -42 A 23 23 0 1 1 23 -42 C 23 -22, 5 -12, 0 0 Z"
                fill={hub ? HUB_FILL : selected ? INK : '#fbfaf6'}
                stroke={hub ? HUB_INK : INK}
                strokeWidth="3"
              />
              <text y="-35" textAnchor="middle" fontSize="21" fontWeight="700" fontFamily="Geist Mono, monospace" fill={hub ? HUB_INK : selected ? '#d5f06a' : INK}>
                {s.stock}
              </text>
            </g>
            </g>
          </g>
        );
      })}

      {youOnMap && youPt && (
        <g transform={`translate(${youPt.x} ${youPt.y})`} aria-label="You are here">
          <circle r="26" fill="#2f8a5a" opacity="0.18">
            <animate attributeName="r" values="14;34;14" dur="2.4s" repeatCount="indefinite" />
          </circle>
          <circle r="11" fill="#2f8a5a" stroke="#fff" strokeWidth="4" />
        </g>
      )}

      {foreground}

      {/* Draw names after every marker so another pin cannot cover the text. */}
      <g data-map-labels>
        {ordered.filter(s => s.locId === selectedId || (labels && !selectedCollege)).map(s => {
          const p = project(s.lat, s.lng);
          const selected = s.locId === selectedId;
          return <g key={s.locId} transform={`translate(${p.x} ${p.y}) scale(${labelScale})`} aria-hidden="true"
            className={onSelect ? 'cursor-pointer' : undefined} onClick={onSelect ? () => onSelect(s) : undefined}
            opacity={dimEmpty && s.stock === 0 ? 0.55 : 1}>
            <g transform={`translate(0 ${labelPlacement === 'below' ? 30 : (selected ? -96 : -84) * pinScale / labelScale})`}>
              <rect x={-(s.name.length * 5.4 + 14)} y="-16" width={s.name.length * 10.8 + 28} height="30" rx="15"
                fill={selected ? LABEL_INK : LABEL_FILL} stroke={LABEL_INK} strokeWidth="2" />
              <text y="5" textAnchor="middle" fontSize="16.5" fontWeight="600" fontFamily="Geist, system-ui, sans-serif" fill={selected ? LABEL_FILL : LABEL_INK}>{s.name}</text>
            </g>
          </g>;
        })}
      </g>

      {/* Scale bar + north */}
      {scaleBar && <g transform={`translate(${view.x + 36} ${view.y + view.h - 52})`} aria-hidden="true">
        <rect x="-10" y="-16" width={scaleUnits + 86} height="38" rx="10" fill="#fbfaf6" opacity="0.92" />
        <rect x="0" y="0" width={scaleUnits / 2} height="7" fill={INK} />
        <rect x={scaleUnits / 2} y="0" width={scaleUnits / 2} height="7" fill="#fbfaf6" stroke={INK} strokeWidth="1.5" />
        <text x={scaleUnits + 10} y="9" fontSize="17" fontFamily="Geist Mono, monospace" fill={INK}>
          200 m
        </text>
      </g>}
      {attribution && <text x={view.x + view.w - 12} y={view.y + view.h - 12} textAnchor="end" fontSize="12" fontFamily="Geist, sans-serif" fill="rgb(19 37 27 / 0.45)" aria-hidden="true">
        © OpenStreetMap contributors
      </text>}
      {compass && (
      <g transform={`translate(${view.x + view.w - 52} ${view.y + 58})`} aria-hidden="true">
        <circle r="30" fill="#fbfaf6" stroke="#d6cfbf" strokeWidth="2" />
        <path d="M 0 -20 L 9 6 L 0 1 L -9 6 Z" fill={INK} />
        <text y="22" textAnchor="middle" fontSize="12" fontWeight="700" fontFamily="Geist Mono, monospace" fill={INK}>
          N
        </text>
      </g>
      )}
    </svg>
  );
});
