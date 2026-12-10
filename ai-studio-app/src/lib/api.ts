/**
 * Typed client for the Java backend (ecobox.WebServerBridge).
 * The browser never decides a business rule: it sends input, Java validates,
 * stores to .txt files and replies. Errors come back as the Java exception's
 * code (e.g. ACCOUNT_BLOCKED) and message.
 *
 * When no Java server answers (the Vercel/static build), requests fall back to
 * an in-browser demo store with the same rules and show a visible badge.
 */
import { demoRequest } from './demoApi';
import { calendarIcs } from './calendar';

export type Role = 'STUDENT' | 'ADMIN';
export type ProfileSettings = { displayName: string; photoDataUrl: string; emailUpdates: boolean; productUpdates: boolean; publicImpact: boolean; compactView: boolean };

export interface Rules {
  borrowHours: number;
  blockHours: number;
  pointsPerReturn: number;
  gramsPerCycle: number;
  depositRm: number;
  studentEmailDomain: string;
}

export interface AppConfig {
  externalServicesMode?: 'mock' | 'live';
  photoCheckMode?: 'gemini' | 'mock';
  visionModel?: string;
  mapsApiKey: string;
  aiConfigured: boolean;
  googleRoutes?: boolean;
  picPhone: string;
  rules: Rules;
  tiers: { name: string; points: number }[];
  /** Single pilot hub (KPS / KK1 hub, One Stop Centre). */
  hubLocId?: string;
  hubName?: string;
  hubZone?: string;
  hubLat?: number;
  hubLng?: number;
  /** Email reminder cadence (days after borrow). */
  reminderDays?: number[];
  warningDays?: number[];
  finalWarningDay?: number;
  whatsappUrl?: string;
}

/** A residential college. KK9 and KK13 have no borrowing hub. */
export interface College {
  code: string;
  short: string;
  name: string;
  lat: number;
  lng: number;
  borrowed: number;
  returned: number;
  members: number;
  hub: boolean;
  rank: number;
}

export interface Stats {
  boxesTotal: number;
  boxesAvailable: number;
  boxesOut: number;
  boxesOverdue?: number;
  stockAtStalls: number;
  stalls: number;
  cycles: number;
  onTimeReturns: number;
  onTimeRate: number;
  plasticG: number;
  students: number;
  blocked: number;
}

export interface Stall {
  locId: string;
  name: string;
  zone: string;
  lat: number;
  lng: number;
  stock: number;
  openHours: string;
  returns: number;
  walkMeters?: number;
  walkMinutes?: number;
}

export interface LeagueRow {
  rank: number;
  kkCode: string;
  returns: number;
  plasticG: number;
  members: number;
}

export type RecordStatus = 'BORROWING' | 'RETURNED' | 'OVERDUE_RESOLVED';

export interface BorrowRecord {
  recordId: string;
  userId: string;
  containerId: string;
  borrowLocId: string;
  borrowLocName: string;
  returnLocId: string;
  returnLocName: string;
  borrowTime: number;
  dueTime: number;
  dueLabel?: string;
  googleCalendarUrl?: string;
  emailStatus?: 'PENDING' | 'SENT' | 'MOCK' | 'NOT_QUEUED';
  blockTime: number;
  returnTime: number;
  onTime: boolean;
  status: RecordStatus;
}

export interface ReturnPhoto {
  recordId: string;
  containerId: string;
  studentName: string;
  studentEmail: string;
  returnedAt: number;
  returnLocId: string;
}

export interface User {
  role: Role;
  homePath: string;
  userId: string;
  name: string;
  email: string;
  kkCode: string;
  canBorrow: boolean;
  // students
  points?: number;
  plasticG?: number;
  cycles?: number;
  returnCount?: number;
  borrowCount?: number;
  status?: 'ACTIVE' | 'BLOCKED';
  tier?: string;
  tierIndex?: number;
  pointsToNextTier?: number;
  streak?: number;
  kkRank?: number;
  picPhone?: string;
  openRecord?: BorrowRecord | null;
  history?: BorrowRecord[];
  // admins
  adminRole?: string;
  phone?: string;
}

export interface StudentSummary {
  userId: string;
  name: string;
  email: string;
  kkCode: string;
  points: number;
  plasticG: number;
  cycles: number;
  status: 'ACTIVE' | 'BLOCKED';
}

export interface EsgReportData {
  file: string;
  content: string;
  demo?: boolean;
}

export interface AdminOverview {
  stats: Stats;
  open: { record: BorrowRecord; studentName: string; studentEmail: string; hoursOut: number }[];
  blocked: { student: StudentSummary; record: BorrowRecord | null }[];
  locations: Stall[];
  league: LeagueRow[];
  students: StudentSummary[];
}

export interface AssistantReply {
  reply: string;
  source: 'ai' | 'offline';
  note: string;
  usedLocation: boolean;
}

export type ReminderKind = 'REMINDER' | 'WARNING' | 'FINAL_WARNING';

