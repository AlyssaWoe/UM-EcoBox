import { motion } from 'motion/react';
import { Download, Footprints, Leaf, Package, Play, Recycle, Share2, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CampusMap } from './CampusMap';
import type { Stall, User } from '../lib/api';
import { COLLEGES, project, smoothPath } from '../lib/campus';
import { grams } from '../lib/format';

/** KK hub fallback when the hub has not loaded yet. */
const HUB_FALLBACK = { lat: 3.1174119, lng: 101.6593829 };

const norm = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();

function kkCodeOf(user: User) {
  const key = norm(user.kkCode);
  const direct = COLLEGES.find((f) => norm(f.short) === key || norm(f.name) === key);
  if (direct) return direct;
  const loose = COLLEGES.find((f) => {
    const name = norm(f.name);
    return name.includes(key) || key.includes(norm(f.short)) || name.split(' ').filter((w) => w.length > 4).some((w) => key.includes(w));
  });
  return loose ?? COLLEGES[0];
}

function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/**
 * Personal eco-stats + an animated "my eco-journey" card: every completed
 * borrow is one walk between the KK hub and the student's residential college, drawn on
 * the campus map with a shareable summary for social media.
 */
export function EcoJourney({ user, hub }: { user: User; hub: Stall | null }) {
  const history = user.history ?? [];
  const returns = user.returnCount ?? user.cycles ?? history.length;
  const borrows = user.borrowCount ?? returns + (user.openRecord ? 1 : 0);
  const plasticG = user.plasticG ?? 0;
  const containers = returns;
  const kkCode = kkCodeOf(user);
  const hubAt = hub ? { lat: hub.lat, lng: hub.lng } : HUB_FALLBACK;
  const km = ((metresBetween(hubAt, kkCode) * 1.25) / 1000).toFixed(1);

  const geometry = useMemo(() => {
    const a = project(hubAt.lat, hubAt.lng);
    const b = project(kkCode.lat, kkCode.lng);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const bow = Math.min(46, len * 0.28);
    const curve = [
      a,
      { x: a.x + dx * 0.28 - (dy / len) * bow, y: a.y + dy * 0.28 + (dx / len) * bow },
      { x: a.x + dx * 0.62 - (dy / len) * bow * 0.8, y: a.y + dy * 0.62 + (dx / len) * bow * 0.8 },
      b,
    ];
    const pad = 120;
    const view = {
      x: Math.min(a.x, b.x) - pad,
      y: Math.min(a.y, b.y) - pad,
      w: Math.abs(b.x - a.x) + pad * 2,
      h: Math.abs(b.y - a.y) + pad * 2,
    };
    return { a, b, mid, d: smoothPath(curve), view };
  }, [hubAt.lat, hubAt.lng, kkCode]);

  const [runId, setRunId] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    setRunId((n) => n + 1);
  }, [user.userId]);

  const caption = `${user.name} · ${user.kkCode}: ${returns} boxes returned, ${grams(plasticG)} of plastic kept out of the bin, ${user.points ?? 0} points with UM EcoBox.`;
  const [shared, setShared] = useState<'idle' | 'shared' | 'saved'>('idle');

  const share = async () => {
    setShared('idle');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
      bg.addColorStop(0, '#13251b');
      bg.addColorStop(1, '#20392a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1080, 1350);
      ctx.fillStyle = 'rgba(213,240,106,0.14)';
      ctx.beginPath();
      ctx.arc(900, 210, 260, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d5f06a';
      ctx.font = '600 34px Geist, Arial, sans-serif';
      ctx.fillText('UM ECOBOX · REPACK', 80, 130);
      ctx.fillStyle = '#f4f1ea';
      ctx.font = '500 86px Georgia, serif';
      ctx.fillText('My eco-journey', 80, 300);
      ctx.fillStyle = 'rgba(244,241,234,0.7)';
      ctx.font = '400 36px Geist, Arial, sans-serif';
      ctx.fillText(`${user.name} · ${user.kkCode}`, 80, 370);

      const stats: [string, string][] = [
        ['Boxes returned', String(returns)],
        ['Plastic avoided', grams(plasticG)],
        ['Containers saved', String(containers)],
        ['Points earned', String(user.points ?? 0)],
      ];
      stats.forEach(([label, value], i) => {
        const y = 520 + i * 170;
        ctx.fillStyle = 'rgba(244,241,234,0.55)';
        ctx.font = '400 30px Geist, Arial, sans-serif';
        ctx.fillText(label.toUpperCase(), 80, y);
        ctx.fillStyle = i === 0 ? '#d5f06a' : '#f4f1ea';
        ctx.font = '500 92px Georgia, serif';
        ctx.fillText(value, 80, y + 92);
      });
      ctx.fillStyle = 'rgba(244,241,234,0.55)';
      ctx.font = '400 28px Geist, Arial, sans-serif';
      ctx.fillText('Borrow at KK hub · return within 3 days', 80, 1250);
      ctx.fillStyle = '#d5f06a';
      ctx.font = '600 28px Geist, Arial, sans-serif';
      ctx.fillText('ai-studio-app-jade.vercel.app', 80, 1300);

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) return;
      const file = new File([blob], 'um-ecobox-journey.png', { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], text: caption });
        setShared('shared');
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'um-ecobox-journey.png';
        a.click();
        URL.revokeObjectURL(url);
        setShared('saved');
      }
    } catch {
      /* sharing cancelled or unsupported */
    }
  };

  return (
    <section className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]" aria-labelledby="journey-title">
      <div className="card p-6 sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <h2 id="journey-title" className="text-[16px] font-semibold">
            Personal eco-stats
          </h2>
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
        <p className="mt-6 rounded-2xl bg-paper-2 p-4 text-[13.5px] leading-relaxed text-ink-3">
          Every return keeps one disposable box out of the bin. Your totals update the moment the participating KK counter confirms a return.
        </p>
      </div>

      <div className="card relative overflow-hidden p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold">
              <Play size={15} className="mr-1.5 inline text-leaf" aria-hidden="true" />
              Play my eco-journey
            </h2>
            <p className="mt-1 text-[13px] text-ink-3">
              Hub → {kkCode.short} · ≈{km} km walk · {returns} return{returns === 1 ? '' : 's'} animated
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-ghost !min-h-[38px] !px-3 text-[13px]"
              onClick={() => {
                setRunId((n) => n + 1);
                setPlaying(true);
              }}
            >
              <Play size={14} aria-hidden="true" /> {playing ? 'Replay' : 'Play'}
            </button>
            <button type="button" className="btn !min-h-[38px] !px-3 text-[13px]" onClick={share}>
              {shared === 'saved' ? <Download size={14} aria-hidden="true" /> : <Share2 size={14} aria-hidden="true" />}
              {shared === 'saved' ? 'Saved' : 'Share'}
            </button>
          </div>
        </div>

        <div className="mt-4 [perspective:1200px]">
          <div
            className="relative overflow-hidden rounded-2xl border border-line bg-[#f2efe7] shadow-[0_30px_50px_-30px_rgb(19_37_27/0.55)]"
            style={{ transform: 'rotateX(13deg) scale(1.01)', transformStyle: 'preserve-3d' }}
          >
            <div className="aspect-[4/3] w-full">
              <CampusMap
                stalls={[]}
                colleges={[]}
                labels={false}
                view={geometry.view}
                fit="meet"
                compass={false}
                scaleBar={false}
              >
                <g key={runId}>
                  <path d={geometry.d} fill="none" stroke="rgb(19 37 27 / 0.22)" strokeWidth="16" strokeLinecap="round" />
                  <motion.path
                    d={geometry.d}
                    fill="none"
                    stroke="#9bbb3c"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray="2 8"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: playing ? 1 : 1 }}
                    transition={{ duration: 2.6, ease: 'easeInOut' }}
                  />
                  <circle r="9" fill="#d5f06a" stroke="#13251b" strokeWidth="3">
                    <animateMotion
                      dur="5.2s"
                      begin="0s"
                      fill="freeze"
                      keyPoints="0;1;0"
                      keyTimes="0;0.5;1"
                      calcMode="linear"
                      path={geometry.d}
                    />
                  </circle>

                  {/* hub */}
                  <g transform={`translate(${geometry.a.x} ${geometry.a.y})`}>
                    <circle r="20" fill="rgb(242 178 60 / 0.28)" />
                    <circle r="13" fill="#f2b23c" stroke="#3d2705" strokeWidth="3" />
                    <g transform="translate(0 26)">
                      <rect x="-46" width="92" height="26" rx="13" fill="#fbfaf6" stroke="#13251b" strokeWidth="2" />
                      <text y="17" textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="Geist, sans-serif" fill="#13251b">
                        KK hub
                      </text>
                    </g>
                  </g>

                  {/* kkCode */}
                  <g transform={`translate(${geometry.b.x} ${geometry.b.y})`}>
                    <circle r="22" fill="rgb(213 240 106 / 0.5)">
                      <animate attributeName="r" values="16;26;16" dur="2.8s" repeatCount="indefinite" />
                    </circle>
                    <circle r="10" fill="#13251b" stroke="#d5f06a" strokeWidth="3" />
                    <g transform="translate(0 26)">
                      <rect x={-Math.max(46, kkCode.short.length * 7.4 + 16) / 2} width={Math.max(46, kkCode.short.length * 7.4 + 16)} height="26" rx="13" fill="#13251b" />
                      <text y="17" textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="Geist Mono, monospace" fill="#d5f06a">
                        {kkCode.short}
                      </text>
                    </g>
                  </g>
                </g>
              </CampusMap>
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-[#13251b]/85 to-transparent p-4 text-paper">
              <p className="text-[12px] leading-tight">
                <span className="block text-[10px] tracking-wider text-paper/55 uppercase">This season</span>
                {returns} trips · {grams(plasticG)} plastic avoided · {user.points ?? 0} pts
              </p>
              <span className="rounded-full bg-lime px-2.5 py-1 text-[11px] font-semibold text-ink">
                {km} km each way
              </span>
            </div>
          </div>
        </div>
        <p className="mt-3 text-[12px] text-ink-3">
          {returns > 0
            ? 'The dot walks your borrow-and-return loop between the hub and your KK. Share the card to post your impact.'
            : 'Borrow and return your first box — your journey will play here.'}
        </p>
        {shared === 'shared' && <p className="mt-1 text-[12px] text-leaf">Shared.</p>}
      </div>
    </section>
  );
}

function Stat({ icon: Icon, label, value, hint }: { icon: typeof Leaf; label: string; value: string; hint?: string }) {
  return (
    <div>
      <dt className="eyebrow flex items-center gap-1.5">
        <Icon size={13} aria-hidden="true" /> {label}
      </dt>
      <dd className="num mt-2 text-[30px] leading-none font-medium">{value}</dd>
      {hint && <dd className="mt-1 text-[12px] text-ink-3">{hint}</dd>}
    </div>
  );
}
