import { Home, LayoutGrid, LogIn, LogOut, Map, UserRound } from 'lucide-react';
import { motion, useMotionValueEvent, useScroll } from 'motion/react';
import { Fragment, useState, useSyncExternalStore } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { isDemoMode, subscribeDemoMode } from '../lib/api';
import { cx } from '../lib/format';
import { useSession } from '../lib/session';
import { mainNavigation } from '../lib/navigation';
import { Logo } from './ui';
import { LandingMenu } from './LandingMenu';
import { ProfileAvatar } from './ProfileAvatar';

const NAV_ICONS = { home: Home, map: Map, student: UserRound, committee: LayoutGrid, login: LogIn };

export function Header() {
  const { user, logout, config } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > 12));
  const demo = useSyncExternalStore(subscribeDemoMode, isDemoMode);
  const onLanding = pathname === '/';
  const items = mainNavigation(user);

  const doLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <motion.header
      className={cx(
        'sticky top-0 z-50 h-[var(--header-h)] transition-[background-color,box-shadow,backdrop-filter] duration-300',
        scrolled || !onLanding ? 'bg-paper/85 shadow-[0_1px_0_var(--color-line)] backdrop-blur-md' : 'bg-transparent'
      )}
    >
      <div className="relative mx-auto flex h-full max-w-[1240px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-2">
          <LandingMenu desktopOnly={!onLanding} />
          <Link to="/" className="rounded-lg" aria-label="UM EcoBox home">
            <Logo />
          </Link>
        </div>

        <nav
          className="absolute top-1/2 left-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border border-line bg-card/92 p-1 shadow-[0_4px_16px_-10px_rgb(19_37_27/0.3)] backdrop-blur-md md:flex"
          aria-label="Laptop navigation"
        >
          {items.filter(item => item.icon !== 'login').map(({ to, label, icon, end }, index) => {
            const Icon = NAV_ICONS[icon];
            return (
              <Fragment key={to}>
                {index > 0 && <span className="h-5 w-px shrink-0 bg-line-strong" aria-hidden="true" />}
                <NavLink
                  to={to}
                  end={end}
                  aria-label={label}
                  title={label}
                  className={({ isActive }) => cx(
                    'inline-flex min-h-[38px] items-center justify-center gap-2 rounded-full px-3.5 text-[14px] font-medium whitespace-nowrap transition-colors',
                    isActive ? 'bg-lime text-ink' : 'text-ink-2 hover:bg-paper-2 hover:text-ink'
                  )}
                >
                  <Icon size={19} aria-hidden="true" />
                  <span className="hidden lg:inline">{label}</span>
                </NavLink>
              </Fragment>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {(demo || config?.externalServicesMode === 'mock') && (
            <span
              className="rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-semibold text-[#6b4508]"
              title={demo ? 'No Java backend on this host — the site is running on its in-browser demo data.' : 'Email and image services are mocked locally. The Java backend manages borrowing data.'}
            >
              {demo ? 'Demo data' : 'Mock services'}
            </span>
          )}
          {user ? (
            <>
              <Link to="/profile" className={cx('rounded-full transition-shadow hover:ring-2 hover:ring-leaf/30', pathname === '/profile' && 'ring-2 ring-leaf')} aria-label="View profile and settings"><ProfileAvatar user={user} /></Link>
              <button type="button" onClick={doLogout} className="btn btn-ghost !min-h-[40px] !px-4 text-[14px]" aria-label="Log out">
                <LogOut size={16} aria-hidden="true" />
                <span className="hidden sm:inline">Log out</span>
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="hidden rounded-full px-3.5 py-2 text-[14.5px] font-medium text-ink-2 hover:text-ink sm:inline-flex md:items-center md:gap-2">
                <LogIn size={19} className="hidden md:block" aria-hidden="true" />
                Log in
              </Link>
              <Link to="/login?mode=register" className="btn btn-primary !min-h-[40px] !px-4 text-[14px]">
                Get started
              </Link>
            </>
          )}
        </div>
      </div>
    </motion.header>
  );
}

/** Keep the original phone navigation below the laptop breakpoint. */
export function MainTabBar() {
  const { user } = useSession();
  const tab = ({ isActive }: { isActive: boolean }) =>
    cx('flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[11.5px] font-medium', isActive ? 'text-ink' : 'text-ink-3');
  const items = mainNavigation(user);
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-50 flex gap-1 rounded-[22px] border border-line bg-card/92 p-1.5 shadow-[0_12px_40px_-12px_rgb(19_37_27/0.35)] backdrop-blur-md md:hidden"
    >
      {items.map(({ to, label, icon, end }) => {
        const Icon = NAV_ICONS[icon];
        return (
        <NavLink key={to} to={to} end={end} className={tab}>
          {({ isActive }) => (
            <>
              <span className={cx('grid h-7 w-12 place-items-center rounded-full transition-colors', isActive && 'bg-lime')}>
                <Icon size={19} aria-hidden="true" />
              </span>
              {label}
            </>
          )}
        </NavLink>
        );
      })}
    </nav>
  );
}
