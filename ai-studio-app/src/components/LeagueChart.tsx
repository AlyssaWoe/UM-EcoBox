import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { Crown, Trophy } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LeagueRow } from '../lib/api';
import { cx, grams } from '../lib/format';
import { Skeleton } from './ui';

const CROWN_COLOR = ['', 'text-[#b8860b]', 'text-[#74818a]', 'text-[#a05a2c]'] as const;

/** Round the axis up to a friendly maximum with 3–6 ticks. */
function niceScale(max: number) {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  const step = steps.find((s) => Math.ceil(max / s) <= 5) ?? Math.ceil(max / 5);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks: number[] = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  return { top, ticks };
}

/**
 * KK Participation Ranking as a ranked horizontal bar chart. Ranks and numbers
 * come from Java (/api/league); this only draws them. Bars grow from the
 * baseline when the chart scrolls into view, and each row has a hover/focus
 * tooltip with the detail.
 */
export function LeagueChart({ league, className }: { league: LeagueRow[] | null; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<string | null>(null);
  const rows = league ?? [];
  const { top, ticks } = useMemo(() => niceScale(Math.max(1, ...rows.map((r) => r.returns))), [rows]);
  const totalReturns = rows.reduce((s, r) => s + r.returns, 0);
  const totalPlastic = rows.reduce((s, r) => s + r.plasticG, 0);
  const play = inView || Boolean(reduce);

  return (
    <div ref={ref} className={className}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="flex items-center gap-2 text-[16px] font-semibold">
            <Trophy size={17} className="text-leaf" aria-hidden="true" /> KK Participation Ranking
          </p>
          <p className="mt-1 text-[13px] text-ink-3">Compare the number of on-time returns and the amount of plastic avoided by each KK. Every successful return contributes to the KK total.</p>
        </div>
        {league && league.length > 0 && (
          <p className="font-mono text-[12px] text-ink-3">
            <span className="text-ink">{totalReturns}</span> returns · <span className="text-ink">{grams(totalPlastic)}</span> of plastic avoided
          </p>
        )}
      </div>

      {league === null ? (
        <Skeleton className="mt-6 h-48" />
      ) : rows.length === 0 ? (
        <p className="mt-6 text-[14px] text-ink-3">No returns yet. Be the first.</p>
      ) : (
        <div className="mt-7">
          <ol className="relative grid gap-2.5" aria-label="KK Participation Ranking">
            {/* Gridlines, drawn behind the plot column */}
            <li aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-[64px] left-[104px] sm:right-[110px] sm:left-[170px]">
              {ticks.map((t) => (
                <span key={t} className={cx('absolute inset-y-[-6px] w-px', t === 0 ? 'bg-line-strong' : 'bg-line')} style={{ left: `${(t / top) * 100}%` }} />
              ))}
            </li>
            {rows.map((r, i) => (
              <Bar
                key={r.kkCode}
                row={r}
                index={i}
                top={top}
                play={play}
                instant={Boolean(reduce)}
                active={hover === r.kkCode}
                onHover={(on) => setHover(on ? r.kkCode : null)}
              />
            ))}
          </ol>
          {/* X axis */}
          <div className="relative mt-2 h-5 font-mono text-[11px] text-ink-3" aria-hidden="true">
            <div className="absolute inset-y-0 right-[64px] left-[104px] sm:right-[110px] sm:left-[170px]">
              {ticks.map((t) => (
                <span key={t} className="absolute -translate-x-1/2" style={{ left: `${(t / top) * 100}%` }}>
                  {t}
                </span>
              ))}
            </div>
          </div>
          <p className="mt-1 text-right font-mono text-[11px] text-ink-3 sm:pr-[110px]">On-time returns →</p>
        </div>
      )}
    </div>
  );
}

function Bar({
  row,
  index,
  top,
  play,
  instant,
  active,
  onHover,
}: {
  row: LeagueRow;
  index: number;
  top: number;
  play: boolean;
  instant: boolean;
  active: boolean;
  onHover: (on: boolean) => void;
}) {
  const leader = row.rank === 1 && row.returns > 0;
  const pct = (row.returns / top) * 100;
  const delay = instant ? 0 : 0.15 + index * 0.12;
  const count = useMotionValue(instant ? row.returns : 0);
  const countText = useTransform(count, (v) => String(Math.round(v)));
  useEffect(() => {
    if (!play) return;
    const c = animate(count, row.returns, { duration: instant ? 0 : 1.1, delay, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [play, row.returns, count, delay, instant]);
  const perStudent = row.members > 0 ? (row.returns / row.members).toFixed(1) : '0';

  return (
    <li
      className="relative grid grid-cols-[96px_1fr_56px] items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ink sm:grid-cols-[162px_1fr_102px]"
      tabIndex={0}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      aria-label={`Rank ${row.rank}, ${row.kkCode}: ${row.returns} on-time returns, ${grams(row.plasticG)} plastic avoided, ${row.members} student${row.members === 1 ? '' : 's'}`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className={cx('num relative grid h-6 w-6 flex-none place-items-center rounded-full text-[11px]', leader ? 'bg-lime text-ink' : 'bg-paper-2 text-ink-3')}>
          {row.rank >= 1 && row.rank <= 3 && (
            <Crown size={16} role="img" aria-label={`Rank ${row.rank} crown`} className={cx('absolute -top-3 left-1/2 -translate-x-1/2', CROWN_COLOR[row.rank])} />
          )}
          {row.rank}
        </span>
        <span className="truncate text-[13.5px] font-medium sm:text-[14.5px]">{row.kkCode}</span>
      </span>

      <span className="relative h-[30px]">
        <motion.span
          className={cx('absolute inset-y-0 left-0 rounded-r-[4px]', leader ? 'bg-leaf' : 'bg-ink/80', active && 'brightness-125')}
          initial={{ width: instant ? `${pct}%` : '0%' }}
          animate={play ? { width: row.returns === 0 ? '2px' : `${pct}%` } : undefined}
          transition={instant ? { duration: 0 } : { type: 'spring', bounce: 0.15, duration: 1.2, delay }}
        />
        {leader && (
          <motion.span
            className="absolute top-1/2 hidden -translate-y-1/2 rounded-full bg-lime px-2 py-[2px] text-[10.5px] font-semibold text-ink sm:block"
            style={{ left: `calc(${pct}% - 76px)` }}
            initial={{ opacity: 0, scale: 0.7 }}
            animate={play ? { opacity: 1, scale: 1 } : undefined}
            transition={{ type: 'spring', bounce: 0.5, duration: 0.6, delay: delay + 0.9 }}
          >
            Leading
          </motion.span>
        )}
        {active && (
          <span
            role="tooltip"
            className="absolute bottom-[calc(100%+8px)] z-10 w-[188px] -translate-x-1/2 rounded-xl bg-night px-3 py-2.5 text-[12px] text-paper shadow-lg"
            style={{ left: `clamp(94px, ${Math.max(pct, 2)}%, calc(100% - 94px))` }}
          >
            <span className="block font-semibold">{row.kkCode}</span>
            <span className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 font-mono text-[11px] text-paper/80">
              <span>On-time returns</span>
              <span className="text-paper">{row.returns}</span>
              <span>Plastic avoided</span>
              <span className="text-paper">{grams(row.plasticG)}</span>
              <span>Students</span>
              <span className="text-paper">{row.members}</span>
              <span>Per student</span>
              <span className="text-paper">{perStudent}</span>
            </span>
          </span>
        )}
      </span>

      <span className="flex items-baseline justify-end gap-1.5 sm:justify-start">
        <motion.span className="num text-[16px] font-medium">{countText}</motion.span>
        <span className="hidden text-[12px] text-ink-3 sm:inline">· {grams(row.plasticG)}</span>
      </span>
    </li>
  );
}
