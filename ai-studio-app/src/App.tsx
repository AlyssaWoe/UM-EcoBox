import { MotionConfig } from 'motion/react';
import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Footer } from './components/Footer';
import { Header, MainTabBar } from './components/Header';
import { Notice, Spinner } from './components/ui';
import type { Role } from './lib/api';
import { useSession } from './lib/session';
import Landing from './pages/Landing';

const LoginPage = lazy(() => import('./pages/Login'));
const StudentPage = lazy(() => import('./pages/Student'));
const MapPage = lazy(() => import('./pages/MapPage'));
const AdminPage = lazy(() => import('./pages/Admin'));
const ProfilePage = lazy(() => import('./pages/Profile'));

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
      return;
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function PageLoader() {
  return (
    <div className="grid min-h-[60dvh] place-items-center text-ink-3" role="status">
      <span className="flex items-center gap-2 text-[14px]">
        <Spinner /> Loading…
      </span>
    </div>
  );
}

function RequireUser({ children }: { children: ReactNode }) {
  const { user, checking } = useSession();
  const location = useLocation();
  if (checking) return <PageLoader />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  return <>{children}</>;
}

/** Sends visitors to the login page, and each role to its own home. */
function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { user, checking } = useSession();
  const location = useLocation();
  if (checking) return <PageLoader />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (user.role !== role) return <Navigate to={user.homePath} replace />;
  return <>{children}</>;
}

export default function App() {
  const { backendDown } = useSession();
  return (
    <MotionConfig reducedMotion="user">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
        Skip to content
      </a>
      <ScrollToTop />
      <Header />
      {backendDown && (
        <div className="relative z-40 mx-auto max-w-[1240px] px-4 pt-3 sm:px-6">
          <Notice tone="warn" title="The EcoBox Java backend is not running.">
            Start it with <code className="font-mono">start-ecobox.bat</code> (or <code className="font-mono">java/run.bat</code>) and refresh the page. All borrowing, returns and data are managed by the Java programme.
          </Notice>
        </div>
      )}
      <main id="main" className="relative">
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/student"
              element={
                <RequireRole role="STUDENT">
                  <StudentPage />
                </RequireRole>
              }
            />
            <Route
              path="/profile"
              element={<RequireUser><ProfilePage /></RequireUser>}
            />
            <Route
              path="/admin"
              element={
                <RequireRole role="ADMIN">
                  <AdminPage />
                </RequireRole>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <MainTabBar />
    </MotionConfig>
  );
}
