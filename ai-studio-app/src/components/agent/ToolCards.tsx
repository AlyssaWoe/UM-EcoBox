import { motion } from 'motion/react';
import { AlertTriangle, BookOpen, Brain, Check, ChevronDown, Clock, Footprints, LocateFixed, MapPin, Navigation, Package, Phone, Store, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api, ApiError, type College, type Stall } from '../../lib/api';
import { decodePolyline, type BoxCard, type ImpactCard, type RouteCard, type StallInfo, type ToolCard } from '../../lib/agent';
import { project, smoothPath } from '../../lib/campus';
import { clock, cx, duration, grams, timeOf, useNow } from '../../lib/format';
import { useSession } from '../../lib/session';
import { CampusMap } from '../CampusMap';
import { LiveMap } from '../maps/LiveMap';
import { straightLine } from '../maps/pins';
import type { MapRoute } from '../maps/types';
import { Spinner } from '../ui';

const EASE = [0.16, 1, 0.3, 1] as const;

export interface CardActions {
  onShareLocation: () => void;
  onPickPlace: (place: string) => void;
  locating: boolean;
}

/** Renders the structured result of one tool call. */
export function ToolCardView({ card, actions }: { card: ToolCard; actions: CardActions }) {
  switch (card.kind) {
    case 'route':
      return <RouteCardView card={card} />;
    case 'stalls':
      return <StallsCard items={card.items} />;
    case 'box':
      return <BoxCardView card={card} />;
    case 'impact':
      return <ImpactCardView card={card} />;
    case 'sources':
      return <SourcesCard items={card.items} />;
    case 'note':
      return (
        <Shell icon={Brain} title="Saved to your memory">
          <p className="text-[13.5px]">“{card.text}”</p>
          <p className="mt-1 text-[11.5px] text-ink-3">You can see or delete memories from the Memory menu.</p>
        </Shell>
      );
    case 'notes':
      return (
        <Shell icon={Brain} title="What I remember">
          {card.items.length === 0 ? (
            <p className="text-[13px] text-ink-3">Nothing yet. Say “remember that…” to save a note.</p>
          ) : (
            <ul className="grid gap-1.5">
              {card.items.map((n) => (
                <li key={n.noteId} className="flex gap-2 text-[13px]">
                  <span className="chip !py-0 !text-[10.5px]">{n.noteKind}</span>
                  <span>{n.text}</span>
                </li>
              ))}
            </ul>
          )}
        </Shell>
      );
    case 'confirm_borrow':
      return <ConfirmBorrowCard card={card} />;
    case 'colleges':
      return <CollegesCard items={card.items} />;
    case 'location_request':
      return <LocationRequestCard card={card} actions={actions} />;
    default:
      return null;
  }
}

function Shell({ icon: Icon, title, badge, children }: { icon: typeof Store; title: string; badge?: React.ReactNode; children: React.ReactNode }) {
  return (
    <motion.div
      className="overflow-hidden rounded-2xl border border-line bg-card"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: EASE }}
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2">
        <span className="flex items-center gap-2 text-[12px] font-semibold tracking-wide text-ink-2 uppercase">
          <Icon size={14} aria-hidden="true" /> {title}
        </span>
        {badge}
      </div>
      <div className="px-3.5 py-3">{children}</div>
    </motion.div>
  );
}

/* ---------------------------------------------------------------- route */

function toStall(s: StallInfo): Stall {
  return { locId: s.locId, name: s.name, zone: s.zone, lat: s.lat, lng: s.lng, stock: s.stock, openHours: s.openHours, returns: 0 };
}

