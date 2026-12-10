import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, getToken, setToken, type AppConfig, type User } from './api';

interface SessionValue {
  user: User | null;
  /** True until the stored token has been checked with the server. */
  checking: boolean;
  config: AppConfig | null;
  backendDown: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: { name: string; email: string; kkCode: string; password: string }) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  setUser: (user: User) => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [checking, setChecking] = useState(() => Boolean(getToken()));
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [backendDown, setBackendDown] = useState(false);

  useEffect(() => {
    const expired = () => setUserState(null);
    window.addEventListener('ecobox-session-expired', expired);
    return () => window.removeEventListener('ecobox-session-expired', expired);
  }, []);

  useEffect(() => {
    api
      .config()
      .then((c) => {
        setConfig(c);
        setBackendDown(false);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.code === 'OFFLINE') setBackendDown(true);
      });
  }, []);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUserState(null);
      setChecking(false);
      return;
    }
    try {
      setUserState(await api.me());
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setToken('');
        setUserState(null);
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const result = await api.login(email, password);
    setToken(result.token);
    setUserState(result.user);
    return result.user;
  }, []);

  const register = useCallback(async (input: { name: string; email: string; kkCode: string; password: string }) => {
    const result = await api.register(input);
    setToken(result.token);
    setUserState(result.user);
    return result.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* already logged out on the server */
    }
    setToken('');
    setUserState(null);
  }, []);

  const value = useMemo<SessionValue>(
    () => ({ user, checking, config, backendDown, login, register, logout, refresh, setUser: setUserState }),
    [user, checking, config, backendDown, login, register, logout, refresh]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
