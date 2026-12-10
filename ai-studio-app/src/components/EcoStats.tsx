import { Footprints, Leaf, Package, Recycle, Sparkles } from 'lucide-react';
import type { User } from '../lib/api';
import { grams } from '../lib/format';

/** Personal eco-stats: lifetime borrow/return counts and plastic avoided. */
export function EcoStats({ user }: { user: User }) {
  const returns = user.returnCount ?? user.cycles ?? (user.history ?? []).length;
  const borrows = user.borrowCount ?? returns + (user.openRecord ? 1 : 0);
  const plasticG = user.plasticG ?? 0;
  const containers = returns;

  return (
    <section aria-labelledby="eco-stats-title">
      <div className="card !border-white/10 !bg-[#153e2c] p-6 text-paper sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="eco-stats-title" className="text-[16px] font-semibold">
              Personal eco-stats
            </h2>
            <p className="mt-1 text-[13px] text-paper/75">Every confirmed return updates these totals.</p>
          </div>
          <span className="chip bg-lime-2 text-ink">
            <Recycle size={14} aria-hidden="true" /> All time
          </span>
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-5">
          <Stat icon={Package} label="Boxes borrowed" value={String(borrows)} />
          <Stat icon={Footprints} label="Boxes returned" value={String(returns)} />
          <Stat icon={Leaf} label="Plastic avoided" value={grams(plasticG)} hint={`${(plasticG / 1000).toFixed(2)} kg`} />
          <Stat icon={Sparkles} label="Containers saved" value={String(containers)} hint="single-use boxes diverted" />
        </dl>
      </div>
    </section>
  );
}

function Stat({ icon: Icon, label, value, hint }: { icon: typeof Leaf; label: string; value: string; hint?: string }) {
  return (
    <div>
      <dt className="eyebrow flex items-center gap-1.5 !text-paper/75">
        <Icon size={13} aria-hidden="true" /> {label}
      </dt>
      <dd className="num mt-2 text-[30px] leading-none font-medium text-lime">{value}</dd>
      {hint && <dd className="mt-1 text-[12px] text-paper/75">{hint}</dd>}
    </div>
  );
}