function RouteCardView({ card }: { card: RouteCard }) {
  const { d, view, from } = useMemo(() => {
    const a = project(card.from.lat, card.from.lng);
    const b = project(card.to.lat, card.to.lng);
    let points: { x: number; y: number }[];
    if (card.polyline) {
      points = decodePolyline(card.polyline).map((p) => project(p.lat, p.lng));
    } else {
      // Estimate: a gentle curve, drawn dashed so it never looks like a surveyed path.
      const mid = { x: (a.x + b.x) / 2 + (b.y - a.y) * 0.12, y: (a.y + b.y) / 2 - (b.x - a.x) * 0.12 };
      points = [a, mid, b];
    }
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const size = Math.max(400, maxX - minX + 200, (maxY - minY + 230) / 0.62);
    const cx0 = (minX + maxX) / 2;
    const cy0 = (minY + maxY) / 2 - 24; // room above for the stall label
    return {
      d: points.length > 2 && card.polyline ? 'M ' + points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L ') : smoothPath(points),
      view: { x: cx0 - size / 2, y: cy0 - (size * 0.62) / 2, w: size, h: size * 0.62 },
      from: a,
    };
  }, [card]);

  const estimate = card.routeSource === 'estimate';
  const stalls = useMemo(() => [card.to, ...card.alternatives].map(toStall), [card]);
  // The same route for every provider: Google/OSM line from Java, or a straight dashed estimate.
  const route = useMemo<MapRoute>(() => {
    const origin = { lat: card.from.lat, lng: card.from.lng };
    const points = card.polyline ? decodePolyline(card.polyline) : straightLine(origin, { lat: card.to.lat, lng: card.to.lng });
    return { points: points.length > 1 ? points : [origin, { lat: card.to.lat, lng: card.to.lng }], dashed: estimate, origin };
  }, [card, estimate]);
  const dl = card.deadline;
  const near = card.meters < 60;
  const directions = `https://www.google.com/maps/dir/?api=1&origin=${card.from.lat},${card.from.lng}&destination=${card.to.lat},${card.to.lng}&travelmode=walking`;
  const sourceLabel = card.routeSource === 'google' ? 'Google Maps route' : card.routeSource === 'osm' ? 'OpenStreetMap route' : 'Estimated';
  const sourceTitle =
    card.routeSource === 'estimate' ? 'Straight line x 1.25 at 80 m/min (no routing service available)' : `Walking route computed by ${sourceLabel.replace(' route', '')}`;

  const sketch = (
    <CampusMap stalls={stalls} selectedId={card.to.locId} labels={false} dimEmpty={card.purpose === 'borrow'} view={view} fit="meet" compass={false} title={`Walking route to ${card.to.name}`}>
      <path d={d} fill="none" stroke="#fbfaf6" strokeWidth={view.w / 55} strokeLinecap="round" strokeLinejoin="round" />
      <motion.path
        d={d}
        fill="none"
        stroke="#13251b"
        strokeWidth={view.w / 85}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={estimate ? `${view.w / 60} ${view.w / 75}` : undefined}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.1, ease: 'easeInOut', delay: 0.15 }}
      />
      <g transform={`translate(${from.x} ${from.y})`}>
        <circle r={view.w / 70} fill="#fbfaf6" stroke="#13251b" strokeWidth={view.w / 160} />
      </g>
    </CampusMap>
  );

  return (
    <Shell
      icon={Footprints}
      title={card.purpose === 'borrow' ? 'Nearest box' : 'Return plan'}
      badge={
        <span className={cx('chip !py-0 !text-[10.5px]', estimate ? '' : '!bg-lime-2 !text-leaf')} title={sourceTitle}>
          {sourceLabel}
        </span>
      }
    >
      <div className="relative -mx-3.5 -mt-3 h-[196px] overflow-hidden border-b border-line bg-paper-2">
        <LiveMap
          stalls={stalls}
          selectedId={card.to.locId}
          route={route}
          you={card.from.source === 'gps' ? route.origin : null}
          labels={false}
          interactive={false}
          sketch={sketch}
        />
        <span className="pointer-events-none absolute top-2 left-2 z-[500] rounded-full bg-card/95 px-2 py-0.5 text-[11px] font-medium shadow-sm">
          {card.from.source === 'gps' ? 'From you' : `From ${card.from.label}`}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold">{card.to.name}</p>
          <p className="mt-0.5 text-[12.5px] text-ink-3">
            {card.purpose === 'borrow' ? `${card.to.stock} boxes · ` : ''}
            {card.to.openNow ? `open until ${card.to.openHours.split(/[-–]/)[1] ?? card.to.openHours}` : 'closed now'}
            {card.destination ? ` · on the way to ${card.destination}` : ''}
          </p>
        </div>
        <div className="text-right">
          <p className="num text-[22px] leading-none font-medium">{near ? 'Here' : `${card.minutes} min`}</p>
          <p className="mt-1 font-mono text-[11.5px] text-ink-3">{near ? 'right where you are' : `${card.meters} m · arrive ${card.eta}`}</p>
        </div>
      </div>

      {dl && (
        <div className={cx('mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-[12.5px]', dl.secondsLeft <= 0 ? 'bg-chili-soft text-chili' : dl.makesIt ? 'bg-lime-2 text-leaf' : 'bg-amber-soft text-amber')}>
          {dl.secondsLeft > 0 && dl.makesIt ? <Check size={14} aria-hidden="true" /> : <AlertTriangle size={14} aria-hidden="true" />}
          <span>
            {dl.containerId} due {dl.dueAt}
            {dl.secondsLeft > 0 ? ` (in ${duration(dl.secondsLeft)})` : ' (overdue)'} ·{' '}
            {dl.secondsLeft <= 0 ? `return before ${dl.blockAt} to avoid a block` : dl.makesIt ? 'you’ll make it' : 'you’d arrive late'}
          </span>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a href={directions} target="_blank" rel="noreferrer" className="btn btn-primary !min-h-[38px] !px-3.5 !text-[13px]">
          <Navigation size={14} aria-hidden="true" /> Walking directions
        </a>
        {card.alternatives.map((s) => (
          <span key={s.locId} className="chip !text-[11.5px]">
            {s.name} · {s.routeSource === 'estimate' ? '~' : ''}
            {s.minutes} min{card.purpose === 'borrow' ? ` · ${s.stock} boxes` : ''}
          </span>
        ))}
      </div>
    </Shell>
  );
}

/* --------------------------------------------------------------- stalls */

function StallsCard({ items }: { items: StallInfo[] }) {  return (
    <Shell icon={Store} title="Stock across participating KK hubs">
      <ul className="grid gap-2">
        {items.map((s, i) => (
          <motion.li
            key={s.locId}
            className="flex items-center gap-3"
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05, duration: 0.3 }}
          >
            <span className={cx('num grid h-8 w-8 flex-none place-items-center rounded-lg text-[14px]', s.stock > 0 ? 'bg-ink text-lime' : 'bg-paper-2 text-ink-3')}>{s.stock}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-medium">{s.name}</span>
              <span className="block font-mono text-[11px] text-ink-3">{s.openHours}</span>
            </span>
            <span className={cx('chip !py-0 !text-[10.5px]', s.openNow ? '!bg-lime-2 !text-leaf' : '')}>{s.openNow ? 'Open' : 'Closed'}</span>
          </motion.li>
        ))}
      </ul>
    </Shell>
  );
}