/** One email Java has queued for an open loan (day 1-3 reminder, daily warning from day 4, final on day 10). */
export interface Reminder {
  recordId: string;
  userId: string;
  studentName: string;
  email: string;
  containerId: string;
  loanDay: number;
  kind: ReminderKind;
  subject: string;
  body: string;
  scheduledAt: string;
  overdueDays: number;
}

export interface RemindersResponse {
  emailConfigured: boolean;
  reminderDays: number[];
  warningDays: number[];
  finalWarningDay: number;
  hubName: string;
  whatsappUrl: string;
  reminders: Reminder[];
  /** True when the reply came from the in-browser demo store. */
  demo?: boolean;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const TOKEN_KEY = 'ecobox.token.v2';

export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setToken(token: string): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode: session lasts for this tab only */
  }
}

type Params = Record<string, string | number | undefined | null>;

let demoMode = false;
let javaBackendConfirmed = false;

/** Static-host demos are separate from a local/previously connected Java application. */
export function canUseDemoFallback(): boolean {
  if (import.meta.env.VITE_BACKEND_MODE === 'java') return false;
  const host = window.location.hostname.toLowerCase();
  return !javaBackendConfirmed && !['localhost', '127.0.0.1', '::1', '[::1]'].includes(host);
}

/** Expired protected requests clear their session, without affecting a newer login. */
export function notifySessionExpired(token: string): void {
  if (token && token === getToken()) {
    setToken('');
    window.dispatchEvent(new Event('ecobox-session-expired'));
  }
}
const demoListeners = new Set<(value: boolean) => void>();

/** True once the first request failed to reach a Java backend. */
export function isDemoMode(): boolean {
  return demoMode;
}

export function subscribeDemoMode(listener: (value: boolean) => void): () => void {
  demoListeners.add(listener);
  return () => {
    demoListeners.delete(listener);
  };
}

function enableDemoMode(): void {
  if (demoMode) return;
  demoMode = true;
  for (const listener of demoListeners) listener(true);
}

/** Switches to the in-browser demo backend (used by the streaming chat fallback). */
export function enterDemoMode(): void {
  if (import.meta.env.VITE_BACKEND_MODE === 'java') throw new ApiError('OFFLINE', 'This assignment build requires the Java backend.', 0);
  enableDemoMode();
}

export function enterAutomaticDemoMode(): void {
  if (!canUseDemoFallback()) throw new ApiError('OFFLINE', 'Cannot reach the EcoBox Java backend. Restart it and retry. Your transaction was not confirmed.', 0);
  enableDemoMode();
}

function encode(params: Params): string {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') body.set(key, String(value));
  }
  return body.toString();
}

