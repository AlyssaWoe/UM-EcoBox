import { motion } from 'motion/react';
import { Crown, ChevronDown, Navigation } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CampusMap } from '../components/CampusMap';
import { LiveMap, PROVIDER_LABEL } from '../components/maps/LiveMap';
import type { MapProvider } from '../components/maps/types';
import { LeagueChart } from '../components/LeagueChart';
import { Notice, Skeleton } from '../components/ui';
import { WalkingControls } from '../components/WalkingControls';
import { api, type College, type LeagueRow, type Stall } from '../lib/api';
import { cx } from '../lib/format';
import { directionsUrl, isNearCampus, useGeo, walkingSummary } from '../lib/geo';

const CROWN_COLOR = ['', 'text-[#b8860b]', 'text-[#8a949a]', 'text-[#a05a2c]'] as const;

export default function MapPage() {
  const geo = useGeo();
  const [stalls, setStalls] = useState<Stall[] | null>(null);
  const [colleges, setColleges] = useState<College[] | null>(null);
  const [league, setLeague] = useState<LeagueRow[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedCollege, setSelectedCollege] = useState<string | null>(null);
  const [facOpen, setFacOpen] = useState(false);
  const [view, setView] = useState<'street' | 'sketch'>('street');
  const [provider, setProvider] = useState<MapProvider>('osm');
  const [switchNote, setSwitchNote] = useState<string | null>(null);
  const near = geo.point && isNearCampus(geo.point) ? geo.point : null;
  const onProviderChange = useCallback((p: MapProvider, reason?: string) => {
    setProvider(p);
    if (reason) setSwitchNote(`${reason} Switched to ${PROVIDER_LABEL[p]}.`);
  }, []);

  const load = useCallback(() => {
    api.locations(near).then(setStalls).catch(() => setStalls((s) => s ?? []));
    api.collegeActivity().then(setColleges).catch(() => setColleges((f) => f ?? []));
    api.league().then(setLeague).catch(() => setLeague((l) => l ?? []));
  }, [near]);

  useEffect(() => {
    load();
    const id = window.setInterval(load, 30_000);
    return () => window.clearInterval(id);
  }, [load]);

  const current = stalls?.find((s) => s.locId === selected) ?? null;
  const currentCollege = colleges?.find((f) => f.code === selectedCollege) ?? null;
  const totalStock = stalls?.reduce((n, s) => n + s.stock, 0) ?? 0;

  const pickStall = (s: Stall) => {
    setSelected(s.locId);
    setSelectedCollege(null);
  };
  const pickCollege = (f: College) => {
    setSelectedCollege(f.code);
    setSelected(null);
  };
  const viewSettings = { view: { x: -80, y: -80, w: 1160, h: 1160 }, fit: 'slice' as const };

  return (
    <div className="mx-auto max-w-[1240px] px-4 pt-6 pb-24 sm:px-6 lg:pt-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-[clamp(38px,5vw,60px)] font-medium">
            <span className="num not-italic">{stalls ? totalStock : '–'}</span> boxes at <span className="italic">KK hubs.</span>
          </h1>
          <p className="mt-2 max-w-[62ch] text-[15px] text-ink-3">
            Borrow or return at any of the 11 participating KK hubs. Live stock updates every 30 seconds. KK9 and KK13 residents can use other hubs.
          </p>
        </div>
        <WalkingControls geo={geo} />
      </header>

      <div className="mt-7 grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <div className="relative isolate overflow-hidden rounded-[28px] border border-line bg-paper-2 lg:sticky lg:top-[calc(var(--header-h)+16px)] lg:h-[calc(100dvh-var(--header-h)-48px)] lg:max-h-[760px]">
          <div className="aspect-square w-full lg:aspect-auto lg:h-full">
            {!stalls ? (
              <Skeleton className="h-full w-full !rounded-none" />
            ) : view === 'street' ? (
              <LiveMap
                stalls={stalls}
                selectedId={selected}
                onSelect={pickStall}
                colleges={colleges?.filter(c => !c.hub) ?? []}
                selectedCollege={selectedCollege}
                onSelectCollege={pickCollege}
                you={near}
                labels
                onProviderChange={onProviderChange}
                sketch={
                  <CampusMap
                    {...viewSettings}
                    stalls={stalls}
                    selectedId={selected}
                    onSelect={pickStall}
                    colleges={colleges?.filter(c => !c.hub) ?? []}
                    selectedCollege={selectedCollege}
                    onSelectCollege={pickCollege}
                    you={near}
                  />
                }
              />
            ) : (
              <CampusMap
                {...viewSettings}
                stalls={stalls}
                selectedId={selected}
                onSelect={pickStall}
                colleges={colleges?.filter(c => !c.hub) ?? []}
                selectedCollege={selectedCollege}
                onSelectCollege={pickCollege}
                you={near}
              />
            )}
          </div>
          <div className="absolute top-3 left-3 z-[500] flex rounded-full bg-card/90 p-1 text-[13px] shadow-sm backdrop-blur" role="group" aria-label="Map style">
            {(['street', 'sketch'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={view === m}
                onClick={() => setView(m)}
                className={cx('h-8 rounded-full px-3 font-medium', view === m ? 'bg-ink text-paper' : 'text-ink-2')}
              >
                {m === 'street' ? (provider === 'sketch' ? 'Street map (offline)' : `Street map · ${provider === 'google' ? 'Google' : 'OSM'}`) : 'Campus sketch'}
              </button>
            ))}
          </div>
          {currentCollege && (
            <motion.div
              key={currentCollege.code}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
              className="absolute inset-x-3 bottom-3 z-[500] rounded-[20px] bg-card/95 p-4 shadow-lg backdrop-blur sm:right-auto sm:max-w-[430px]"
            >
              <div className="flex items-center gap-2">
                {currentCollege.rank >= 1 && currentCollege.rank <= 3 && (
                  <Crown size={18} className={CROWN_COLOR[currentCollege.rank]} aria-label={`Top ${currentCollege.rank} KK`} />
                )}
                <p className="truncate text-[15.5px] font-semibold">{currentCollege.short}</p>
                <span className="truncate text-[13px] text-ink-3">{currentCollege.name}</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <CollegeStat value={currentCollege.borrowed} label="borrowed" />
                <CollegeStat value={currentCollege.returned} label="returned" />
              </div>
              <p className="mt-3 text-[11.5px] leading-snug text-ink-3">
                Counts from the EcoBox records, grouped by each student&apos;s residential college. Borrow and return happen across participating KK hubs.
              </p>
            </motion.div>
          )}
          {current && !currentCollege && (
            <motion.div
              key={current.locId}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
              className="absolute inset-x-3 bottom-3 z-[500] flex items-center gap-3 rounded-[20px] bg-card/95 p-3.5 shadow-lg backdrop-blur sm:right-auto sm:max-w-[430px]"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15.5px] font-semibold">{current.name}</p>
                <p className="text-[13px] text-ink-3">
                  <span className="num">{current.stock}</span> boxes · open {current.openHours}
                  {current.walkMinutes !== undefined && <> · {walkingSummary(current)}</>}
                </p>
              </div>
              <a className="btn btn-primary !min-h-[44px] !px-4 text-[14px]" href={directionsUrl(current.lat, current.lng, near)} target="_blank" rel="noopener noreferrer">
                <Navigation size={16} aria-hidden="true" /> Directions
              </a>
            </motion.div>
          )}
        </div>

        <section className="min-w-0" aria-labelledby="colleges-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="colleges-title" className="text-[16px] font-semibold">
              Participating KK hubs
            </h2>
            <span className="chip !h-6 bg-paper-2 !px-2.5 !text-[11.5px] text-ink-2">Crowns = top 3 by activity</span>
          </div>
          {switchNote && view === 'street' && (
            <Notice tone="info" className="mt-3">
              {switchNote}
            </Notice>
          )}
          <ul id="kkCode-list" className="mt-4 grid gap-2">
            {stalls === null &&
              Array.from({ length: 4 }).map((_, i) => (
                <li key={i}>
                  <Skeleton className="h-[64px]" />
                </li>
              ))}
            {stalls?.map(h => (
              <li key={h.locId}>
                <button
                  type="button"
                  onClick={() => pickStall(h)}
                  aria-pressed={selected === h?.locId}
                  className={cx(
                    'flex w-full items-center gap-3 rounded-[18px] border p-3.5 text-left transition-colors',
                    selected === h?.locId ? 'border-[#3d2705] bg-[#fdf1d6]' : 'border-[#e8c888] bg-[#fdf8ec] hover:border-[#d3a94f]'
                  )}
                >
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[#f2b23c] text-[12px] font-bold text-[#3d2705] ring-2 ring-[#3d2705]">{h.zone}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{h.name}</span>
                    <span className="mt-0.5 flex flex-wrap gap-x-3 text-[12.5px] text-ink-3">
                      <span><span className="num">{h?.stock ?? 0}</span> boxes here</span>
                      <span>open {h?.openHours ?? ''}</span>
                      {h.walkMeters !== undefined && <span className="font-semibold text-leaf">{walkingSummary(h)}</span>}
                    </span>
                  </span>
                  <span className="chip !h-6 bg-[#3d2705] !px-2 !text-[11px] text-[#fdf1d6]">Borrow & return</span>
                </button>
              </li>
            ))}
            {colleges === null && facOpen && Array.from({ length: 5 }).map((_, i) => <li key={i}><Skeleton className="h-[58px]" /></li>)}
            {(facOpen ? (colleges ?? []) : (colleges ?? []).filter((f) => f.code === selectedCollege)).map((f) => (
              <li key={f.code}>
                <button
                  type="button"
                  onClick={() => pickCollege(f)}
                  aria-pressed={selectedCollege === f.code}
                  aria-label={`${f.name}: show borrowed and returned counts`}
                  className={cx(
                    'flex w-full items-center gap-3 rounded-[16px] border py-2.5 pr-3 pl-2.5 text-left transition-colors',
                    selectedCollege === f.code ? 'border-ink bg-card shadow-[inset_0_0_0_1px_var(--color-ink)]' : 'border-line bg-card/70 hover:border-line-strong'
                  )}
                >
                  <span className="relative grid h-8 min-w-9 flex-none place-items-center rounded-[10px] border-2 border-ink bg-paper px-2">
                    <span className="num text-[10.5px] font-bold">{f.short}</span>
                    {f.rank >= 1 && f.rank <= 3 && <Crown size={13} className={cx('absolute -top-2.5 left-1/2 -translate-x-1/2', CROWN_COLOR[f.rank])} aria-hidden="true" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink-2">{f.name}</span>
                  <span className="text-[16px] leading-none text-ink-3" aria-hidden="true">›</span>
                </button>
              </li>
            ))}
          </ul>
          {colleges !== null && colleges.length > 0 && (
            <button
              type="button"
              onClick={() => setFacOpen((v) => !v)}
              aria-expanded={facOpen}
              aria-controls="kkCode-list"
              className="mt-2 flex w-full items-center justify-between gap-3 rounded-[16px] border border-line bg-card/70 px-3.5 py-2.5 text-left text-[13px] font-medium text-ink-2 transition-colors hover:border-line-strong"
            >
              <span>{facOpen ? 'Hide the KK list' : `Show all ${colleges.length} colleges`}</span>
              <ChevronDown size={16} className={cx('transition-transform', facOpen && 'rotate-180')} aria-hidden="true" />
            </button>
          )}
          <p className="mt-3 text-[12.5px] leading-relaxed text-ink-3">
            Counts come from the EcoBox records, grouped by each student&apos;s residential college and only shown when you tap a KK. KK9 and KK13 have no hubs. Available stock changes with borrowing and returns. Tap Directions on the hub for turn-by-turn walking in Google Maps.
          </p>

          <League league={league} />
        </section>
      </div>
    </div>
  );
}

function CollegeStat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-[14px] bg-paper-2 px-3 py-2">
      <span className="num block text-[24px] leading-none font-medium">{value}</span>
      <span className="mt-1 block text-[11px] tracking-wide text-ink-3 uppercase">{label}</span>
    </div>
  );
}

function League({ league }: { league: LeagueRow[] | null }) {
  return (
    <section id="league" className="mt-8" aria-label="College Green League">
      <LeagueChart league={league} className="card p-6 sm:p-8" />
    </section>
  );
}
