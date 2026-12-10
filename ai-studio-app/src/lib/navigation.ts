import type { User } from './api';

interface NavigationItem {
  to: string;
  label: string;
  icon: 'home' | 'map' | 'student' | 'committee' | 'login';
  end: boolean;
}

/** Keep the account destination on every page, including the homepage. */
export function mainNavigation(user: Pick<User, 'role' | 'status'> | null): NavigationItem[] {
  const items: NavigationItem[] = [
    { to: '/', label: 'Home', icon: 'home', end: true },
    { to: '/map', label: 'Map', icon: 'map', end: false },
  ];
  if (user?.role === 'ADMIN') {
    items.push({ to: '/admin', label: 'Committee Console', icon: 'committee', end: false });
  } else if (user?.role === 'STUDENT') {
    // A blocked account keeps navigation; the borrowing rules still apply on its dashboard.
    items.push({ to: '/student', label: 'My Box', icon: 'student', end: false });
  } else {
    items.push({ to: '/login', label: 'Log in', icon: 'login', end: false });
  }
  return items;
}
