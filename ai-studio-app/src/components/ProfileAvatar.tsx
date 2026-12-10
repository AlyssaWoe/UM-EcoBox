import { UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { User } from '../lib/api';
import { loadProfile, profileInitials } from '../lib/profile';

/** Match the Profile page's saved photo, name initials and lime background. */
export function ProfileAvatar({ user }: { user: User }) {
  const [saved, setSaved] = useState({ userId: '', photo: '', displayName: '' });
  useEffect(() => {
    const refresh = () => {
      let photo = '';
      let displayName = '';
      try {
        const settings = JSON.parse(localStorage.getItem(`ecobox.profile.${user.userId}`) ?? '{}');
        if (typeof settings.photoDataUrl === 'string' && /^data:image\/(jpeg|png|webp|gif);base64,/.test(settings.photoDataUrl)) photo = settings.photoDataUrl;
        if (typeof settings.displayName === 'string') displayName = settings.displayName;
      } catch { /* An unavailable saved photo uses the default avatar. */ }
      setSaved({ userId: user.userId, photo, displayName });
    };
    refresh();
    let active = true;
    loadProfile(user).then(() => { if (active) refresh(); }).catch(() => { /* Keep the last displayed avatar when offline. */ });
    window.addEventListener('ecobox-profile-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      active = false;
      window.removeEventListener('ecobox-profile-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [user.userId]);
  const photo = saved.userId === user.userId ? saved.photo : '';
  const initials = profileInitials(saved.userId === user.userId ? saved.displayName : '', user.name);
  return <span className="grid h-10 w-10 flex-none place-items-center overflow-hidden rounded-full bg-lime text-sm font-semibold text-ink">
    {photo ? <img src={photo} alt="Your profile photo" onError={() => setSaved(current => ({ ...current, photo: '' }))} className="h-full w-full object-cover" /> : initials || <UserRound size={21} aria-hidden="true" />}
  </span>;
}
