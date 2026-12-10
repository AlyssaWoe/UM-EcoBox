import { api, type ProfileSettings } from './api';

export const defaultProfile = (name: string): ProfileSettings => ({ displayName: name, photoDataUrl: '', emailUpdates: true, productUpdates: false, publicImpact: true, compactView: false });
const pending = new Map<string, Promise<ProfileSettings>>();

/** Browser storage is a display cache; the Java API is authoritative in connected mode. */
function cacheProfile(userId: string, settings: ProfileSettings): void {
  try { localStorage.setItem(`ecobox.profile.${userId}`, JSON.stringify(settings)); } catch { /* Java has already saved the settings. */ }
  window.dispatchEvent(new CustomEvent('ecobox-profile-updated', { detail: { userId, settings, photoDataUrl: settings.photoDataUrl } }));
}

/** Reload from Java on a new page session, migrating the old browser-only profile once if needed. */
export function loadProfile(user: { userId: string; name: string }): Promise<ProfileSettings> {
  const existing = pending.get(user.userId);
  if (existing) return existing;
  const loading = api.profile().then(async result => {
    let settings = result.profile;
    if (!result.stored) {
      let legacy: Partial<ProfileSettings> | null = null;
      try { legacy = JSON.parse(localStorage.getItem(`ecobox.profile.${user.userId}`) ?? 'null'); } catch { /* No legacy profile. */ }
      if (legacy && typeof legacy === 'object') {
        settings = (await api.saveProfile({ ...defaultProfile(user.name), ...legacy, emailUpdates: result.profile.emailUpdates })).profile;
      }
    }
    cacheProfile(user.userId, settings);
    return settings;
  }).finally(() => pending.delete(user.userId));
  pending.set(user.userId, loading);
  return loading;
}

/** Save through the same API in Java and Demo modes, then update the existing avatar/cache. */
export async function saveProfile(userId: string, settings: ProfileSettings): Promise<ProfileSettings> {
  const saved = (await api.saveProfile(settings)).profile;
  cacheProfile(userId, saved);
  return saved;
}

/** Shared fallback for the Profile page and the header's profile picture. */
export function profileInitials(displayName: string, accountName: string): string {
  return (displayName.trim() || accountName.trim()).split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('');
}

/** Synchronous display cache, refreshed by loadProfile() from Java after login. */
export function savedCompactView(userId?: string): boolean {
  if (!userId) return false;
  try { return JSON.parse(localStorage.getItem(`ecobox.profile.${userId}`) ?? '{}').compactView === true; }
  catch { return false; }
}
