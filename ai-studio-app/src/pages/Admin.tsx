import { HubStockEditor } from '../components/HubStockEditor';
import { motion } from 'motion/react';
import { Camera, CheckCircle2, Download, FileText, RefreshCw, ShieldAlert, Sparkles, Timer } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { EsgReport } from '../components/EsgReport';
import { RemindersPanel } from '../components/RemindersPanel';
import { ErrorNotice, Notice, Sheet, Skeleton, Spinner, Stat } from '../components/ui';
import { api, ApiError, returnPhotoUrl, type AdminOverview, type EsgReportData, type ReturnPhoto, type StudentSummary, type Stall } from '../lib/api';
import { cx, duration, grams, whenOf } from '../lib/format';
import { useSession } from '../lib/session';

export default function AdminPage() {
  const { user } = useSession();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [sweeping, setSweeping] = useState(false);
  const [confirm, setConfirm] = useState<StudentSummary | null>(null);
  const [report, setReport] = useState<EsgReportData | null>(null);
  const [reportBusy, setReportBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api.adminOverview());
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err : null);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(load, 30_000);
    return () => window.clearInterval(id);
  }, [load]);

  const sweep = async () => {
    setSweeping(true);
    try {
      const res = await api.sweep();
      setFlash(res.blocked === 0 ? 'Overdue check done. No new accounts needed blocking.' : `Overdue check done. ${res.blocked} account(s) blocked.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err : null);
    } finally {
      setSweeping(false);
    }
  };

  const exportReport = async () => {
    setReportBusy(true);
    try {
      setReport(await api.esgReport());
    } catch (err) {
      setError(err instanceof ApiError ? err : null);
    } finally {
      setReportBusy(false);
    }
  };

  const overdue = data?.stats.boxesOverdue ?? data?.open.filter((o) => Date.now() / 1000 > o.record.dueTime).length ?? 0;
  const denied = error?.code === 'FORBIDDEN' || error?.code === 'UNAUTHENTICATED';

  if (denied) {
    return (
      <div className="mx-auto max-w-[1240px] px-4 pt-6 pb-24 sm:px-6 lg:pt-10">
        <header>
          <p className="eyebrow">Committee PIC · Recycle Club PIC</p>
          <h1 className="display mt-2 text-[clamp(38px,5vw,58px)] font-medium">
            Committee <span className="italic">console</span>
          </h1>
        </header>
        <section className="card mt-7 max-w-[720px] p-6" aria-labelledby="signin-title">
          <div className="flex items-center gap-2.5">
            <ShieldAlert size={18} className="text-chili" aria-hidden="true" />
            <h2 id="signin-title" className="text-[16px] font-semibold">
              Committee sign-in required
            </h2>
          </div>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
            This console only works for the committee account. {user ? `You are signed in as ${user.name}.` : 'Your session has ended.'}{' '}
            Sign in with the PIC account to run the overdue check, send reminders or open the ESG report.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link className="btn btn-primary" to="/login?next=%2Fadmin">
              Sign in as committee
            </Link>
            {user && (
              <Link className="btn btn-ghost" to={user.homePath}>
                Back to my page
              </Link>
            )}
          </div>
          <p className="mt-4 font-mono text-[12px] text-ink-3">{error?.message}</p>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1240px] px-4 pt-6 pb-24 sm:px-6 lg:pt-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{user?.adminRole ?? 'Committee'} · {user?.name}</p>
          <h1 className="display mt-2 text-[clamp(38px,5vw,58px)] font-medium">
            Committee <span className="italic">console</span>
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost" onClick={sweep} disabled={sweeping}>
            {sweeping ? <Spinner /> : <Timer size={17} aria-hidden="true" />} Run overdue check
          </button>
          <button type="button" className="btn btn-primary" onClick={exportReport} disabled={reportBusy}>
            {reportBusy ? <Spinner /> : <FileText size={17} aria-hidden="true" />} ESG report
          </button>
        </div>
      </header>

      {flash && (
        <Notice tone="success" className="mt-5">
          {flash}
        </Notice>
      )}
      <ErrorNotice error={error} className="mt-5" />

      <section className="card mt-7 grid grid-cols-2 gap-6 p-6 sm:grid-cols-3 lg:grid-cols-6" aria-label="Programme numbers">
        {data ? (
          <>
            <Stat label="Boxes out" value={data.stats.boxesOut} hint={`of ${data.stats.boxesTotal} boxes`} />
            <Stat label="Overdue now" value={<span className={cx(overdue > 0 && 'text-chili')}>{overdue}</span>} hint="past 3 days" />
            <Stat label="Blocked" value={<span className={cx(data.stats.blocked > 0 && 'text-chili')}>{data.stats.blocked}</span>} hint="need PIC" />
            <Stat label="At the hub" value={data.stats.stockAtStalls} hint="All participating KK hubs" />
            <Stat label="Plastic avoided" value={grams(data.stats.plasticG)} hint={`${data.stats.cycles} cycles`} />
            <Stat label="On-time rate" value={`${data.stats.onTimeRate}%`} hint={`${data.stats.students} students`} />
          </>
        ) : (
          Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16" />)
        )}
      </section>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5">
          <section className="card p-6" aria-labelledby="blocked-title">
            <div className="flex items-center gap-2.5">
              <ShieldAlert size={18} className="text-chili" aria-hidden="true" />
              <h2 id="blocked-title" className="text-[16px] font-semibold">
                Waiting for the PIC
              </h2>
            </div>
            <p className="mt-1 text-[13px] text-ink-3">Accounts blocked on day 10. Unblock only after the box is in your hands.</p>
            {!data ? (
              <Skeleton className="mt-4 h-20" />
            ) : data.blocked.length === 0 ? (
              <p className="mt-4 flex items-center gap-2 text-[14px] text-ink-2">
                <CheckCircle2 size={17} className="text-leaf" aria-hidden="true" /> Nobody is blocked. Nice.
              </p>
            ) : (
              <ul className="mt-4 grid gap-2.5">
                {data.blocked.map(({ student, record }) => (
                  <li key={student.userId} className="flex flex-wrap items-center gap-3 rounded-2xl border border-chili/25 bg-chili-soft/60 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{student.name}</p>
                      <p className="truncate text-[13px] text-ink-3">
                        {student.email} · {student.kkCode}
                      </p>
                      {record && (
                        <p className="mt-1 text-[13px] text-[#7a2413]">
                          <span className="font-mono">{record.containerId}</span> from {record.borrowLocName}, borrowed {whenOf(record.borrowTime)}
                        </p>
                      )}
                    </div>
                    <button type="button" className="btn btn-primary !min-h-[44px] text-[14px]" onClick={() => setConfirm(student)}>
                      Confirm return &amp; unblock
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-6" aria-labelledby="out-title">
            <h2 id="out-title" className="text-[16px] font-semibold">
              Boxes out now
            </h2>
            {!data ? (
              <Skeleton className="mt-4 h-24" />
            ) : data.open.length === 0 ? (
              <p className="mt-3 text-[14px] text-ink-3">Every box is back.</p>
            ) : (
              <ul className="mt-4 grid gap-4">
                {data.open
                  .slice()
                  .sort((a, b) => b.hoursOut - a.hoursOut)
                  .map((o) => {
                    const pct = Math.min(100, (o.hoursOut / 240) * 100);
                    const state = o.hoursOut >= 240 ? 'Locked' : o.hoursOut >= 72 ? 'Late' : 'On time';
                    return (
                      <li key={o.record.recordId}>
                        <div className="flex items-baseline justify-between gap-3 text-[14px]">
                          <span className="min-w-0 truncate">
                            <span className="font-mono">{o.record.containerId}</span> · {o.studentName}
                          </span>
                          <span className={cx('text-[12.5px] font-semibold', state === 'On time' ? 'text-leaf' : state === 'Late' ? 'text-amber' : 'text-chili')}>
                            {state} · {duration(o.hoursOut * 3600)}
                          </span>
                        </div>
                        <div className="relative mt-2 h-2 rounded-full bg-paper-2">
                          <motion.div
                            className={cx('h-full rounded-full', state === 'On time' ? 'bg-leaf' : state === 'Late' ? 'bg-amber' : 'bg-chili')}
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ type: 'spring', bounce: 0, duration: 0.9 }}
                          />
                          <span className="absolute top-1/2 left-[30%] h-4 w-px -translate-y-1/2 bg-ink/40" aria-hidden="true" />
                        </div>
                        <p className="mt-1 text-[12px] text-ink-3">From {o.record.borrowLocName} · due {whenOf(o.record.dueTime)}</p>
                      </li>
                    );
                  })}
              </ul>
            )}
          </section>
          <section className="card p-6" aria-labelledby="students-title">
            <h2 id="students-title" className="text-[16px] font-semibold">
              Students
            </h2>
            {!data ? (
              <Skeleton className="mt-4 h-24" />
            ) : (
              <div className="mt-3 -mx-2 overflow-x-auto">
                <table className="w-full min-w-[380px] text-left text-[13.5px]">
                  <thead className="text-[12px] text-ink-3">
                    <tr>
                      <th className="px-2 py-2 font-medium">Name</th>
                      <th className="px-2 py-2 font-medium">College</th>
                      <th className="px-2 py-2 text-right font-medium">Points</th>
                      <th className="px-2 py-2 text-right font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.students.map((s) => (
                      <tr key={s.userId}>
                        <td className="px-2 py-2.5">
                          <span className="block font-medium">{s.name}</span>
                          <span className="block truncate text-[12px] text-ink-3">{s.email}</span>
                        </td>
                        <td className="px-2 py-2.5">{s.kkCode}</td>
                        <td className="num px-2 py-2.5 text-right">{s.points}</td>
                        <td className={cx('px-2 py-2.5 text-right text-[12.5px] font-semibold', s.status === 'BLOCKED' ? 'text-chili' : 'text-leaf')}>
                          {s.status === 'BLOCKED' ? 'Blocked' : 'Active'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5">
          <SummaryCard />
          <section className="card p-6" aria-labelledby="stock-title">
            <h2 id="stock-title" className="text-[16px] font-semibold">
              KK hub stock
            </h2>
            {!data ? (
              <Skeleton className="mt-4 h-32" />
            ) : (
              <ul className="mt-4 grid gap-3">
                {data.locations.map((l) => (
                  <li key={l.locId} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5">
                    <span className="truncate text-[14px]">{l.name}</span>
                    <span className={cx('num text-[14px] font-medium', l.stock <= 2 && 'text-chili')}>{l.stock}</span>
                    <span className="col-span-2 block h-1.5 overflow-hidden rounded-full bg-paper-2">
                      <span className={cx('block h-full rounded-full', l.stock <= 2 ? 'bg-chili' : 'bg-ink/75')} style={{ width: `${Math.min(100, l.stock * 10)}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {data && <HubStockEditor hubs={data.locations} onDone={load} />}
          </section>
        </div>
      </div>

      <ReturnPhotosCard refreshKey={data?.stats.cycles ?? 0} />

      <RemindersPanel />

      <UnblockSheet
        student={confirm}
        hubs={data?.locations ?? []}
        onClose={() => setConfirm(null)}
        onDone={async (msg) => {
          setConfirm(null);
          setFlash(msg);
          await load();
        }}
      />

      <Sheet
        open={report !== null}
        onClose={() => setReport(null)}
        title="ESG report"
        subtitle="Borrowing, returns and estimated plastic avoided."
        wide
      >
        {report && <EsgReport report={report} />}
      </Sheet>
    </div>
  );
}

function ReturnPhotosCard({ refreshKey }: { refreshKey: number }) {
  const [photos, setPhotos] = useState<ReturnPhoto[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [view, setView] = useState<ReturnPhoto | null>(null);
  const [viewUrl, setViewUrl] = useState<string | null>(null);
  const cache = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    let cancelled = false;
    void api
      .listReturnPhotos()
      .then((list) => {
        if (cancelled) return;
        setPhotos(list);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiError ? err : new ApiError('ERROR', 'Could not load return photos.', 0));
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  useEffect(
    () => () => {
      for (const url of cache.current.values()) if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      cache.current.clear();
    },
    []
  );

  const open = async (p: ReturnPhoto) => {
    setView(p);
    const cached = cache.current.get(p.recordId);
    if (cached) {
      setViewUrl(cached);
      return;
    }
    setViewUrl(null);
    try {
      const url = await returnPhotoUrl(p.recordId);
      cache.current.set(p.recordId, url);
      setViewUrl(url);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('ERROR', 'That photo could not be opened.', 0));
      setView(null);
    }
  };

  return (
    <section className="card mt-5 p-6" aria-labelledby="photos-title">
      <div className="flex items-center gap-2.5">
        <Camera size={18} className="text-ink-2" aria-hidden="true" />
        <h2 id="photos-title" className="text-[16px] font-semibold">
          Latest return photos
        </h2>
      </div>
      <p className="mt-1 text-[13px] text-ink-3">
        Every box comes back with a fresh camera photo. Click a photo link to check the box before you confirm the deposit.
      </p>
      <ErrorNotice error={error} className="mt-3" />
      {!photos ? (
        <div className="mt-4 grid gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : photos.length === 0 ? (
        <p className="mt-4 text-[14px] text-ink-3">No return photos yet. The first one appears here the moment a student returns a box.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {photos.map((p) => (
            <li key={p.recordId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
              <Camera size={16} className="flex-none text-ink-3" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium">
                  <span className="font-mono">{p.containerId}</span> · {p.studentName}
                </span>
                <span className="block truncate text-[12px] text-ink-3">
                  {p.studentEmail} · returned {whenOf(p.returnedAt)}
                </span>
              </span>
              <button
                type="button"
                className="text-[13.5px] font-semibold text-leaf underline decoration-leaf/40 underline-offset-4 hover:decoration-leaf focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                onClick={() => void open(p)}
              >
                View photo
              </button>
            </li>
          ))}
        </ul>
      )}

      <Sheet
        open={view !== null}
        onClose={() => {
          setView(null);
          setViewUrl(null);
        }}
        title={view ? `${view.containerId} · return photo` : 'Return photo'}
        subtitle={view ? `${view.studentName} · ${view.studentEmail}` : undefined}
      >
        {view && (
          <div className="grid gap-4">
            {viewUrl ? (
              <img
                src={viewUrl}
                alt={`Return photo of ${view.containerId} by ${view.studentName}`}
                className="max-h-[62dvh] w-full rounded-2xl border border-line bg-paper-2 object-contain"
              />
            ) : (
              <div className="grid aspect-[4/3] w-full place-items-center rounded-2xl bg-paper-2">
                <Spinner />
              </div>
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13.5px]">
              <dt className="text-ink-3">Record</dt>
              <dd className="font-mono">{view.recordId}</dd>
              <dt className="text-ink-3">Returned</dt>
              <dd>{whenOf(view.returnedAt)}</dd>
              <dt className="text-ink-3">At</dt>
              <dd>{view.returnLocId || '—'}</dd>
            </dl>
            {viewUrl && (
              <a className="btn btn-ghost w-full" href={viewUrl} download={`${view.recordId}-return-photo.jpg`}>
                <Download size={17} aria-hidden="true" /> Save this photo
              </a>
            )}
            <p className="text-[12.5px] text-ink-3">
              This is the photo the student sent with the return. If the box in the picture looks fine, confirm the return at the counter.
            </p>
          </div>
        )}
      </Sheet>
    </section>
  );
}

function UnblockSheet({ student, hubs, onClose, onDone }: { student: StudentSummary | null; hubs: Stall[]; onClose: () => void; onDone: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [returnHub, setReturnHub] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => { setError(null); setReturnHub(''); }, [student]);
  const go = async () => {
    if (!student) return;
    setBusy(true);
    try {
      const res = await api.unblock(student.email, returnHub);
      onDone(
        res.record
          ? `${student.name} is active again. ${res.record.containerId} was closed as returned to the PIC (no points).`
          : `${student.name} is active again.`
      );
    } catch (err) {
      setError(err instanceof ApiError ? err : null);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={student !== null} onClose={onClose} locked={busy} title="Confirm the return" subtitle={student ? `${student.name} · ${student.email}` : undefined}>
      <p className="text-[15px] leading-relaxed text-ink-2">
        Only continue if the box is physically back with you. Java will close the overdue record as <b>returned to PIC</b>, free the box, give no
        points, and unblock the account.
      </p>
      <label htmlFor="pic-return-hub" className="mt-5 mb-2 block text-[14px] font-semibold">Hub receiving the container</label>
      <select id="pic-return-hub" className="field w-full" value={returnHub} onChange={e => setReturnHub(e.target.value)} disabled={busy}>
        <option value="">Select the hub receiving the container</option>
        {hubs.map(hub => <option key={hub.locId} value={hub.locId}>{hub.name}</option>)}
      </select>
      <ErrorNotice error={error} className="mt-4" />
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={go} disabled={busy || !returnHub}>
          {busy ? <Spinner /> : <CheckCircle2 size={17} aria-hidden="true" />} Box received, unblock
        </button>
      </div>
    </Sheet>
  );
}

function SummaryCard() {
  const [text, setText] = useState<{ reply: string; source: 'ai' | 'offline' } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const res = await api.summary();
      setText(res);
    } catch (err) {
      setText({ reply: err instanceof ApiError ? err.message : 'Could not create the summary.', source: 'offline' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="relative overflow-hidden rounded-[24px] bg-night p-6 text-paper" aria-labelledby="summary-title">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Sparkles size={18} className="text-lime" aria-hidden="true" />
          <h2 id="summary-title" className="text-[16px] font-semibold">
            Sponsor-ready summary
          </h2>
        </div>
        <button type="button" onClick={run} disabled={busy} className="btn btn-lime !min-h-[38px] !px-3.5 text-[13px]">
          {busy ? <Spinner /> : <RefreshCw size={15} aria-hidden="true" />} {text ? 'Rewrite' : 'Write it'}
        </button>
      </div>
      {text ? (
        <>
          <p className="mt-4 text-[15px] leading-relaxed text-paper/90">{text.reply}</p>
          <p className="mt-3 font-mono text-[10.5px] tracking-wide text-paper/50 uppercase">
            {text.source === 'ai' ? 'AI answer · numbers from Java' : 'Offline mode · written by Java from live numbers'}
          </p>
        </>
      ) : (
        <p className="mt-4 text-[14px] text-paper/65">Three sentences on cycles, plastic avoided and follow-ups, ready for the KK newsletter or a sponsor update.</p>
      )}
    </section>
  );
}
