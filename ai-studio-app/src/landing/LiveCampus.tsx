import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CampusMap } from '../components/CampusMap';
import { LeagueChart } from '../components/LeagueChart';
import { Skeleton } from '../components/ui';
import type { College, LeagueRow, Stall, Stats } from '../lib/api';
import { grams } from '../lib/format';

/** Real numbers straight from the Java backend: no placeholder metrics. */
export function LiveCampus({
  stats,
  stalls,
  colleges,
  league,
}: {
  stats: Stats | null;
  stalls: Stall[] | null;
  colleges: College[] | null;
  league: LeagueRow[] | null;
}) {
  return (
    <section id="live-campus" tabIndex={-1} className="border-y border-line bg-paper-2/60" aria-labelledby="live-title">
      <div className="mx-auto max-w-[1240px] px-4 py-24 sm:px-6 lg:py-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="eyebrow flex items-center gap-2">
              <span className="live-dot" aria-hidden="true" /> Campus Impact
            </p>
            <h2 id="live-title" className="display mt-4 text-[clamp(40px,5.4vw,76px)] font-medium">
              EcoBox on <span className="italic">Campus</span>
            </h2>
            <p className="mt-6 max-w-[48ch] text-[17px] leading-relaxed text-ink-2">View current EcoBox activity, container availability and the amount of plastic avoided through reuse.</p>
          </div>
          <Link to="/map" className="btn btn-primary">
            View campus map <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-[1fr_1.25fr]">
          <div className="card grid grid-cols-2 content-start gap-x-6 gap-y-8 p-6 sm:p-8 lg:col-span-1">
            {stats ? (
              <>
                <Big label="Containers available at the hub" value={String(stats.stockAtStalls)} />
                <Big label="Currently borrowed" value={String(stats.boxesOut)} />
                <Big label="Plastic avoided" value={grams(stats.plasticG)} />
                <Big label="On-time returns" value={`${stats.onTimeRate}%`} />
              </>
            ) : (
              Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16" />)
            )}
            {stalls && stalls.length > 0 && <StockList stalls={stalls} />}
          </div>

          <Link
            to="/map"
            className="card group relative block min-h-[320px] overflow-hidden lg:min-h-[380px] !p-0"
            aria-label="Open the KK hub map"
          >
            {stalls ? <CampusMap stalls={stalls} colleges={colleges?.filter(c => !c.hub) ?? []} /> : <Skeleton className="h-full w-full !rounded-none" />}
            <span className="absolute bottom-3 left-3 rounded-full bg-card/95 px-3.5 py-2 text-[13px] font-semibold shadow-sm transition-transform group-hover:-translate-y-0.5">
              Colleges · 11 KK hubs →
            </span>
          </Link>

          <LeagueChart league={league} className="card p-6 sm:p-8 lg:col-span-2" />
        </div>
      </div>
    </section>
  );
}

/** Boxes waiting at each stall, most first (numbers from Java). */
function StockList({ stalls }: { stalls: Stall[] }) {
  const rows = [...stalls].sort((a, b) => b.stock - a.stock);
  const max = Math.max(1, ...rows.map((s) => s.stock));
  return (
    <div className="col-span-2 border-t border-line pt-6">
      <p className="eyebrow">Containers at the hub</p>
      <ul className="mt-3 grid gap-2.5">
        {rows.map((s, i) => (
          <li key={s.locId} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-[13.5px]">
            <span className="truncate font-medium">{s.name}</span>
            <span className="num text-[13.5px]">{s.stock}</span>
            <span className="col-span-2 block h-[5px] overflow-hidden rounded-full bg-paper-2">
              <motion.span
                className="block h-full rounded-r-[3px] bg-ink/75"
                initial={{ width: 0 }}
                whileInView={{ width: `${(s.stock / max) * 100}%` }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ type: 'spring', bounce: 0, duration: 1, delay: 0.1 + i * 0.07 }}
              />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Big({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="eyebrow">{label}</p>
      <p className="num mt-2 text-[clamp(32px,3.4vw,44px)] leading-none font-medium">{value}</p>
    </div>
  );
}
