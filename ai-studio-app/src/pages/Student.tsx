import { CalendarActions } from '../components/CalendarActions';
import { HubPicker } from '../components/HubPicker';
import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { ArrowRight, Check, Leaf, Mail, MapPin, MessageCircle, Navigation, Phone, RotateCcw, ShieldAlert, Trophy } from 'lucide-react';
import { WalkingControls } from '../components/WalkingControls';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { FloatingEcoChat } from '../components/agent/FloatingEcoChat';
import { EcoStats } from '../components/EcoStats';
import { PhotoCapture, type CapturedPhoto } from '../components/PhotoCapture';
import { ErrorNotice, Notice, Sheet, Skeleton, Spinner } from '../components/ui';
import { api, ApiError, type BorrowRecord, type Stall, type User } from '../lib/api';
import { clock, cx, firstName, grams, timeOf, useNow, whatsappUrl, whenOf } from '../lib/format';
import { directionsUrl, isNearCampus, useGeo } from '../lib/geo';
import { useSession } from '../lib/session';
import { loadProfile, savedCompactView } from '../lib/profile';

export default function StudentPage() {
  const { user, setUser, config } = useSession();
  const geo = useGeo();
  const [stalls, setStalls] = useState<Stall[] | null>(null);
  const [hubId, setHubId] = useState('');
  const [compact, setCompact] = useState(() => savedCompactView(user?.userId));
  const selectedHub = stalls?.find(h => h.locId === hubId) ?? stalls?.[0] ?? null;
  const [sheet, setSheet] = useState<'borrow' | 'return' | null>(null);
  const near = geo.point && isNearCampus(geo.point) ? geo.point : null;

  const loadStalls = useCallback(() => {
    api.locations(near).then(setStalls).catch(() => setStalls((s) => s ?? []));
  }, [near]);

  useEffect(() => {
    const updateCompact = () => setCompact(savedCompactView(user?.userId));
    updateCompact();
    if (user) loadProfile(user).then(updateCompact).catch(() => { /* Existing display remains usable while offline. */ });
    window.addEventListener('ecobox-profile-updated', updateCompact);
    window.addEventListener('storage', updateCompact);
    return () => { window.removeEventListener('ecobox-profile-updated', updateCompact); window.removeEventListener('storage', updateCompact); };
  }, [user?.userId]);

  useEffect(() => {
    loadStalls();
    const id = window.setInterval(loadStalls, 30_000);
    return () => window.clearInterval(id);
  }, [loadStalls]);

  if (!user) return null;
  if (user.status === 'BLOCKED') return <BlockedScreen user={user} phone={user.picPhone ?? config?.picPhone} />;
  const rules = config?.rules;

  const afterAction = (u: User) => {
    setUser(u);
    loadStalls();
  };

  return (
    <div className={cx('mx-auto max-w-[1240px] px-4 pt-6 pb-24 sm:px-6 lg:pt-10', compact && 'ecobox-compact')}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{user.kkCode}</p>
          <h1 className="display mt-2 text-[clamp(38px,5vw,58px)] font-medium">
            {greeting()}, <span className="italic">{firstName(user.name)}</span>.
          </h1>
        </div>
      </header>

      {config?.externalServicesMode === 'mock' && <div className="mt-6"><Notice title={config.photoCheckMode === 'gemini' ? 'Demo data with real photo checking' : 'Local mock services'}>{config.photoCheckMode === 'gemini' ? 'Accounts, borrowing and email notifications use demo data. Return photos are checked by Gemini.' : 'Borrowing emails are saved locally instead of sent. Photo checks use a mock response; Gemini has not verified the image.'}</Notice></div>}
      {user.kkCode === 'UNASSIGNED' && <div className="mt-6"><Notice title="Choose your residential college">Your earlier account has been preserved. <Link to="/profile" className="underline">Select your KK in Profile</Link> before borrowing.</Notice></div>}
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="contents lg:grid lg:min-w-0 lg:grid-cols-[minmax(0,1fr)] lg:content-start lg:gap-5">
          <HubPicker hubs={stalls ?? []} value={selectedHub?.locId ?? ''} onChange={setHubId}>
            <WalkingControls geo={geo} embedded />
          </HubPicker>
          <div className="order-3 grid min-w-0 gap-5 lg:order-none">
            <ImpactCard user={user} tiers={config?.tiers ?? []} />
            <EcoStats user={user} />
          </div>
        </div>
        <div className="order-2 grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5 lg:order-none">
          <PassCard user={user} hub={selectedHub} onBorrow={() => setSheet('borrow')} onReturn={() => setSheet('return')} />
          {user.openRecord && <CalendarActions record={user.openRecord} />}
          <HistoryCard history={user.history ?? []} />
        </div>
      </div>

      <FloatingEcoChat user={user} geo={geo} />

      <BorrowSheet
        open={sheet === 'borrow'}
        onClose={() => setSheet(null)}
        hub={selectedHub}
        depositRm={rules?.depositRm ?? 5}
        borrowHours={rules?.borrowHours ?? 72}
        onDone={afterAction}
      />
      <ReturnSheet
        open={sheet === 'return'}
        onClose={() => setSheet(null)}
        hub={selectedHub}
        record={user.openRecord ?? null}
        onDone={afterAction}
      />
    </div>
  );
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Morning';
  if (h < 18) return 'Afternoon';
  return 'Evening';
}

