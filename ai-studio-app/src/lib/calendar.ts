interface CalendarLoan { recordId: string; containerId: string; borrowTime: number; dueTime: number }

function utc(seconds: number): string {
  if (!Number.isFinite(seconds)) throw new Error('Invalid calendar date');
  return new Date(seconds * 1000).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/** Use the saved dueTime for both exports, including the exact UTC second. */
export function googleCalendarUrl(record: CalendarLoan): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE', text: `Return EcoBox ${record.containerId}`,
    dates: `${utc(record.dueTime)}/${utc(record.dueTime + 900)}`, ctz: 'Asia/Kuala_Lumpur',
    details: 'Return the container to any participating KK EcoBox hub by this deadline. Collect your RM5 deposit at the counter.',
    location: 'Any participating Universiti Malaya KK EcoBox hub',
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\r?\n|\r/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}

/** RFC 5545 content lines are limited to 75 octets, including continuation space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  let result = '', used = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (used + size > 75) { result += '\r\n '; used = 1; }
    result += char; used += size;
  }
  return result;
}

export function calendarIcs(record: CalendarLoan): string {
  const uid = `${record.recordId}-${record.borrowTime}`.replace(/[^A-Za-z0-9_.-]/g, '_');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RePACK//EcoBox//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${uid}@ecobox.local`, `DTSTAMP:${utc(record.borrowTime)}`,
    `DTSTART:${utc(record.dueTime)}`, `DTEND:${utc(record.dueTime + 900)}`,
    `SUMMARY:${escapeText(`Return EcoBox ${record.containerId}`)}`,
    'DESCRIPTION:Return to any participating KK EcoBox hub by this deadline. Collect your RM5 deposit at the counter.',
    'LOCATION:Any participating Universiti Malaya KK EcoBox hub', 'END:VEVENT', 'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}
