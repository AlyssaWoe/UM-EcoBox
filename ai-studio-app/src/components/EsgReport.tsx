import { Download } from 'lucide-react';
import type { EsgReportData } from '../lib/api';
import { grams } from '../lib/format';
import { Stat } from './ui';

function reportSections(content: string) {
  const generated = content.match(/^Generated:[ \t]*(.+)$/m)?.[1];
  const factsStart = content.search(/^Completed (?:container )?cycles[ \t]*:/im);
  const opening = factsStart < 0 ? '' : content.slice(0, factsStart);
  const summary = opening.split(/^EXECUTIVE SUMMARY\r?$/m)[1]?.replace(/^[-]{3,}\r?$/gm, '').trim();
  const details = (factsStart < 0 ? content : content.slice(factsStart))
    .replace(/^[-]{3,}\r?$/gm, '')
    .replace(/^Demo store · generated in the browser\r?$/m, '')
    .split(/^(College(?: \/ Residential College)? league(?: \(on-time returns\))?:?|Open loans|Stall stock|Per-container lifecycle)[ \t]*\r?$/gim);

  return { generated, summary, details };
}

export function EsgReport({ report }: { report: EsgReportData }) {
  const { generated, summary, details } = reportSections(report.content);
  const facts = details[0];
  const cycles = facts.match(/^Completed (?:container )?cycles[ \t]*:[ \t]*(\d+)/im)?.[1];
  const onTime = facts.match(/^On-time returns[ \t]*:[ \t]*(\d+)(?:[ \t]+\((\d+)%\))?/im);
  const plastic = facts.match(/^Plastic (?:avoided|saved \(grams\))[ \t]*:[ \t]*(\d+)/im)?.[1];
  const boxesOut = facts.match(/^(?:Boxes out now|Open borrows)[ \t]*:[ \t]*(\d+)/im)?.[1];
  const rate = onTime?.[2] ?? (onTime && cycles !== undefined
    ? String(Number(cycles) === 0 ? 0 : Math.round(Number(onTime[1]) * 100 / Number(cycles)))
    : undefined);
  const estimateBasis = facts.match(/^Plastic estimate basis[ \t]*:[ \t]*(.+)$/im)?.[1];
  const metrics = [
    { label: 'Completed cycles', value: cycles },
    {
      label: 'On-time return rate',
      value: rate === undefined ? undefined : `${rate}%`,
      hint: onTime && cycles !== undefined ? `${onTime[1]} of ${cycles} returns` : undefined,
    },
    {
      label: 'Estimated plastic avoided',
      value: plastic === undefined ? undefined : grams(Number(plastic)),
      hint: estimateBasis,
    },
    { label: 'Boxes out', value: boxesOut },
  ].filter(({ value }) => value !== undefined);
  const sections = [{ title: 'Borrowing and participation', body: facts.trim() }];
  for (let i = 1; i < details.length; i += 2) {
    const heading = details[i].replace(/:$/, '').toLowerCase();
    sections.push({ title: heading[0].toUpperCase() + heading.slice(1), body: details[i + 1].trim() });
  }
  const kkCode = sections.find(({ title }) => title.startsWith('College'));
  const loans = sections.find(({ title }) => title === 'Open loans');
  const otherDetails = sections.filter((section) => section !== kkCode && section !== loans && section.body);

  const download = () => {
    const url = URL.createObjectURL(new Blob([report.content], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = report.file;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-3">
        <span className="chip bg-paper-2 text-ink">{report.demo ? 'Demo data' : 'Java records'}</span>
        {generated && <span>Generated {generated}</span>}
      </div>

      {metrics.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3" aria-label="Report highlights">
          {metrics.map(({ label, value, hint }) => (
            <div key={label} className="min-w-0 rounded-2xl border border-line bg-card p-3 sm:p-4">
              <Stat label={label} value={value} hint={hint} />
            </div>
          ))}
        </div>
      )}

      {summary && (
        <section className="rounded-2xl border border-line bg-card p-4 sm:p-5">
          <h3 className="text-[16px] font-semibold">Executive summary</h3>
          <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">{summary}</p>
        </section>
      )}

      {kkCode && <ReportRows title="College league" body={kkCode.body || 'No KK results yet.'} />}
      {loans && <ReportRows title="Open loans" body={loans.body || 'No open loans.'} />}

      <details open={!summary} className="rounded-2xl border border-line bg-card">
        <summary className="cursor-pointer px-4 py-3 text-[15px] font-semibold">Full report details</summary>
        <div className="divide-y divide-line px-4 pb-2">
          {otherDetails.map(({ title, body }) => (
            <section key={title} className="py-3">
              <h3 className="text-[14px] font-semibold">{title}</h3>
              <p className="mt-1.5 whitespace-pre-line text-[14px] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">{body}</p>
            </section>
          ))}
        </div>
      </details>

      <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={download}>
        <Download size={17} aria-hidden="true" /> Download .txt
      </button>
    </div>
  );
}

function ReportRows({ title, body }: { title: string; body: string }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-4 sm:p-5">
      <h3 className="text-[16px] font-semibold">{title}</h3>
      <ul className="mt-2 divide-y divide-line text-[14px] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">
        {body.split(/\r?\n/).filter((line) => line.trim()).map((line) => (
          <li key={line} className="py-2">{line.trim()}</li>
        ))}
      </ul>
    </section>
  );
}
