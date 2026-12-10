import { motion } from 'motion/react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ErrorNotice, Spinner } from '../components/ui';
import { ApiError, type User } from '../lib/api';
import { COLLEGES } from '../lib/campus';
import { cx } from '../lib/format';
import { useSession } from '../lib/session';

const DEMO = [
  { label: 'Student', email: 'u2301234@siswa.um.edu.my', note: 'Wu Xinyi · KK1' },
  { label: 'Student (blocked)', email: 'u2309999@siswa.um.edu.my', note: 'Mei Ling · KK13' },
  { label: 'Student (Gmail test)', email: 'wonderlands5679@gmail.com', note: 'Alyssa Test · email reminders' },
  { label: 'Committee', email: 'admin@um.edu.my', note: 'Recycle Club PIC' },
];

export default function LoginPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, login, register } = useSession();
  const mode = params.get('mode') === 'register' ? 'register' : 'login';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [kkCode, setCollege] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  // Keep header links, phone navigation and account tabs on the same form.
  const setMode = (nextMode: 'login' | 'register') => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (nextMode === 'register') next.set('mode', 'register');
      else next.delete('mode');
      return next;
    }, { replace: true });
  };

  useEffect(() => {
    setError(null);
  }, [mode]);

  const goHome = (u: User) => {
    const next = params.get('next') ?? '';
    const allowed = u.role === 'ADMIN' ? ['/admin', '/map', '/'] : ['/student', '/map', '/'];
    navigate(allowed.includes(next) ? next : u.homePath, { replace: true });
  };

  useEffect(() => {
    if (user) goHome(user);
  }, [user]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = mode === 'login' ? await login(email, password) : await register({ name, email, kkCode, password });
      goHome(u);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('ERROR', 'Something went wrong.', 0));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-var(--header-h))] max-w-[1240px] items-start gap-10 px-4 pt-8 pb-20 sm:px-6 lg:grid-cols-[1fr_440px] lg:items-center lg:gap-16 lg:pt-4">
      <section className="order-2 hidden lg:order-1 lg:block" aria-hidden="true">
        <p className="eyebrow">Universiti Malaya · EcoBox</p>
        <h1 className="display mt-5 text-[clamp(48px,6vw,88px)] font-medium">
          One box.
          <br />
          <span className="italic">Every</span> lunch.
          <br />
          <span className="mark">Zero</span> bin.
        </h1>
        <p className="mt-6 max-w-[44ch] text-[17px] leading-relaxed text-ink-2">
          Your account keeps your 3-day loan, your points and your KK’s place in the Green League. The deposit
          stays at a participating KK counter.
        </p>
      </section>

      <motion.section
        className="order-1 lg:order-2"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', bounce: 0, duration: 0.5 }}
      >
        <div className="card p-6 sm:p-8">
          <div className="grid grid-cols-2 rounded-full bg-paper-2 p-1" role="tablist" aria-label="Account">
            {(['login', 'register'] as const).map((m) => (
              <button
                key={m}
                role="tab"
                type="button"
                aria-selected={mode === m}
                onClick={() => {
                  setMode(m);
                  setError(null);
                }}
                className={cx('h-10 rounded-full text-[14px] font-semibold transition-colors', mode === m ? 'bg-ink text-paper' : 'text-ink-2')}
              >
                {m === 'login' ? 'Log in' : 'Create account'}
              </button>
            ))}
          </div>

          <h2 className="display mt-7 text-[34px] font-medium">{mode === 'login' ? 'Welcome back.' : 'Join in 30 seconds.'}</h2>
          <p className="mt-2 text-[14.5px] text-ink-3">
            {mode === 'login' ? 'Use your UM email.' : 'Students only. Use your @siswa.um.edu.my email.'}
          </p>

          <form className="mt-6 grid gap-4" onSubmit={submit} noValidate>
            {mode === 'register' && (
              <div>
                <label htmlFor="name" className="mb-1.5 block text-[13.5px] font-medium">
                  Full name
                </label>
                <input id="name" className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
              </div>
            )}
            <div>
              <label htmlFor="email" className="mb-1.5 block text-[13.5px] font-medium">
                UM email
              </label>
              <input
                id="email"
                type="email"
                inputMode="email"
                className="field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                placeholder="u2301234@siswa.um.edu.my"
                required
              />
            </div>
            {mode === 'register' && (
              <div>
                <label htmlFor="kkCode" className="mb-1.5 block text-[13.5px] font-medium">
                  Residential college (KK)
                </label>
                <select id="kkCode" className="field" value={kkCode} onChange={e => setCollege(e.target.value)} required>
                  <option value="">Choose your residential college</option>
                  {COLLEGES.map(c => <option key={c.code} value={c.code}>{c.name}{!c.hub ? ' · no hub' : ''}</option>)}
                </select>
                <p className="mt-1.5 text-[12.5px] text-ink-3">All KKs can join. KK9 and KK13 residents borrow from the other participating hubs.</p>
              </div>
            )}
            <div>
              <label htmlFor="password" className="mb-1.5 block text-[13.5px] font-medium">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPw ? 'text' : 'password'}
                  className="field pr-12"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={6}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute top-1/2 right-1.5 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:text-ink"
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {mode === 'register' && <p className="mt-1.5 text-[12.5px] text-ink-3">At least 6 characters.</p>}
            </div>

            <ErrorNotice error={error} />

            <button type="submit" className="btn btn-primary mt-1 w-full" disabled={busy}>
              {busy ? <Spinner /> : null}
              {mode === 'login' ? 'Log in' : 'Create my account'}
              {!busy && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </form>
        </div>

        <details className="card mt-4 px-6 py-4 text-[14px]">
          <summary className="cursor-pointer font-medium">Demo accounts for evaluators</summary>
          <p className="mt-2 text-ink-3">
            Password for all: <code className="num rounded bg-paper-2 px-1.5 py-0.5">ecobox123</code>. Tap one to fill the form.
          </p>
          <ul className="mt-3 grid gap-2">
            {DEMO.map((d) => (
              <li key={d.email}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 text-left hover:border-ink"
                  onClick={() => {
                    setMode('login');
                    setEmail(d.email);
                    setPassword('ecobox123');
                    setError(null);
                  }}
                >
                  <span>
                    <span className="block font-semibold">{d.label}</span>
                    <span className="block text-[12.5px] text-ink-3">{d.note}</span>
                  </span>
                  <span className="num truncate text-[12px] text-ink-3">{d.email}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
        <p className="mt-4 text-center text-[13px] text-ink-3">
          Just looking? <Link to="/map" className="font-medium text-ink underline">See the campus map</Link>
        </p>
      </motion.section>
    </div>
  );
}
