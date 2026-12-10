import { CalendarPlus, Download } from 'lucide-react';
import { useState } from 'react';
import { downloadCalendar, type BorrowRecord } from '../lib/api';
import { googleCalendarUrl } from '../lib/calendar';

/** Calendar links use the saved loan deadline, never a newly calculated three-day window. */
export function CalendarActions({ record }: { record: BorrowRecord }) {
  const [error, setError] = useState('');
  const url = googleCalendarUrl(record);
  const label = record.dueLabel ?? new Date(record.dueTime * 1000).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'long' });
  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <p className="text-[14px] font-semibold">Exact return deadline</p>
      <p className="mt-1 text-[14px] text-ink-2">{label}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost !min-h-[40px] !px-3 text-[13px]"><CalendarPlus size={16} aria-hidden="true" /> Add to Google Calendar</a>
        <button type="button" className="btn btn-ghost !min-h-[40px] !px-3 text-[13px]" onClick={async () => { try { await downloadCalendar(record); setError(''); } catch { setError('Calendar download failed. Please try again.'); } }}><Download size={16} aria-hidden="true" /> Download .ics</button>
      </div>
      {error && <p role="alert" className="mt-2 text-[14px] text-chili">{error}</p>}
    </div>
  );
}