/* ------------------------------------------------------------------ pass */

function PassCard({ user, hub, onBorrow, onReturn }: { user: User; hub: Stall | null; onBorrow: () => void; onReturn: () => void }) {
  if (user.openRecord) return <HoldingPass record={user.openRecord} hub={hub} onReturn={onReturn} />;
  return <IdlePass hub={hub} onBorrow={onBorrow} canBorrow={user.kkCode !== 'UNASSIGNED'} />;
}

function IdlePass({ hub, onBorrow, canBorrow }: { hub: Stall | null; onBorrow: () => void; canBorrow: boolean }) {
  const hasStock = (hub?.stock ?? 0) > 0 && canBorrow;
  return (
    <section className="card relative overflow-hidden p-6 sm:p-8" aria-labelledby="pass-title">
      <div className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-lime/40 blur-3xl" aria-hidden="true" />
      <p className="eyebrow">Ready when you are</p>
      <h2 id="pass-title" className="display mt-3 text-[clamp(34px,4.4vw,48px)] font-medium">
        No box with you.
      </h2>
      {hub === null ? (
        <Skeleton className="mt-5 h-16" />
      ) : hasStock ? (
        <div className="mt-5 flex items-center gap-4 rounded-2xl bg-paper-2 p-4">
          <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[#f2b23c] text-[#3d2705] ring-2 ring-[#3d2705]">
            <MapPin size={19} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] text-ink-3">Borrow across participating KK hubs</p>
            <p className="truncate text-[16px] font-semibold">{hub.name}</p>
            <p className="text-[13px] text-ink-3">
              {hub.walkMinutes !== undefined && <>{hub.walkMinutes} min walk · </>}
              <span className="num">{hub.stock}</span> boxes · {hub.openHours}
            </p>
          </div>
          <a className="btn btn-ghost !min-h-[40px] !px-3 text-[13px]" href={directionsUrl(hub.lat, hub.lng)} target="_blank" rel="noopener noreferrer">
            <Navigation size={15} aria-hidden="true" /> Go
          </a>
        </div>
      ) : (
        <Notice tone="warn" className="mt-5">
          No boxes are available at this hub right now. Choose another participating KK hub or check again later.
        </Notice>
      )}
      <ol className="mt-6 grid gap-2 text-[14px] text-ink-2 sm:grid-cols-3">
        {['Ask the participating KK counter for an EcoBox', 'Pay the deposit at the counter', 'Type the code on the lid'].map((t, i) => (
          <li key={t} className="flex items-start gap-2.5">
            <span className="num grid h-6 w-6 flex-none place-items-center rounded-full border border-line-strong text-[12px]">{i + 1}</span>
            {t}
          </li>
        ))}
      </ol>
      <div className="mt-7 flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" onClick={onBorrow}>
          Borrow a box <ArrowRight size={17} aria-hidden="true" />
        </button>
        <Link to="/map" className="btn btn-ghost">
          See the campus map
        </Link>
      </div>
    </section>
  );
}

