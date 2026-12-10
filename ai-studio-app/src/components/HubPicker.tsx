import type { Stall } from '../lib/api';
import { walkingSummary } from '../lib/geo';

/** One explicit selection is used by both borrowing and returning. */
export function HubPicker({ hubs, value, onChange, children }: { hubs: Stall[]; value: string; onChange: (id: string) => void; children?: ReactNode }) {
  return (
    <div className="card p-5">
      {children && <div className="mb-5 border-b border-line pb-5">{children}</div>}
      <label htmlFor="student-hub" className="block text-[16px] font-semibold">Borrow / return hub</label>
      <select id="student-hub" className="field mt-3" value={value} onChange={e => onChange(e.target.value)} disabled={!hubs.length}>
        {!hubs.length && <option value="">Loading participating hubs…</option>}
        {hubs.map(h => <option key={h.locId} value={h.locId}>{h.zone} — {h.stock} available · {h.openHours}</option>)}
      </select>
      {hubs.find(h => h.locId === value)?.walkMeters !== undefined && <p className="mt-2 text-[14px] font-semibold text-leaf">{walkingSummary(hubs.find(h => h.locId === value)!)}</p>}
      <p className="mt-2 text-[14px] text-ink-3">Use any participating KK hub, including a different hub for your return. KK9 and KK13 residents can use the other hubs.</p>
    </div>
  );
}
import type { ReactNode } from 'react';
