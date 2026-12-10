import { useState } from 'react';
import { api } from '../lib/api';
import { COLLEGES } from '../lib/campus';
import { useSession } from '../lib/session';

/** Existing users select their KK without changing their history or points. */
export function CollegeSettings() {
  const { user, setUser } = useSession();
  const [code, setCode] = useState(user?.kkCode ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  if (!user || user.role !== 'STUDENT') return null;
  return <div className="mt-6 border-t border-line pt-5">
    <label htmlFor="profile-kk" className="block text-[14px] font-semibold">Residential college (KK)</label>
    <select id="profile-kk" className="field mt-2" value={code} onChange={e => setCode(e.target.value)}>
      <option value="">Choose your KK</option>
      {user.kkCode === 'UNASSIGNED' && <option value="UNASSIGNED">Choose your KK to finish migration</option>}
      {COLLEGES.map(c => <option key={c.code} value={c.code}>{c.name}{!c.hub ? ' · no hub' : ''}</option>)}
    </select>
    <button type="button" className="btn btn-primary mt-3 text-[14px]" disabled={busy || !COLLEGES.some(c => c.code === code)} onClick={async () => { setBusy(true); try { const result = await api.updateCollege(code); setUser(result.user); setMessage('Residential college updated.'); } catch (err) { setMessage(err instanceof Error ? err.message : 'Could not update your KK.'); } finally { setBusy(false); } }}>{busy ? 'Saving…' : 'Update residential college'}</button>
    {message && <p role="status" className="mt-2 text-[14px] text-ink-2">{message}</p>}
  </div>;
}