/* ------------------------------------------------------------ colleges */

function CollegesCard({ items }: { items: College[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const ranked = [...items].sort((a, b) => (a.rank || 99) - (b.rank || 99) || a.short.localeCompare(b.short));
  const medal = ['#e8b923', '#b9c0c4', '#b87333'];
  return (
    <Shell icon={Trophy} title="Colleges on the map">
      <ul className="grid gap-1">
        {ranked.map((f) => {
          const isOpen = open === f.code;
          return (
            <li key={f.code}>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-xl px-1 py-1.5 text-left hover:bg-paper-2"
                onClick={() => setOpen(isOpen ? null : f.code)}
                aria-expanded={isOpen}
              >
                <span
                  className="num grid h-7 w-7 flex-none place-items-center rounded-lg text-[12px] font-semibold"
                  style={f.rank >= 1 && f.rank <= 3 ? { background: medal[f.rank - 1], color: '#2a1c00' } : { background: '#f1efe8', color: '#6b6a63' }}
                >
                  {f.rank >= 1 && f.rank <= 3 ? f.rank : '·'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium">{f.short}</span>
                  <span className="block truncate text-[11.5px] text-ink-3">{f.name}</span>
                </span>
                <ChevronDown size={14} className={cx('flex-none text-ink-3 transition-transform', isOpen && 'rotate-180')} aria-hidden="true" />
              </button>
              {isOpen && (
                <motion.div className="ml-10 pb-2" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>
                  <div className="flex gap-4 text-[12px] text-ink-2">
                    <span><b className="num text-[14px] text-ink">{f.borrowed}</b> borrowed</span>
                    <span><b className="num text-[14px] text-ink">{f.returned}</b> returned</span>
                    <span><b className="num text-[14px] text-ink">{f.members}</b> student{f.members === 1 ? '' : 's'}</span>
                  </div>
                </motion.div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11.5px] text-ink-3">
        Counts come from the EcoBox records, grouped by each student’s residential college. Tap a KK to see them.
      </p>
    </Shell>
  );
}

/* ------------------------------------------------------------------ box */

function BoxCardView({ card }: { card: BoxCard }) {
  const now = useNow();
  if (!card.holding) {
    return (
      <Shell icon={Package} title="Your box">
        <p className="text-[13.5px]">{card.accountStatus === 'BLOCKED' ? 'Your account is blocked.' : 'You’re not holding a box.'}</p>
        {card.accountStatus === 'BLOCKED' && (
          <a className="btn btn-ghost mt-2 !min-h-[36px] !text-[13px]" href={`tel:${card.picPhone}`}>
            <Phone size={14} aria-hidden="true" /> Call the PIC
          </a>
        )}
      </Shell>
    );
  }
  const left = (card.dueTime ?? 0) - now;
  const late = left <= 0;
  return (
    <Shell
      icon={Package}
      title="Your box"
      badge={<span className={cx('chip !py-0 !text-[10.5px]', card.state === 'ON_TIME' ? '!bg-lime-2 !text-leaf' : '!bg-chili-soft !text-chili')}>{card.state === 'ON_TIME' ? 'On time' : card.state === 'LATE' ? 'Late' : 'Blocked'}</span>}
    >
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[15px]">{card.containerId}</p>
          <p className="text-[12px] text-ink-3">from {card.borrowedAt}</p>
        </div>
        <div className="text-right">
          <p className={cx('num text-[22px] leading-none', late && 'text-chili')}>{late ? `+${clock(-left)}` : clock(left)}</p>
          <p className="mt-1 text-[11.5px] text-ink-3">{late ? 'late' : `due ${timeOf(card.dueTime ?? 0)}`}</p>
        </div>
      </div>
    </Shell>
  );
}

/* --------------------------------------------------------------- impact */

function ImpactCardView({ card }: { card: ImpactCard }) {
  const pct = card.toNext > 0 ? Math.min(100, (card.points / (card.points + card.toNext)) * 100) : 100;
  return (
    <Shell icon={Trophy} title="Your impact">
      <div className="grid grid-cols-3 gap-2">
        {[
          [String(card.points), 'points'],
          [grams(card.plasticG), 'plastic saved'],
          [String(card.streak), 'on-time streak'],
        ].map(([v, l]) => (
          <div key={l}>
            <p className="num text-[19px] leading-none">{v}</p>
            <p className="mt-1 text-[11px] text-ink-3">{l}</p>
          </div>
        ))}
      </div>
      <div className="mt-3">
        <div className="flex justify-between text-[11.5px]">
          <span className="font-semibold">{card.tier}</span>
          <span className="text-ink-3">{card.toNext > 0 ? `${card.toNext} pts to next level` : 'Top level'}</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-paper-2">
          <motion.div className="h-full rounded-full bg-leaf" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, ease: EASE }} />
        </div>
      </div>
      {card.rank > 0 && (
        <p className="mt-2.5 text-[12.5px] text-ink-2">
          {card.kkCode} is <b>#{card.rank}</b> of {card.leagueSize} in the Green League{card.rank > 1 && card.leader ? ` · ${card.leader} leads` : ''}.
        </p>
      )}
    </Shell>
  );
}

/* -------------------------------------------------------------- sources */

function SourcesCard({ items }: { items: { id: string; title: string; text: string }[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Shell icon={BookOpen} title="From the EcoBox knowledge base">
      <ul className="grid gap-1.5">
        {items.map((k) => (
          <li key={k.id}>
            <button type="button" className="flex w-full items-center gap-2 text-left text-[13px]" onClick={() => setOpen(open === k.id ? null : k.id)} aria-expanded={open === k.id}>
              <span className="rounded bg-paper-2 px-1.5 font-mono text-[10.5px] text-ink-2">{k.id}</span>
              <span className="font-medium">{k.title}</span>
            </button>
            {open === k.id && (
              <motion.p className="mt-1 pl-9 text-[12.5px] leading-relaxed text-ink-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                {k.text}
              </motion.p>
            )}
          </li>
        ))}
      </ul>
    </Shell>
  );
}

/* ------------------------------------------------------- confirm borrow */

function ConfirmBorrowCard({ card }: { card: Extract<ToolCard, { kind: 'confirm_borrow' }> }) {
  const { setUser } = useSession();
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);
  const confirm = async () => {
    setState('busy');
    setError(null);
    try {
      const res = await api.borrow(card.containerId, card.locId);
      setUser(res.user);
      setState('done');
    } catch (err) {
      setError(err instanceof ApiError ? `${err.message} (${err.code})` : 'Something went wrong.');
      setState('idle');
    }
  };
  return (
    <Shell icon={Package} title="Ready to borrow" badge={<span className="chip !py-0 !text-[10.5px]">Needs your OK</span>}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[16px]">{card.containerId}</p>
          <p className="text-[12.5px] text-ink-3">at {card.stallName} · due {card.dueAt} tomorrow</p>
        </div>
        {state === 'done' && (
          <motion.span className="grid h-9 w-9 place-items-center rounded-full bg-lime" initial={{ scale: 0.3 }} animate={{ scale: 1 }} transition={{ type: 'spring', bounce: 0.5 }}>
            <Check size={18} strokeWidth={3} aria-hidden="true" />
          </motion.span>
        )}
      </div>
      {state === 'done' ? (
        <p className="mt-2 text-[13px] text-leaf">Borrowed. Your 3-day window has started.</p>
      ) : (
        <>
          <label className="mt-3 flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} className="h-4 w-4 accent-[#13251b]" />
            I paid the RM{card.depositRm} deposit at the counter
          </label>
          {error && <p className="mt-2 text-[12.5px] text-chili">{error}</p>}
          <button type="button" className="btn btn-primary mt-3 !min-h-[40px] w-full !text-[13.5px]" disabled={!paid || state === 'busy'} onClick={confirm}>
            {state === 'busy' ? <Spinner /> : <Check size={15} aria-hidden="true" />} Confirm borrow
          </button>
        </>
      )}
    </Shell>
  );
}

/* ------------------------------------------------------ location request */

function LocationRequestCard({ card, actions }: { card: Extract<ToolCard, { kind: 'location_request' }>; actions: CardActions }) {
  return (
    <Shell icon={MapPin} title="Where are you?">
      <button type="button" className="btn btn-primary !min-h-[38px] !px-3.5 !text-[13px]" onClick={actions.onShareLocation} disabled={actions.locating}>
        {actions.locating ? <Spinner /> : <LocateFixed size={14} aria-hidden="true" />} Share my location
      </button>
      <p className="mt-3 text-[12px] text-ink-3">Or tap where you are:</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {card.places.map((p) => (
          <button key={p} type="button" className="chip !cursor-pointer hover:!bg-lime-2" onClick={() => actions.onPickPlace(p)}>
            {p}
          </button>
        ))}
      </div>
      <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-ink-3">
        <Clock size={11} aria-hidden="true" /> Location is used once for this answer and is not saved.
      </p>
    </Shell>
  );
}
