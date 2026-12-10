import { useState } from 'react';
import { api, type Stall } from '../lib/api';

/** Adjust available containers while preserving loans and inventory history. */
export function HubStockEditor({ hubs, onDone }: { hubs: Stall[]; onDone: () => Promise<void> }) {
  const [hub, setHub] = useState('');
  const [stock, setStock] = useState('10');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  return <form className="mt-5 border-t border-line pt-5" onSubmit={async e => { e.preventDefault(); setBusy(true); try { await api.setHubStock(hub || hubs[0]?.locId || '', Number(stock)); await onDone(); setMessage('Available stock updated. Checked-out containers are unchanged.'); } catch (err) { setMessage(err instanceof Error ? err.message : 'Stock update failed.'); } finally { setBusy(false); } }}>
    <h3 className="text-[15px] font-semibold">Adjust available stock</h3>
    <label htmlFor="stock-hub" className="mt-3 block text-[14px]">KK hub</label>
    <select id="stock-hub" className="field mt-1" value={hub || hubs[0]?.locId || ''} onChange={e => { setHub(e.target.value); setStock(String(hubs.find(h => h.locId === e.target.value)?.stock ?? 0)); }}>{hubs.map(h => <option key={h.locId} value={h.locId}>{h.zone} · currently {h.stock}</option>)}</select>
    <label className="mt-3 block text-[14px]">Available containers<input type="number" className="field mt-1" min="0" max="100" step="1" required value={stock} onChange={e => setStock(e.target.value)} /></label>
    <button className="btn btn-primary mt-3 text-[14px]" disabled={busy || !hubs.length}>{busy ? 'Updating…' : 'Update stock'}</button>
    {message && <p role="status" className="mt-2 text-[14px] text-ink-2">{message}</p>}
  </form>;
}