export async function request<T>(path: string, options: { method?: 'GET' | 'POST'; params?: Params; signal?: AbortSignal } = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let url = path;
  let body: string | undefined;
  if (options.params) {
    if (method === 'GET') {
      const query = encode(options.params);
      if (query) url += `?${query}`;
    } else {
      body = encode(options.params);
      headers['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8';
    }
  }
  if (demoMode) return demoRequest(path, method, options.params) as Promise<T>;
  let response: Response;
  try {
    response = await fetch(url, { method, headers, body, signal: options.signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    // Static hosting (Vercel) has no Java process: switch to the browser demo.
    if (path.startsWith('/api/') && canUseDemoFallback() && method === 'GET') {
      enableDemoMode();
      return demoRequest(path, method, options.params) as Promise<T>;
    }
    throw new ApiError('OFFLINE', 'Cannot reach the EcoBox server. Is the Java backend running?', 0);
  }
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // A static host answers /api/* with its 404 page or the SPA's index.html.
    if (path.startsWith('/api/') && canUseDemoFallback() && method === 'GET') {
      enableDemoMode();
      return demoRequest(path, method, options.params) as Promise<T>;
    }
    throw new ApiError('BAD_RESPONSE', 'The server sent an unexpected reply.', response.status);
  }
  const payload = data as { ok?: boolean; code?: string; error?: string };
  if (!response.ok || payload.ok === false) {
    if (response.status === 401 && !path.startsWith('/api/auth/')) notifySessionExpired(token);
    throw new ApiError(payload.code ?? 'ERROR', payload.error ?? 'Something went wrong.', response.status);
  }
  if (path === '/api/config' && (data as { externalServicesMode?: string }).externalServicesMode) javaBackendConfirmed = true;
  return data as T;
}

type Loc = { lat: number; lng: number } | null | undefined;

const locParams = (loc: Loc): Params => (loc ? { lat: loc.lat.toFixed(6), lng: loc.lng.toFixed(6) } : {});

export const api = {
  config: () => request<AppConfig & { ok: true }>('/api/config'),
  stats: () => request<{ stats: Stats }>('/api/stats').then((r) => r.stats),
  locations: (loc?: Loc) => request<{ locations: Stall[] }>('/api/locations', { params: locParams(loc) }).then((r) => r.locations),
  league: () => request<{ league: LeagueRow[] }>('/api/league').then((r) => r.league),
  colleges: () => request<{ colleges: College[] }>('/api/colleges').then((r) => r.colleges),
  collegeActivity: () => request<{ colleges: College[] }>('/api/college-activity').then((r) => r.colleges),

  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', { method: 'POST', params: { email, password } }),
  register: (input: { name: string; email: string; kkCode: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/register', { method: 'POST', params: input }),
  updateCollege: (kkCode: string) => request<{ user: User }>('/api/me/college', { method: 'POST', params: { kkCode } }),
  preferences: () => request<{ emailUpdates: boolean }>('/api/me/preferences'),
  profile: () => request<{ stored: boolean; profile: ProfileSettings }>('/api/me/profile'),
  saveProfile: (profile: ProfileSettings) => request<{ stored: boolean; profile: ProfileSettings }>('/api/me/profile', {
    method: 'POST', params: { ...profile, emailUpdates: String(profile.emailUpdates), productUpdates: String(profile.productUpdates), publicImpact: String(profile.publicImpact), compactView: String(profile.compactView) },
  }),
  savePreferences: (emailUpdates: boolean) => request<{ emailUpdates: boolean }>('/api/me/preferences', { method: 'POST', params: { emailUpdates: String(emailUpdates) } }),
  setHubStock: (locId: string, stock: number) => request<{ locations: Stall[] }>('/api/admin/hub-stock', { method: 'POST', params: { locId, stock } }),
  logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
  me: () => request<{ user: User }>('/api/me').then((r) => r.user),

  borrow: (containerId: string, locId: string) =>
    request<{ record: BorrowRecord; user: User }>('/api/borrow', { method: 'POST', params: { containerId, locId } }),
  returnBox: (locId: string, photoHash: string, photo?: string) =>
    request<{ record: BorrowRecord; user: User; pointsEarned: number; onTime: boolean; verification?: { containsContainer: boolean; mode: string; result?: 'Yes' | 'No' } }>('/api/return', {
      method: 'POST',
      params: { locId, photoHash, photo },
    }),
  ask: (question: string, loc?: Loc) =>
    request<AssistantReply>('/api/assistant', { method: 'POST', params: { question, ...locParams(loc) } }),

  adminOverview: () => request<AdminOverview>('/api/admin/overview'),
  sweep: () => request<{ blocked: number }>('/api/admin/sweep', { method: 'POST' }),
  unblock: (studentEmail: string, locId?: string) =>
    request<{ record: BorrowRecord | null }>('/api/admin/unblock', { method: 'POST', params: { studentEmail, locId } }),
  esgReport: () => request<EsgReportData>('/api/admin/report/esg', { method: 'POST' }),
  summary: () => request<{ reply: string; source: 'ai' | 'offline'; note: string }>('/api/admin/summary', { method: 'POST' }),
  reminders: () => request<RemindersResponse & { ok: true }>('/api/admin/reminders'),
  /** mode=send emails through Java/Resend; mode=mark records a mail sent by hand. */
  sendReminder: (recordId: string, loanDay: number, mode: 'send' | 'mark' = 'send') =>
    request<{ delivery: 'sent' | 'marked'; reminder: Reminder }>('/api/admin/reminders/send', {
      method: 'POST',
      params: { recordId, loanDay, mode },
    }),
  /** One email for a student: all their due reminders stacked together. */
  sendReminderStack: (email: string) =>
    request<{ delivery: 'sent'; count: number; email: string }>('/api/admin/reminders/send-stacked', {
      method: 'POST',
      params: { email },
    }),

  /** Latest returned boxes that came with a photo, newest first (admin only). */
  listReturnPhotos: () => request<{ photos: ReturnPhoto[] }>('/api/admin/return-photos').then((r) => r.photos),
};

/**
 * Loads one return photo as an object URL for the admin gallery.
 * The image endpoint needs the admin token, so it cannot be a plain <img src>.
 * Callers must URL.revokeObjectURL when done.
 */
export async function returnPhotoUrl(recordId: string): Promise<string> {
  if (isDemoMode()) {
    const res = (await demoRequest('/api/admin/return-photo', 'GET', { id: recordId })) as { dataUrl: string };
    return res.dataUrl;
  }
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api/admin/return-photo?id=${encodeURIComponent(recordId)}`, {
    headers,
    cache: 'no-store',
  });
  if (!res.ok) throw new ApiError('PHOTO_UNAVAILABLE', 'That photo is no longer available.', res.status);
  return URL.createObjectURL(await res.blob());
}

/** Authenticated RFC 5545 download; the browser-only demo creates a local event. */
export async function downloadCalendar(record: BorrowRecord): Promise<void> {
  let blob: Blob;
  if (isDemoMode()) {
    blob = new Blob([calendarIcs(record)], { type: 'text/calendar;charset=utf-8' });
  } else {
    const response = await fetch(`/api/borrow/calendar?id=${encodeURIComponent(record.recordId)}`, { headers: { Authorization: `Bearer ${getToken()}` } });
    if (!response.ok) throw new Error('Calendar unavailable');
    blob = await response.blob();
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = 'ecobox-due.ics'; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
