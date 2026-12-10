import { Check, Clock3, Layers, Mail, Send } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, type Reminder, type ReminderKind, type RemindersResponse } from '../lib/api';
import { cx } from '../lib/format';
import { useSession } from '../lib/session';
import { ErrorNotice, Notice, Skeleton, Spinner } from './ui';

const KIND: Record<ReminderKind, { label: string; chip: string }> = {
  REMINDER: { label: 'Reminder', chip: 'bg-lime-2 text-ink' },
  WARNING: { label: 'Warning', chip: 'bg-amber-soft text-[#6b4508]' },
  FINAL_WARNING: { label: 'Final warning', chip: 'bg-chili-soft text-[#7a2413]' },
};

const scheduleFmt = new Intl.DateTimeFormat('en-MY', {
  timeZone: 'Asia/Kuala_Lumpur',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

function scheduled(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : scheduleFmt.format(date);
}

function mailto(r: Reminder): string {
  return `mailto:${r.email}?subject=${encodeURIComponent(r.subject)}&body=${encodeURIComponent(r.body)}`;
}

/**
 * Java decides who gets an email: one reminder on each remaining day of the
 * 3-day window, then a warning every day from day 4 up to the final day-10 one.
 * This panel only shows that queue and asks Java to send or record it.
 */
export function RemindersPanel() {
  const { config } = useSession();
  const mock = config?.externalServicesMode === 'mock';
  const [data, setData] = useState<RemindersResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api.reminders());
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err : null);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(load, 60_000);
    return () => window.clearInterval(id);
  }, [load]);

  const act = async (r: Reminder, mode: 'send' | 'mark') => {
    const key = `${r.recordId}:${r.loanDay}`;
    setBusy(key);
    setFlash(null);
    try {
      const res = await api.sendReminder(r.recordId, r.loanDay, mode);
      setFlash(
        res.delivery === 'sent'
          ? `${mock ? 'Saved a mock email for' : 'Emailed'} ${r.email} about ${r.containerId} (day ${r.loanDay}).`
          : `Marked the day-${r.loanDay} email to ${r.email} as sent.`
      );
      setError(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err : null);
    } finally {
      setBusy(null);
    }
  };

  const reminders = data?.reminders.filter((r) => r.kind === 'REMINDER') ?? [];
  const warnings = data?.reminders.filter((r) => r.kind !== 'REMINDER') ?? [];
  const reminderDays = data?.reminderDays ?? [1, 2, 3];
  const warningDays = data?.warningDays ?? [4, 7];
  const finalDay = data?.finalWarningDay ?? 10;
  const studentsDue = data ? new Set(data.reminders.map((r) => r.email)).size : 0;

  const stackAll = async () => {
    if (!data || data.reminders.length === 0) return;
    const emails = [...new Set(data.reminders.map((r) => r.email))];
    const total = data.reminders.length;
    const ok = window.confirm(
      `Send ${emails.length} email${emails.length === 1 ? '' : 's'} covering ${total} due update${total === 1 ? '' : 's'}? ` +
        'All reminders for the same student are stacked into one message.'
    );
    if (!ok) return;
    setBusy('stacked');
    setFlash(null);
    let sent = 0;
    let failed = 0;
    try {
      for (const email of emails) {
        try {
          await api.sendReminderStack(email);
          sent++;
        } catch {
          failed++;
        }
      }
      setFlash(
        failed === 0
          ? `${mock ? 'Saved' : 'Sent'} ${sent} ${mock ? 'mock ' : ''}stacked email${sent === 1 ? '' : 's'} covering ${total} update${total === 1 ? '' : 's'}.`
          : `Sent ${sent} of ${emails.length} stacked emails; ${failed} failed. Check the email settings and try again.`
      );
      setError(null);
      await load();
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card mt-5 p-6" aria-labelledby="reminders-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <Mail size={18} className="text-leaf" aria-hidden="true" />
            <h2 id="reminders-title" className="text-[16px] font-semibold">
              Reminder queue
            </h2>
            {data && (
              <span className={cx('rounded-full px-2.5 py-0.5 text-[11px] font-semibold', data.emailConfigured ? 'bg-lime-2 text-ink' : 'bg-amber-soft text-[#6b4508]')}>
                {mock ? 'Mock email' : data.emailConfigured ? 'Email connected' : 'Email not configured'}
              </span>
            )}
          </div>
          <p className="mt-1 max-w-[64ch] text-[13px] leading-relaxed text-ink-3">
            Java queues one email every day of an open loan — a reminder on day {reminderDays.join(', ')}, then a daily overdue
            warning from day {warningDays[0] ?? 4}, with the final warning on day {finalDay}. Sent reminders are recorded, and the
            reminders continue until the box is back.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn btn-primary !min-h-[38px] !px-3.5 text-[13px]"
            onClick={() => void stackAll()}
            disabled={!data || !data.emailConfigured || busy === 'stacked' || data.reminders.length === 0}
            title={
              !data || !data.emailConfigured
                ? 'Email is not configured yet, so stacked sending is off'
                : `Send one stacked email to each of ${studentsDue} student${studentsDue === 1 ? '' : 's'} with due updates`
            }
          >
            {busy === 'stacked' ? <Spinner /> : <Layers size={15} aria-hidden="true" />} Stack &amp; send all
          </button>
          <button type="button" className="btn btn-ghost !min-h-[38px] !px-3.5 text-[13px]" onClick={() => void load()}>
            <Clock3 size={15} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      {flash && (
        <Notice tone="success" className="mt-4">
          {flash}
        </Notice>
      )}
      <ErrorNotice error={error} className="mt-4" />

      {mock ? (
        <Notice tone="info" title="Mock email" className="mt-4">
          Messages are simulated locally. No email is delivered. Connect the Java backend with live email settings to send real notifications.
        </Notice>
      ) : (
        data &&
        !data.emailConfigured && (
          <Notice tone="warn" title="Email sending is off" className="mt-4">
            Set <span className="font-mono text-[12.5px]">GMAIL_USER</span> and{' '}
            <span className="font-mono text-[12.5px]">GMAIL_APP_PASSWORD</span> in the backend environment, then restart Java. Until then,
            open Draft, send it from your own mail app and press Mark sent.
          </Notice>
        )
      )}

      {!data ? (
        <Skeleton className="mt-5 h-24" />
      ) : data.reminders.length === 0 ? (
        <p className="mt-5 flex items-center gap-2 text-[14px] text-ink-2">
          <Check size={17} className="text-leaf" aria-hidden="true" /> Nothing due right now — every open loan has had its scheduled emails.
        </p>
      ) : (
        <div className="mt-5 grid gap-6">
          <ReminderGroup title={`Daily reminders · day ${reminderDays.join('–')}`} rows={reminders} emailConfigured={data.emailConfigured} busy={busy} onAct={act} />
          <ReminderGroup title="Overdue warnings" rows={warnings} emailConfigured={data.emailConfigured} busy={busy} onAct={act} />
        </div>
      )}
    </section>
  );
}