function HoldingPass({ record, hub, onReturn }: { record: BorrowRecord; hub: Stall | null; onReturn: () => void }) {
  const now = useNow(1000);
  const left = record.dueTime - now;
  const late = left <= 0;
  const elapsedH = (now - record.borrowTime) / 3600;
  const totalH = (record.blockTime - record.borrowTime) / 3600;
  const dueH = (record.dueTime - record.borrowTime) / 3600;

  return (
    <section
      className={cx('relative overflow-hidden rounded-[28px] p-6 text-paper sm:p-8', late ? 'bg-[#3a1209]' : 'bg-night')}
      aria-labelledby="pass-title"
    >
      <div className="pointer-events-none absolute inset-0 opacity-60 dot-grid [filter:invert(1)]" aria-hidden="true" />
      <div className="relative">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow !text-paper/60">You're holding</p>
          <span className={cx('chip', late ? 'bg-chili text-paper' : 'bg-lime text-ink')}>
            <span className={cx('h-1.5 w-1.5 rounded-full', late ? 'bg-paper' : 'bg-leaf')} aria-hidden="true" />
            {late ? 'Late: no points' : 'On time'}
          </span>
        </div>
        <h2 id="pass-title" className="mt-3 inline-flex items-center rounded-2xl border-2 border-lime/80 px-4 py-1.5 font-mono text-[28px] font-medium tracking-tight text-lime">
          {record.containerId}
        </h2>
        <p className="mt-3 text-[14px] text-paper/70">
          From {record.borrowLocName} · {whenOf(record.borrowTime)}
        </p>

        <div className="mt-7">
          <p className="num text-[clamp(52px,9vw,84px)] leading-none font-medium" aria-live="off">
            {late ? clock(record.blockTime - now) : clock(left)}
          </p>
          <p className="mt-2 text-[15px] text-paper/80">
            {late ? (
              <>Return now. Borrowing locks at {whenOf(record.blockTime)}.</>
            ) : (
              <>
                left to return across participating KK hubs · due {whenOf(record.dueTime)}
              </>
            )}
          </p>
        </div>

        {/* 0h — due — block timeline */}
        <div className="mt-6" aria-hidden="true">
          <div className="relative h-2.5 rounded-full bg-paper/15">
            <div
              className={cx('absolute inset-y-0 left-0 rounded-full', late ? 'bg-chili' : 'bg-lime')}
              style={{ width: `${Math.min(100, (elapsedH / totalH) * 100)}%` }}
            />
            <div className="absolute top-1/2 h-5 w-0.5 -translate-y-1/2 bg-paper" style={{ left: `${(dueH / totalH) * 100}%` }} />
          </div>
          <div className="mt-2 flex justify-between font-mono text-[11px] text-paper/55">
            <span>Borrowed</span>
            <span>Due · day {Math.round(dueH / 24)}</span>
            <span>Blocked · day {Math.round(totalH / 24)}</span>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap gap-3">
          <button type="button" className="btn btn-lime" onClick={onReturn}>
            <RotateCcw size={17} aria-hidden="true" /> Return it now
          </button>
          {hub && (
            <a
              className="btn !text-paper shadow-[inset_0_0_0_1.5px_rgb(244_241_234/0.35)] hover:shadow-[inset_0_0_0_1.5px_rgb(244_241_234/0.8)]"
              href={directionsUrl(hub.lat, hub.lng)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Navigation size={16} aria-hidden="true" />
              <span className="max-w-[46vw] truncate sm:max-w-none">{hub.name}</span>
              {hub.walkMinutes !== undefined && <span className="text-paper/60">· {hub.walkMinutes} min</span>}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

function BlockedScreen({ user, phone }: { user: User; phone?: string }) {
  const record = user.openRecord;
  const lateDays = record ? Math.max(1, Math.ceil((Math.floor(Date.now() / 1000) - record.dueTime) / 86_400)) : 0;
  const subject = `Suspended borrowing - ${user.name} (${user.userId})`;
  const draft = `Hi EcoBox administrator,\n\nMy borrowing access is suspended for an overdue container.\n\nName: ${user.name}\nStudent ID: ${user.userId}\nEmail: ${user.email}\n${
    record
      ? `Container: ${record.containerId}\nBorrowed from: ${record.borrowLocName}\nWas due: ${whenOf(record.dueTime)}\nSuspended on: ${whenOf(record.blockTime)}\n`
      : ''
  }\nI have returned the container and would like my access restored. Thank you.`;
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState(draft);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<'idle' | 'sent' | 'failed'>('idle');
  const mailto = `mailto:admin@um.edu.my?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const waText = `Hi EcoBox PIC, I'm ${user.name} (${user.email}). My borrowing is suspended for an overdue box and I'd like to return it.`;

  const sendMail = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    setStatus('idle');
    try {
      const response = await fetch('/api/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: 'admin@um.edu.my', subject, text: body }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean };
      setStatus(response.ok && data.ok ? 'sent' : 'failed');
    } catch {
      setStatus('failed');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-140px)] max-w-[920px] items-center px-4 py-10 sm:px-6">
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="card w-full overflow-hidden"
        aria-labelledby="blocked-title"
      >
        <div className="h-1.5 bg-chili" />
        <div className="p-6 sm:p-10">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-chili-soft text-chili">
              <ShieldAlert size={24} aria-hidden="true" />
            </span>
            <div>
              <p className="eyebrow !text-[#8a2a16]">Account suspended</p>
              <h1 id="blocked-title" className="display mt-2 text-[clamp(32px,4.6vw,46px)] font-medium">
                Borrowing is paused.
              </h1>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-chili/25 bg-chili-soft/70 p-5 sm:p-6">
            <p className="text-[15px] leading-relaxed text-[#5c1c0e] sm:text-[16px]">
              You have not returned your borrowed container within the allowed period. Your access to the borrowing system has been
              temporarily suspended.
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-[#5c1c0e] sm:text-[16px]">
              To regain access, please return the container and contact the administrator for assistance.
            </p>
            <p className="mt-3 text-[15px] font-semibold text-[#4a140a]">Thank you for your cooperation!</p>
          </div>

          {record && (
            <dl className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-paper/60 px-4 py-3">
                <dt className="text-[12px] tracking-[0.08em] text-ink-3 uppercase">Container</dt>
                <dd className="mt-1 font-mono text-[15px] font-semibold">{record.containerId}</dd>
              </div>
              <div className="rounded-xl border border-line bg-paper/60 px-4 py-3">
                <dt className="text-[12px] tracking-[0.08em] text-ink-3 uppercase">Borrowed from</dt>
                <dd className="mt-1 text-[15px] font-medium">{record.borrowLocName}</dd>
              </div>
              <div className="rounded-xl border border-line bg-paper/60 px-4 py-3">
                <dt className="text-[12px] tracking-[0.08em] text-ink-3 uppercase">Was due</dt>
                <dd className="mt-1 text-[15px] font-medium">
                  {whenOf(record.dueTime)} <span className="text-chili">· {lateDays} days late</span>
                </dd>
              </div>
              <div className="rounded-xl border border-line bg-paper/60 px-4 py-3">
                <dt className="text-[12px] tracking-[0.08em] text-ink-3 uppercase">Suspended on</dt>
                <dd className="mt-1 text-[15px] font-medium">{whenOf(record.blockTime)}</dd>
              </div>
            </dl>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary" onClick={() => {
                setStatus('idle');
                setOpen(true);
              }}>
              <Mail size={16} aria-hidden="true" /> Email the administrator
            </button>
            {phone && (
              <>
                <a className="btn btn-ghost" href={`tel:${phone}`}>
                  <Phone size={16} aria-hidden="true" /> Call {phone}
                </a>
                <a className="btn btn-ghost" href={whatsappUrl(phone, waText)} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={16} aria-hidden="true" /> WhatsApp
                </a>
              </>
            )}
          </div>

          <p className="mt-5 text-[13px] text-ink-3">
            Return the container to a participating KK hub and ask the committee to record the return. Access unlocks once it is confirmed.
          </p>
        </div>
      </motion.section>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        locked={sending}
        title="Email the administrator"
        subtitle="Sent from the EcoBox mailbox to the programme administrator."
      >
        <form className="grid gap-4" onSubmit={sendMail}>
          <div>
            <p className="eyebrow">To</p>
            <p className="mt-1 rounded-xl bg-paper-2 px-3 py-2 text-[14px]">admin@um.edu.my</p>
          </div>
          <label className="block">
            <span className="eyebrow">Message</span>
            <textarea
              className="mt-1 min-h-[180px] w-full resize-y rounded-2xl border border-line bg-paper-2 p-3 text-[14px] leading-relaxed"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              required
            />
          </label>
          {status === 'sent' && (
            <Notice tone="success" title="Message sent">
              The administrator has your message and can unblock you once the box is back.
            </Notice>
          )}
          {status === 'failed' && (
            <Notice tone="warn" title="Could not send from here">
              Your message is ready — open it in your mail app and press send there instead.
            </Notice>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="submit" className="btn btn-primary" disabled={sending || status === 'sent'}>
              {sending ? <Spinner className="text-paper" /> : <Mail size={16} aria-hidden="true" />}
              {sending ? 'Sending…' : 'Send message'}
            </button>
            <a className="btn btn-ghost" href={mailto}>
              Open in mail app
            </a>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              {status === 'sent' ? 'Done' : 'Cancel'}
            </button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}

/* ---------------------------------------------------------------- impact */

function ImpactCard({ user, tiers }: { user: User; tiers: { name: string; points: number }[] }) {
  const points = user.points ?? 0;
  const tierIndex = user.tierIndex ?? 0;
  const current = tiers[tierIndex];
  const next = tiers[tierIndex + 1];
  const progress = next && current ? (points - current.points) / (next.points - current.points) : 1;
  return (
    <section className="card !border-white/10 !bg-[#153e2c] p-6 text-paper sm:p-8" aria-labelledby="impact-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="impact-title" className="text-[16px] font-semibold">
          Your impact
        </h2>
        <span className="chip bg-lime-2 text-ink">
          <Leaf size={14} aria-hidden="true" /> {user.tier}
        </span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
        <ImpactNumber label="Plastic avoided" value={user.plasticG ?? 0} format={grams} />
        <ImpactNumber label="Boxes reused" value={user.cycles ?? 0} />
        <ImpactNumber label="On-time streak" value={user.streak ?? 0} />
        <ImpactNumber label="Points" value={points} />
      </div>
      <div className="mt-7">
        <div className="flex justify-between text-[13px]">
          <span className="font-medium">{current?.name ?? user.tier}</span>
          <span className="text-paper/75">{next ? `${user.pointsToNextTier} points to ${next.name}` : 'Top level reached'}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
          <motion.div
            className="h-full rounded-full bg-lime"
            initial={{ width: 0 }}
            animate={{ width: `${Math.max(4, Math.min(100, progress * 100))}%` }}
            transition={{ type: 'spring', bounce: 0, duration: 1 }}
          />
        </div>
      </div>
      {user.kkRank ? (
        <Link to="/map#league" className="mt-6 flex items-center gap-3 rounded-2xl bg-white/10 p-4 text-paper hover:bg-white/15 focus-visible:outline-lime">
          <Trophy size={18} className="text-lime" aria-hidden="true" />
          <span className="text-[14px]">
            <b>{user.kkCode}</b> is <b className="num">#{user.kkRank}</b> in the Green League
          </span>
          <ArrowRight size={16} className="ml-auto text-paper/75" aria-hidden="true" />
        </Link>
      ) : null}
    </section>
  );
}

function ImpactNumber({ label, value, format }: { label: string; value: number; format?: (n: number) => string }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => (format ? format(Math.round(v)) : String(Math.round(v))));
  useEffect(() => {
    const controls = animate(mv, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1] });
    return () => controls.stop();
  }, [mv, value]);
  return (
    <div>
      <p className="eyebrow !text-paper/75">{label}</p>
      <motion.p className="num mt-1.5 text-[28px] leading-none font-medium text-lime">{text}</motion.p>
    </div>
  );
}

/* --------------------------------------------------------------- history */

function HistoryCard({ history }: { history: BorrowRecord[] }) {
  const shown = history.slice(0, 6);
  const shortDay = new Intl.DateTimeFormat('en-MY', { day: 'numeric', month: 'short' });
  const stamp = (at: number) => `${shortDay.format(new Date(at * 1000))}, ${timeOf(at)}`;
  return (
    <section className="card p-6" aria-labelledby="history-title">
      <h2 id="history-title" className="text-[16px] font-semibold">
        Recent boxes
      </h2>
      {shown.length === 0 ? (
        <p className="mt-3 text-[14px] text-ink-3">Your finished borrows will show up here.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {shown.map((r) => (
            <li key={r.recordId} className="flex items-baseline justify-between gap-3 py-2.5">
              <span className="num text-[13px] font-semibold">{r.containerId}</span>
              <span className="num text-[12.5px] text-ink-2">
                {stamp(r.borrowTime)} <span className="text-ink-3">→</span> {r.returnTime ? stamp(r.returnTime) : '—'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- borrow */

function BorrowSheet({
  open,
  onClose,
  hub,
  depositRm,
  borrowHours,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  hub: Stall | null;
  depositRm: number;
  borrowHours: number;
  onDone: (u: User) => void;
}) {
  const { config } = useSession();
  const [code, setCode] = useState('');
  const [paid, setPaid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState<BorrowRecord | null>(null);
  const locId = hub?.locId ?? '';

  useEffect(() => {
    if (open) {
      setCode('');
      setPaid(false);
      setError(null);
      setDone(null);
    }
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.borrow(code, locId);
      setDone(res.record);
      onDone(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('ERROR', 'Something went wrong.', 0));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      locked={busy}
      title={done ? 'Enjoy your lunch.' : 'Borrow a box'}
      subtitle={done ? undefined : `Free for ${Math.round(borrowHours / 24)} days. Borrow and return at any participating KK hub.`}
    >
      {done ? (
        <div className="pb-2">
          <SuccessBurst />
          <p className="mt-4 text-center font-mono text-[26px] text-ink">{done.containerId}</p>
          <p className="mt-2 text-center text-[15px] text-ink-2">
            Return by <b>{whenOf(done.dueTime)}</b> at any participating KK hub for +10 points.
          </p>
          <div className="mt-5"><CalendarActions record={done} /></div>
          <p className="mt-3 text-center text-[14px] text-ink-3">{config?.externalServicesMode === 'mock' ? 'Mock confirmation email saved locally; nothing is sent.' : 'Your borrowing confirmation email is queued automatically.'}</p>
          <button type="button" className="btn btn-primary mt-7 w-full" onClick={onClose}>
            Got it
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-6">
          <HubCard hub={hub} label="Borrowing at" />
          <div>
            <label htmlFor="box-code" className="eyebrow mb-2.5 block">
              Code on the lid
            </label>
            <div className="flex items-center rounded-2xl border-[1.5px] border-line-strong bg-card focus-within:border-ink focus-within:shadow-[0_0_0_4px_rgb(213_240_106/0.55)]">

              <input
                id="box-code"
                data-autofocus
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24))}
                inputMode="text"
                autoComplete="off"
                placeholder="KK1-01"
                aria-describedby="box-code-hint"
                className="h-14 w-full rounded-2xl bg-transparent px-1 font-mono text-[22px] tracking-wider outline-none"
              />
            </div>
            <p id="box-code-hint" className="mt-1.5 text-[12.5px] text-ink-3">
              Enter the complete KK code on the lid, e.g. KK1-01.
            </p>
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-paper-2 p-4 text-[14px] leading-snug">
            <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} className="mt-0.5 h-5 w-5 flex-none accent-[#13251b]" />
            <span>
              I paid the <b>RM{depositRm} deposit</b> at the selected KK counter. I'll get it back when I return the box.
            </span>
          </label>
          <ErrorNotice error={error} />
          <button type="submit" className="btn btn-primary w-full" disabled={busy || !code.trim() || !paid || !hub}>
            {busy ? <Spinner /> : <Check size={18} aria-hidden="true" />} Start my {Math.round(borrowHours / 24)}-day window
          </button>
        </form>
      )}
    </Sheet>
  );
}

/* ---------------------------------------------------------------- return */

function ReturnSheet({
  open,
  onClose,
  hub,
  record,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  hub: Stall | null;
  record: BorrowRecord | null;
  onDone: (u: User) => void;
}) {
  const { config } = useSession();
  const [photo, setPhoto] = useState<CapturedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<{ points: number; onTime: boolean; user: User } | null>(null);
  const [detection, setDetection] = useState<'Yes' | 'No' | null>(null);
  const locId = hub?.locId ?? '';
  const updatePhoto = useCallback((value: CapturedPhoto | null) => {
    setPhoto(value); setDetection(null); setError(null);
  }, []);

  useEffect(() => {
    if (open) {
      setPhoto(null);
      setError(null);
      setResult(null);
      setDetection(null);
    }
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!photo) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.returnBox(locId, photo.hash, photo.dataUrl);
      if (res.verification?.mode === 'gemini') setDetection(res.verification.containsContainer ? 'Yes' : 'No');
      setResult({ points: res.pointsEarned, onTime: res.onTime, user: res.user });
      onDone(res.user);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NO_CONTAINER') {
        setDetection('No'); setError(null);
        return;
      }
      setError(err instanceof ApiError ? err : new ApiError('ERROR', 'Something went wrong.', 0));
    } finally {
      setBusy(false);
    }
  };

  const title = result ? (result.onTime ? 'Back in the loop.' : 'Returned. Thank you.') : 'Return your box';

  return (
    <Sheet open={open} onClose={onClose} locked={busy} title={title} subtitle={result ? undefined : record ? `${record.containerId} · return to any participating KK counter` : undefined}>
      {detection && <Notice title="Container detected?" className="mb-4"><span role="status" className="font-semibold">{detection}</span></Notice>}
      {result ? (
        <ReturnSuccess points={result.points} onTime={result.onTime} user={result.user} onClose={onClose} />
      ) : !record ? (
        <Notice>You aren't holding a box right now.</Notice>
      ) : (
        <form onSubmit={submit} className="grid gap-6">
          <HubCard hub={hub} label="Returning at" />
          <div>
            <p className="eyebrow mb-2.5">Live photo of the box</p>
            {config?.externalServicesMode === 'mock' && config.photoCheckMode !== 'gemini' && <p className="mb-3 rounded-xl bg-amber-soft p-3 text-[14px] text-ink">Mock photo check: no AI recognition is performed in this local mode.</p>}
            <PhotoCapture value={photo} onChange={updatePhoto} />
            <p className="mt-2 text-[12.5px] text-ink-3">Keep a food container clearly in frame. Gemini checks for a container, and the committee can review the return photo.</p>
          </div>
          <ErrorNotice error={error} />
          <button type="submit" className="btn btn-primary w-full" disabled={busy || !photo}>
            {busy ? <Spinner /> : <Check size={18} aria-hidden="true" />} {busy ? 'Checking photo…' : 'Confirm return'}
          </button>
          <p className="-mt-3 text-center text-[12.5px] text-ink-3">Collect your deposit at the counter.</p>
        </form>
      )}
    </Sheet>
  );
}

/** The selected participating hub for this borrow or return. */
function HubCard({ hub, label }: { hub: Stall | null; label: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#e8c888] bg-[#fdf8ec] p-4">
      <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-[#f2b23c] text-[11px] font-bold text-[#3d2705] ring-2 ring-[#3d2705]">{hub?.zone ?? 'KK'}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">{label}</p>
        <p className="truncate text-[15px] font-semibold">{hub?.name ?? 'Choose a participating hub'}</p>
        <p className="text-[12.5px] text-ink-3">{hub ? <><span className="num">{hub.stock}</span> boxes · {hub.openHours}</> : 'Open 07:30–21:30, Monday to Friday'}</p>
      </div>
    </div>
  );
}

function ReturnSuccess({ points, onTime, user, onClose }: { points: number; onTime: boolean; user: User; onClose: () => void }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => `+${Math.round(v)}`);
  useEffect(() => {
    const c = animate(mv, points, { duration: 0.9, delay: 0.25, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [mv, points]);
  const facts = useMemo(
    () => [
      { label: 'Plastic avoided, all time', value: grams(user.plasticG ?? 0) },
      { label: 'On-time streak', value: String(user.streak ?? 0) },
      { label: 'Level', value: user.tier ?? '' },
    ],
    [user]
  );
  return (
    <div className="pb-2 text-center">
      <SuccessBurst />
      {onTime ? (
        <>
          <motion.p className="num mt-4 text-[64px] leading-none font-medium text-leaf">{text}</motion.p>
          <p className="mt-1 text-[15px] text-ink-2">points · and one less box in the bin</p>
        </>
      ) : (
        <p className="mt-4 text-[15px] text-ink-2">It was past the 3-day window, so no points this time. Your account is in good standing.</p>
      )}
      <dl className="mt-6 grid grid-cols-3 gap-2 rounded-2xl bg-paper-2 p-4 text-left">
        {facts.map((f) => (
          <div key={f.label}>
            <dt className="text-[11.5px] text-ink-3">{f.label}</dt>
            <dd className="num mt-1 text-[17px] font-medium">{f.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-[13px] text-ink-3">Returned at {timeOf(Math.floor(Date.now() / 1000))} · collect your deposit at the counter.</p>
      <button type="button" className="btn btn-primary mt-6 w-full" onClick={onClose}>
        Done
      </button>
    </div>
  );
}

/** A small celebratory burst: lime ring + leaf, purely decorative. */
function SuccessBurst() {
  return (
    <div className="relative mx-auto mt-2 grid h-24 w-24 place-items-center" aria-hidden="true">
      <motion.span
        className="absolute inset-0 rounded-full border-[3px] border-lime"
        initial={{ scale: 0.4, opacity: 1 }}
        animate={{ scale: 1.5, opacity: 0 }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      />
      {Array.from({ length: 8 }).map((_, i) => (
        <motion.span
          key={i}
          className="absolute h-2 w-2 rounded-full bg-leaf"
          initial={{ x: 0, y: 0, opacity: 1 }}
          animate={{ x: Math.cos((i / 8) * Math.PI * 2) * 54, y: Math.sin((i / 8) * Math.PI * 2) * 54, opacity: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.05 }}
        />
      ))}
      <motion.span
        className="grid h-20 w-20 place-items-center rounded-full bg-lime text-ink"
        initial={{ scale: 0.3 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', bounce: 0.45, duration: 0.6 }}
      >
        <Check size={36} strokeWidth={2.6} />
      </motion.span>
    </div>
  );
}
