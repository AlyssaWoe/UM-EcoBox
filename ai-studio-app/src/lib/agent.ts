import { ApiError, enterAutomaticDemoMode as enterDemoMode, getToken, isDemoMode, notifySessionExpired, request } from './api';
import type { College } from './api';
import { streamDemoChat } from './demoApi';

/* ---------- Tool cards (shapes produced by the Java tools) ---------- */

export interface StallInfo {
  locId: string;
  name: string;
  zone: string;
  lat: number;
  lng: number;
  stock: number;
  openHours: string;
  openNow: boolean;
  meters?: number;
  minutes?: number;
  routeSource?: 'google' | 'osm' | 'estimate';
}

export interface RouteCard {
  kind: 'route';
  purpose: 'borrow' | 'return';
  from: { lat: number; lng: number; label: string; source: 'gps' | 'place' };
  to: StallInfo;
  meters: number;
  minutes: number;
  eta: string;
  routeSource: 'google' | 'osm' | 'estimate';
  polyline: string;
  alternatives: StallInfo[];
  destination?: string;
  deadline?: { containerId: string; dueAt: string; dueTime: number; secondsLeft: number; makesIt: boolean; blockAt: string };
}

export interface BoxCard {
  kind: 'box';
  accountStatus: string;
  holding: boolean;
  containerId?: string;
  borrowedAt?: string;
  borrowTime?: number;
  dueTime?: number;
  blockTime?: number;
  state?: 'ON_TIME' | 'LATE' | 'BLOCKED';
  picPhone: string;
}

export interface ImpactCard {
  kind: 'impact';
  points: number;
  tier: string;
  toNext: number;
  plasticG: number;
  cycles: number;
  streak: number;
  kkCode: string;
  rank: number;
  leagueSize: number;
  leader: string;
}

export type ToolCard =
  | RouteCard
  | BoxCard
  | ImpactCard
  | { kind: 'stalls'; items: StallInfo[] }
  | { kind: 'sources'; items: { id: string; title: string; text: string }[] }
  | { kind: 'note'; noteId: string; noteKind: string; text: string }
  | { kind: 'notes'; items: { noteId: string; noteKind: string; text: string; time: number }[] }
  | { kind: 'confirm_borrow'; containerId: string; locId: string; stallName: string; stock: number; depositRm: number; dueAt: string }
  | { kind: 'colleges'; items: College[] }
  | { kind: 'location_request'; reason: string; places: string[] };

export interface ToolRun {
  id: string;
  tool: string;
  label: string;
  state: 'running' | 'done';
  ok?: boolean;
  code?: string;
  summary?: string;
  card?: ToolCard | null;
}

/* ---------- Stream events (one JSON object per line) ---------- */

export type AgentEvent =
  | { type: 'session'; sessionId: string; title: string }
  | { type: 'user'; messageId: string }
  | { type: 'start'; messageId: string }
  | { type: 'status'; stage: 'thinking' | 'tool' | 'writing'; label: string }
  | ({ type: 'tool'; name?: string } & ToolRun)
  | { type: 'delta'; text: string }
  | { type: 'replace'; text: string }
  | { type: 'error'; code: string; message: string }
  | { type: 'done'; messageId: string; status: MessageStatus; source: 'ai' | 'offline'; note: string };

export type MessageStatus = 'OK' | 'STREAMING' | 'STOPPED' | 'ERROR' | 'REPLACED';

export interface StoredMessage {
  messageId: string;
  role: 'user' | 'assistant';
  status: MessageStatus;
  time: number;
  content: string;
  tools: ToolRun[];
}

export interface SessionSummary {
  sessionId: string;
  title: string;
  updatedAt: number;
}

export interface ChatInput {
  sessionId: string;
  message?: string;
  regenerate?: boolean;
  location?: { lat: number; lng: number } | null;
}

/**
 * Sends one message and streams the reply. Each NDJSON line is parsed and
 * handed to onEvent as soon as it arrives. Abort the signal to stop reading;
 * call stopChat() as well so Java stops generating and saves the partial reply.
 */
export async function streamChat(input: ChatInput, onEvent: (e: AgentEvent) => void, signal: AbortSignal): Promise<void> {
  const requestToken = getToken();
  const body = new URLSearchParams();
  if (input.sessionId) body.set('sessionId', input.sessionId);
  if (input.message) body.set('message', input.message);
  if (input.regenerate) body.set('regenerate', '1');
  if (input.location) {
    body.set('lat', input.location.lat.toFixed(6));
    body.set('lng', input.location.lng.toFixed(6));
  }
  if (isDemoMode()) {
    await streamDemoChat(input, onEvent, signal);
    return;
  }
  let response: Response;
  try {
    response = await fetch('/api/agent/chat', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${requestToken}`,
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: body.toString(),
      signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') return;
    // No Java backend (static host or it is not running): answer in the browser.
    enterDemoMode();
    await streamDemoChat(input, onEvent, signal);
    return;
  }
  if (!response.ok || !response.body) {
    let message = '';
    let code = 'ERROR';
    try {
      const data = (await response.json()) as { code?: string; error?: string };
      message = data.error ?? '';
      code = data.code ?? code;
    } catch {
      /* not JSON: a static host's 404 page or the SPA index.html */
    }
    if (!message) {
      enterDemoMode();
      await streamDemoChat(input, onEvent, signal);
      return;
    }
    if (response.status === 401) notifySessionExpired(requestToken);
    throw new ApiError(code, message, response.status);
  }
  if (/text\/html/i.test(response.headers.get('content-type') ?? '')) {
    // A static host answered 200 with the SPA shell instead of an NDJSON stream.
    enterDemoMode();
    await streamDemoChat(input, onEvent, signal);
    return;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (line) {
          try {
            onEvent(JSON.parse(line) as AgentEvent);
          } catch {
            /* ignore a malformed line rather than break the chat */
          }
        }
        newline = buffer.indexOf('\n');
      }
    }
  } catch (err) {
    if ((err as Error).name !== 'AbortError') throw err;
  }
}

export const agentApi = {
  stop: (sessionId: string) => request<{ stopped: boolean }>('/api/agent/stop', { method: 'POST', params: { sessionId } }),
  sessions: () => request<{ sessions: SessionSummary[] }>('/api/agent/sessions').then((r) => r.sessions),
  session: (id: string) =>
    request<{ session: { sessionId: string; title: string }; messages: StoredMessage[] }>('/api/agent/session', { params: { id } }),
  deleteSession: (id: string) => request<{ ok: true }>('/api/agent/session/delete', { method: 'POST', params: { id } }),
  notes: () =>
    request<{ notes: { noteId: string; kind: string; text: string; time: number }[] }>('/api/agent/notes').then((r) => r.notes),
  deleteNote: (noteId: string) => request<{ ok: true }>('/api/agent/notes/delete', { method: 'POST', params: { noteId } }),
};

/** Decodes a Google encoded polyline into lat/lng points. */
export function decodePolyline(encoded: string): { lat: number; lng: number }[] {
  const points: { lat: number; lng: number }[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    for (const axis of [0, 1]) {
      let result = 0;
      let shift = 0;
      let b: number;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20 && index < encoded.length);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta;
      else lng += delta;
    }
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}
