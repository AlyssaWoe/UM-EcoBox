import { CollegeSettings } from '../components/CollegeSettings';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Bell, Check, ImagePlus, LockKeyhole, Palette, Save, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { DashboardLink } from '../components/DashboardLink';
import { useSession } from '../lib/session';
import { defaultProfile, loadProfile, profileInitials, saveProfile } from '../lib/profile';
import type { ProfileSettings } from '../lib/api';

/** Profile page for viewing account details and saving personal interface preferences. */
export default function ProfilePage() {
  const { user } = useSession();
  const [settings, setSettings] = useState<ProfileSettings>(() => defaultProfile(user?.name ?? ''));
  const [saved, setSaved] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingPreferences, setLoadingPreferences] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoadingPreferences(true);
    loadProfile(user).then(profile => {
      if (active) setSettings(profile);
    }).catch(() => {
      if (active) setSettingsError('Could not load profile settings. Check the connection and try again.');
    }).finally(() => { if (active) setLoadingPreferences(false); });
    return () => { active = false; };
  }, [user?.userId]);

  if (!user) return null;
  const initials = profileInitials(settings.displayName, user.name);
  const update = <K extends keyof ProfileSettings>(key: K, value: ProfileSettings[K]) => {
    setSettings((current) => ({ ...current, [key]: value }));
    setSaved(false);
  };
  const handlePhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setPhotoError('Please choose a JPG, PNG, WEBP or GIF image.');
      event.target.value = '';
      return;
    }
    if (file.size > 1_500_000) {
      setPhotoError('Please choose an image smaller than 1.5 MB.');
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        update('photoDataUrl', reader.result);
        setPhotoError('');
      }
    };
    reader.onerror = () => setPhotoError('The image could not be read. Please try another file.');
    reader.readAsDataURL(file);
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setSettingsError('');
    try {
      setSettings(await saveProfile(user.userId, settings));
      setSaved(true);
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : 'Could not save settings. Check the connection or use a smaller photo.');
      setSaved(false);
    } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-[1000px] px-4 pb-28 pt-7 sm:px-6 lg:pt-10">
      <DashboardLink />
      <div className="mb-8">
        <p className="eyebrow">YOUR ACCOUNT</p>
        <h1 className="display mt-2 text-[clamp(38px,5vw,58px)] font-medium">Your profile<span className="italic">.</span></h1>
        <p className="mt-3 max-w-xl text-ink-3">View your EcoBox account and personalise how you use the platform.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
        <section className="card h-fit p-6 sm:p-7">
          <div className="flex items-center gap-4">
            <div className="relative h-16 w-16 shrink-0">{settings.photoDataUrl ? <img src={settings.photoDataUrl} alt="Your profile" className="h-16 w-16 rounded-full object-cover ring-2 ring-lime-2"/> : <div className="grid h-16 w-16 place-items-center rounded-full bg-lime text-xl font-semibold text-ink">{initials || <UserRound/>}</div>}</div>
            <div className="min-w-0"><h2 className="text-xl font-semibold text-ink">{settings.displayName || user.name}</h2><p className="text-sm text-ink-3">{user.role === 'ADMIN' ? (user.adminRole ?? 'Administrator') : 'UM Student'}</p></div>
          </div>
          <div className="my-6 h-px bg-line" />
          <dl className="space-y-5 text-sm">
            <div><dt className="mb-1 text-ink-3">Email address</dt><dd className="break-all font-medium text-ink">{user.email}</dd></div>
            <div><dt className="mb-1 text-ink-3">Residential college (KK)</dt><dd className="font-medium text-ink">{user.kkCode || 'Not provided'}</dd></div>
            <div><dt className="mb-1 text-ink-3">Account role</dt><dd className="font-medium text-ink">{user.role === 'ADMIN' ? 'Administrator' : 'Student'}</dd></div>
            <div><dt className="mb-1 text-ink-3">Account status</dt><dd className="inline-flex items-center gap-2 font-medium text-ink"><span className="h-2 w-2 rounded-full bg-lime-600"/>{user.status ?? 'Active'}</dd></div>
          </dl>
          <CollegeSettings />
          <div className="mt-6 rounded-2xl bg-paper-2 p-4 text-sm text-ink-2"><ShieldCheck size={17} className="mb-2"/><p>Your account details are managed by UM EcoBox. Contact the committee if your registered email information needs to be changed.</p></div>
        </section>

        <form onSubmit={save} className="card p-6 sm:p-7">
          <div className="mb-6 flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-lime-2"><Palette size={19}/></div><div><h2 className="text-xl font-semibold">Profile settings</h2><p className="text-sm text-ink-3">Your profile and preferences are saved to your account.</p></div></div>
          <div className="mb-6 rounded-2xl border border-line bg-paper-2 p-4">
            <div className="flex flex-wrap items-center gap-4">
              {settings.photoDataUrl ? <img src={settings.photoDataUrl} alt="Profile photo preview" className="h-20 w-20 rounded-full object-cover"/> : <div className="grid h-20 w-20 place-items-center rounded-full bg-lime text-2xl font-semibold text-ink">{initials || <UserRound/>}</div>}
              <div className="min-w-0 flex-1"><h3 className="font-semibold text-ink">Profile photo</h3><p className="mt-1 text-xs text-ink-3">Choose a picture to personalise your account. JPG, PNG, WEBP or GIF; up to 1.5 MB.</p>
                <div className="mt-3 flex flex-wrap gap-2"><input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handlePhoto} className="sr-only" aria-label="Choose profile photo"/><button type="button" onClick={() => photoInput.current?.click()} className="btn btn-ghost !min-h-[38px] !px-3 text-xs"><ImagePlus size={15}/> Choose photo</button>{settings.photoDataUrl && <button type="button" onClick={() => { update('photoDataUrl', ''); if (photoInput.current) photoInput.current.value = ''; }} className="btn btn-ghost !min-h-[38px] !px-3 text-xs"><Trash2 size={15}/> Remove</button>}</div>
              </div>
            </div>
            {photoError && <p role="alert" className="mt-3 text-xs font-medium text-red-700">{photoError}</p>}
          </div>
          <label className="mb-2 block text-sm font-semibold" htmlFor="profile-display-name">Display name</label>
          <input id="profile-display-name" value={settings.displayName} onChange={(e) => update('displayName', e.target.value)} maxLength={60} className="field w-full" placeholder="How should we address you?" />
          <p className="mb-6 mt-2 text-xs text-ink-3">This changes your profile display only, not your official account name.</p>
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Bell size={17}/> Notifications</div>
          <SettingToggle title="Email reminders" description="Receive daily return reminders and overdue warnings. Borrowing confirmations with calendar links are always sent." checked={settings.emailUpdates} onChange={(v) => update('emailUpdates', v)} disabled={loadingPreferences || busy}/>
          <SettingToggle title="EcoBox announcements" description="Save your preference for future campus announcements. Announcements are not currently sent." checked={settings.productUpdates} onChange={(v) => update('productUpdates', v)}/>
          <div className="my-5 h-px bg-line"/>
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><LockKeyhole size={17}/> Privacy & display</div>
          <p className="border-b border-line py-4 text-sm text-ink-2">Public rankings show anonymous KK totals. Your name, email and individual profile are not published.</p>
          <SettingToggle title="Compact dashboard" description="Prefer a denser layout when viewing your dashboard." checked={settings.compactView} onChange={(v) => update('compactView', v)}/>
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
            <span role="status" className="text-sm text-ink-3">{saved ? <span className="inline-flex items-center gap-1 text-emerald-700"><Check size={15}/> Settings saved</span> : 'Remember to save your changes.'}</span>
            <button type="submit" disabled={busy || loadingPreferences} className="btn btn-primary"><Save size={16}/> {busy ? 'Saving…' : 'Save settings'}</button>
          </div>
          {settingsError && <p role="alert" className="mt-3 text-sm text-red-700">{settingsError}</p>}
        </form>
      </div>
    </div>
  );
}

function SettingToggle({ title, description, checked, onChange, disabled = false }: { title: string; description: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return <label className="flex cursor-pointer items-start justify-between gap-4 border-b border-line py-4 last:border-0">
    <span className="min-w-0"><span className="block text-sm font-medium text-ink">{title}</span><span className="mt-1 block text-xs leading-relaxed text-ink-3">{description}</span></span>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-lime-600"/>
  </label>;
}