function ReminderGroup({
  title,
  rows,
  emailConfigured,
  busy,
  onAct,
}: {
  title: string;
  rows: Reminder[];
  emailConfigured: boolean;
  busy: string | null;
  onAct: (r: Reminder, mode: 'send' | 'mark') => Promise<void>;
}) {
  if (rows.length === 0) return null;
  return (
    <div>
      <h3 className="eyebrow">{title}</h3>
      <ul className="mt-2.5 grid gap-2.5">
        {rows.map((r) => {
          const key = `${r.recordId}:${r.loanDay}`;
          const kind = KIND[r.kind];
          const rowBusy = busy === key;
          return (
            <li key={key} className="rounded-2xl border border-line bg-card p-4">
              <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-[14.5px]">
                    <span className="font-mono font-semibold">{r.containerId}</span>
                    <span className="truncate">{r.studentName}</span>
                    <span className={cx('rounded-full px-2 py-0.5 text-[11px] font-semibold', kind.chip)}>
                      {kind.label} · day {r.loanDay}
                    </span>
                    {r.overdueDays > 0 && <span className="text-[12px] text-chili">{r.overdueDays} day(s) overdue</span>}
                  </p>
                  <p className="mt-0.5 truncate text-[13px] text-ink-3">{r.email}</p>
                  <p className="mt-0.5 text-[12px] text-ink-3">
                    Scheduled {scheduled(r.scheduledAt)} · from {r.recordId}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-primary !min-h-[38px] !px-3.5 text-[13px]"
                    disabled={rowBusy || !emailConfigured}
                    title={emailConfigured ? undefined : 'Configure Gmail credentials in the backend environment first'}
                    onClick={() => void onAct(r, 'send')}
                  >
                    {rowBusy ? <Spinner /> : <Send size={15} aria-hidden="true" />} Send
                  </button>
                  <a className="btn btn-ghost !min-h-[38px] !px-3.5 text-[13px]" href={mailto(r)}>
                    Draft
                  </a>
                  <button
                    type="button"
                    className="btn btn-ghost !min-h-[38px] !px-3.5 text-[13px]"
                    disabled={rowBusy}
                    onClick={() => void onAct(r, 'mark')}
                  >
                    <Check size={15} aria-hidden="true" /> Mark sent
                  </button>
                </div>
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-[12.5px] font-medium text-ink-2 select-none">Preview email</summary>
                <p className="mt-2 text-[13px] font-semibold">{r.subject}</p>
                <pre className="mt-1.5 max-h-[220px] overflow-auto rounded-xl bg-paper-2 p-3 font-sans text-[12.5px] leading-relaxed whitespace-pre-wrap text-ink-2">
                  {r.body}
                </pre>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
