import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUp,
  BookOpen,
  Brain,
  Check,
  History,
  LocateFixed,
  LocateOff,
  MapPin,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Store,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, type User } from '../../lib/api';
import { agentApi, streamChat, type AgentEvent, type MessageStatus, type SessionSummary, type ToolRun } from '../../lib/agent';
import { cx, whenOf } from '../../lib/format';
import type { GeoPoint, GeoState } from '../../lib/geo';
import { useSession } from '../../lib/session';
import { Spinner } from '../ui';
import { ToolCardView } from './ToolCards';

interface UiMessage {
  key: string;
  messageId?: string;
  role: 'user' | 'assistant';
  content: string;
  status: MessageStatus;
  tools: ToolRun[];
  stage?: { stage: string; label: string } | null;
  source?: 'ai' | 'offline';
  error?: string;
}

interface Props {
  user: User;
  geo: { point: GeoPoint | null; state: GeoState; locate: () => void };
  className?: string;
  onMinimize?: () => void;
  active?: boolean;
}

const TOOL_ICONS: Record<string, typeof Store> = {
  find_stall: MapPin,
  plan_return: MapPin,
  get_my_box: Package,
  get_stall: Store,
  search_knowledge: BookOpen,
  get_my_impact: Trophy,
  prepare_borrow: Package,
  save_note: Brain,
  recall_notes: Brain,
  get_colleges: Trophy,
};

/** Suggestions that show off what the agent can actually do, for the student's situation. */
function suggestionsFor(user: User): string[] {
  if (user.status === 'BLOCKED')
    return ['Why can’t I borrow?', 'How do I get unblocked?', 'What happens if I lose the box?', 'How do the reminders work?', 'What does the RM5 deposit cover?', 'Where is the KK hub?'];
  if (user.openRecord)
    return ['When is my box due?', 'Where do I return it?', 'How do I take the return photo?', 'What if I return it late?', 'Can I return it over the weekend?', 'What happens if the box is damaged?'];
  return ['How do I borrow a box?', 'Where is the KK hub?', 'When is the hub open?', 'What does the RM5 deposit cover?', 'How do points and levels work?', 'How do the KK crowns work?'];
}

let keySeq = 0;
const newKey = () => `m${Date.now().toString(36)}${(keySeq++).toString(36)}`;

/**
 * Ask EcoBox: streaming, tool-using assistant. The browser sends only the
 * session id and the new message; Java rebuilds context from its TXT memory,
 * decides which tools to run and streams the answer back as NDJSON events.
 */
export function AgentChat({ user, geo, className, onMinimize, active = true }: Props) {
  const { config } = useSession();
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [sessionId, setSessionId] = useState('');
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [shareLocation, setShareLocation] = useState(true);
  const [panel, setPanel] = useState<'history' | 'memory' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const sessionRef = useRef('');
  const list = useRef<HTMLDivElement>(null);
  const pendingLocationSend = useRef(false);
  const stickToBottom = useRef(true);

  sessionRef.current = sessionId;
  const location = shareLocation && geo.point ? { lat: geo.point.lat, lng: geo.point.lng } : null;

  /* ------------------------------------------------------- history */

  const openSession = useCallback(async (id: string) => {
    setLoadingHistory(true);
    try {
      const res = await agentApi.session(id);
      setSessionId(res.session.sessionId);
      setMessages(
        res.messages.map((m) => ({
          key: m.messageId,
          messageId: m.messageId,
          role: m.role,
          content: m.content,
          status: m.status,
          tools: (m.tools ?? []).map((t) => ({ ...t, state: 'done' as const })),
        }))
      );
    } catch {
      setMessages([]);
      setSessionId('');
    } finally {
      setLoadingHistory(false);
      setPanel(null);
      stickToBottom.current = true;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    agentApi
      .sessions()
      .then((s) => {
        if (!alive) return;
        if (s.length > 0) void openSession(s[0].sessionId);
        else setLoadingHistory(false);
      })
      .catch(() => alive && setLoadingHistory(false));
    return () => {
      alive = false;
      controller.current?.abort();
    };
  }, [openSession]);

  // Keep the newest content in view unless the reader scrolled up.
  useEffect(() => {
    const el = list.current;
    if (active && el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, active]);

  const onScroll = () => {
    const el = list.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  };

  /* -------------------------------------------------------- stream */

  const patchLast = (fn: (m: UiMessage) => UiMessage) =>
    setMessages((ms) => {
      const i = ms.length - 1;
      if (i < 0 || ms[i].role !== 'assistant') return ms;
      const copy = ms.slice();
      copy[i] = fn(copy[i]);
      return copy;
    });

  const onEvent = (e: AgentEvent) => {
    switch (e.type) {
      case 'session':
        setSessionId(e.sessionId);
        break;
      case 'user':
        setMessages((ms) => {
          const copy = ms.slice();
          for (let i = copy.length - 1; i >= 0; i--) {
            if (copy[i].role === 'user') {
              copy[i] = { ...copy[i], messageId: e.messageId };
              break;
            }
          }
          return copy;
        });
        break;
      case 'start':
        patchLast((m) => ({ ...m, messageId: e.messageId }));
        break;
      case 'status':
        patchLast((m) => ({ ...m, stage: { stage: e.stage, label: e.label } }));
        break;
      case 'tool':
        patchLast((m) => {
          const tools = m.tools.slice();
          const idx = tools.findIndex((t) => t.id === e.id);
          const run: ToolRun = { id: e.id, tool: e.tool ?? e.name ?? '', label: e.label, state: e.state, ok: e.ok, code: e.code, summary: e.summary, card: e.card };
          if (idx >= 0) tools[idx] = { ...tools[idx], ...run };
          else tools.push(run);
          return { ...m, tools };
        });
        break;
      case 'delta':
        patchLast((m) => ({ ...m, content: m.content + e.text, stage: m.stage?.stage === 'writing' ? m.stage : { stage: 'writing', label: 'Writing' } }));
        break;
      case 'replace':
        patchLast((m) => ({ ...m, content: e.text }));
        break;
      case 'error':
        patchLast((m) => ({ ...m, error: e.message, status: m.content ? m.status : 'ERROR' }));
        break;
      case 'done':
        patchLast((m) => ({ ...m, status: e.status, source: e.source, stage: null }));
        break;
    }
  };

  const run = async (input: { message?: string; regenerate?: boolean; withLocation?: { lat: number; lng: number } | null }) => {
    const ctrl = new AbortController();
    controller.current = ctrl;
    setStreaming(true);
    setNotice(null);
    stickToBottom.current = true;
    try {
      await streamChat(
        { sessionId: sessionRef.current, message: input.message, regenerate: input.regenerate, location: input.withLocation ?? location },
        onEvent,
        ctrl.signal
      );
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Something went wrong.';
      patchLast((m) => ({ ...m, status: 'ERROR', error: message, stage: null }));
    } finally {
      // Anything still marked as streaming was cut off (Stop pressed or connection closed).
      patchLast((m) => (m.status === 'STREAMING' ? { ...m, status: ctrl.signal.aborted ? 'STOPPED' : 'ERROR', stage: null } : { ...m, stage: null }));
      if (controller.current === ctrl) controller.current = null;
      setStreaming(false);
    }
  };

  const send = (text: string, withLocation?: { lat: number; lng: number } | null) => {
    const message = text.trim();
    if (!message || streaming) return;
    setDraft('');
    setMessages((ms) => [
      ...ms,
      { key: newKey(), role: 'user', content: message, status: 'OK', tools: [] },
      { key: newKey(), role: 'assistant', content: '', status: 'STREAMING', tools: [], stage: { stage: 'thinking', label: 'Thinking' } },
    ]);
    void run({ message, withLocation });
  };

  const regenerate = () => {
    if (streaming) return;
    setMessages((ms) => {
      const copy = ms.slice();
      if (copy.length && copy[copy.length - 1].role === 'assistant') copy.pop();
      return [...copy, { key: newKey(), role: 'assistant', content: '', status: 'STREAMING', tools: [], stage: { stage: 'thinking', label: 'Thinking' } }];
    });
    void run({ regenerate: true });
  };

  const stop = () => {
    const id = sessionRef.current;
    if (id) void agentApi.stop(id).catch(() => undefined);
    controller.current?.abort();
  };

  const newChat = () => {
    if (streaming) stop();
    setMessages([]);
    setSessionId('');
    setPanel(null);
  };

  /* ------------------------------------------------------ location */

  const shareAndRetry = () => {
    setShareLocation(true);
    if (geo.point) {
      send('Use my location', { lat: geo.point.lat, lng: geo.point.lng });
    } else {
      pendingLocationSend.current = true;
      geo.locate();
    }
  };

  useEffect(() => {
    if (!pendingLocationSend.current) return;
    if (geo.point) {
      pendingLocationSend.current = false;
      send('Use my location', { lat: geo.point.lat, lng: geo.point.lng });
    } else if (['denied', 'unsupported', 'timeout', 'unavailable'].includes(geo.state)) {
      pendingLocationSend.current = false;
      setNotice('Location is off for this site. Tap where you are instead, or allow location in your browser settings.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo.point, geo.state]);

  const actions = {
    onShareLocation: shareAndRetry,
    onPickPlace: (place: string) => send(`I'm at ${place}`),
    locating: geo.state === 'asking',
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(draft);
  };

  const lastAssistant = messages.length - 1;
  const empty = messages.length === 0;

  return (
    <section className={cx('card relative flex min-h-0 w-full min-w-0 flex-col overflow-hidden !p-0', className)} aria-label="Ask EcoBox assistant">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <span className="hidden h-9 w-9 flex-none place-items-center rounded-full bg-ink text-lime sm:grid">
          <Sparkles size={17} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">
            Ask EcoBox
            {config && (
              <span
                className={cx(
                  'ml-2 inline-flex translate-y-[-1px] items-center gap-1 rounded-full px-2 py-0.5 align-middle text-[10.5px] font-semibold tracking-wide',
                  config.aiConfigured ? 'bg-lime-2 text-leaf' : 'bg-paper-2 text-ink-3'
                )}
                title={
                  config.aiConfigured
                    ? 'AI model connected: answers are written by the model, using live EcoBox data'
                    : 'No AI key on this deployment. Answers come from EcoBox\'s built-in planner using the same live data.'
                }
              >
                <span className={cx('h-1.5 w-1.5 rounded-full', config.aiConfigured ? 'bg-leaf' : 'bg-ink-3')} aria-hidden="true" />
                {config.aiConfigured ? 'AI online' : 'Built-in mode'}
              </span>
            )}
          </p>
          <p className="truncate text-[12px] text-ink-3">Checks your box, plans a KK return, remembers what you tell it.</p>
        </div>
        <div className="flex flex-none items-center gap-1">
        <HeaderButton label="Memory" active={panel === 'memory'} onClick={() => setPanel(panel === 'memory' ? null : 'memory')}>
          <Brain size={16} />
        </HeaderButton>
        <HeaderButton label="History" active={panel === 'history'} onClick={() => setPanel(panel === 'history' ? null : 'history')}>
          <History size={16} />
        </HeaderButton>
        <HeaderButton label="New chat" onClick={newChat}>
          <Plus size={16} />
        </HeaderButton>
        {onMinimize && <HeaderButton label="Minimize Ask EcoBox" onClick={onMinimize}><Minus size={17} /></HeaderButton>}
        </div>
      </div>

      <AnimatePresence>
        {panel && (
          <SidePanel key={panel} kind={panel} currentId={sessionId} onClose={() => setPanel(null)} onOpen={(id) => void openSession(id)} onDeleted={(id) => id === sessionId && newChat()} />
        )}
      </AnimatePresence>

      {/* Messages */}
      <div ref={list} onScroll={onScroll} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4" aria-live="polite" aria-busy={streaming}>
        {loadingHistory ? (
          <div className="grid flex-1 place-items-center text-ink-3">
            <Spinner />
          </div>
        ) : empty ? (
          <Welcome name={user.name} suggestions={suggestionsFor(user)} onPick={(s) => send(s)} />
        ) : (
          messages.map((m, i) =>
            m.role === 'user' ? (
              <motion.p
                key={m.key}
                className="max-w-[85%] self-end rounded-[18px] rounded-br-md bg-ink px-3.5 py-2 text-[14px] leading-relaxed whitespace-pre-wrap text-paper"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
              >
                {m.content}
              </motion.p>
            ) : (
              <AssistantMessage
                key={m.key}
                message={m}
                actions={actions}
                canRegenerate={i === lastAssistant && !streaming && m.status !== 'STREAMING'}
                onRegenerate={regenerate}
              />
            )
          )
        )}
      </div>

      {notice && (
        <p className="mx-4 mb-2 flex items-start gap-2 rounded-xl bg-amber-soft px-3 py-2 text-[12.5px] text-ink">
          <AlertTriangle size={14} className="mt-0.5 flex-none text-amber" aria-hidden="true" /> {notice}
        </p>
      )}

      {/* Composer */}
      <form onSubmit={submit} className="border-t border-line p-3">
        {!empty && !streaming && (
          <div className="no-scrollbar -mt-0.5 mb-2 flex gap-1.5 overflow-x-auto pb-0.5">
            {suggestionsFor(user).slice(0, 3).map((s) => (
              <button key={s} type="button" className="chip flex-none !cursor-pointer hover:!bg-lime-2" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <button
            type="button"
            className={cx('grid h-11 w-11 flex-none place-items-center rounded-full border transition-colors', shareLocation && geo.point ? 'border-leaf bg-lime-2 text-leaf' : 'border-line text-ink-3')}
            onClick={() => {
              if (!geo.point) {
                setShareLocation(true);
                geo.locate();
              } else setShareLocation((v) => !v);
            }}
            aria-pressed={shareLocation && Boolean(geo.point)}
            aria-label={shareLocation && geo.point ? 'Location shared with EcoBox (tap to stop)' : 'Share my location with EcoBox'}
            title={shareLocation && geo.point ? 'Location on: used to show your walk to any participating KK hub, never saved' : 'Share location'}
          >
            {geo.state === 'asking' ? <Spinner /> : shareLocation && geo.point ? <LocateFixed size={17} /> : <LocateOff size={17} />}
          </button>
          <label className="sr-only" htmlFor="agent-input">
            Message Ask EcoBox
          </label>
          <textarea
            id="agent-input"
            className="field max-h-[120px] min-h-[44px] flex-1 resize-none !py-2.5 !text-[14.5px]"
            rows={1}
            value={draft}
            maxLength={800}
            placeholder="Message Ask EcoBox…"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send(draft);
              }
            }}
          />
          {streaming ? (
            <button type="button" onClick={stop} className="grid h-11 w-11 flex-none place-items-center rounded-full bg-ink text-paper" aria-label="Stop generating">
              <Square size={14} fill="currentColor" />
            </button>
          ) : (
            <button type="submit" disabled={!draft.trim()} className="grid h-11 w-11 flex-none place-items-center rounded-full bg-ink text-lime transition-opacity disabled:opacity-40" aria-label="Send">
              <ArrowUp size={18} />
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

/* ------------------------------------------------------------ pieces */

function HeaderButton({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={cx('grid h-9 w-9 flex-none place-items-center rounded-full border transition-colors', active ? 'border-ink bg-ink text-paper' : 'border-line text-ink-2 hover:bg-paper-2')}>
      {children}
    </button>
  );
}

function Welcome({ name, suggestions, onPick }: { name: string; suggestions: string[]; onPick: (s: string) => void }) {
  return (
    <div className="my-auto">
      <p className="display text-[26px] leading-tight font-medium">Hi {name.split(' ')[0]}, what do you need?</p>
      <p className="mt-2 max-w-[44ch] text-[13.5px] leading-relaxed text-ink-3">
        I can show how far the KK hub is and draw the walk, check your deadline, plan a return on your way to another KK, prepare a borrow for you to confirm, and remember things you tell me.
      </p>
      <div className="mt-4 grid gap-2">
        {suggestions.map((s, i) => (
          <motion.button
            key={s}
            type="button"
            onClick={() => onPick(s)}
            className="flex items-center justify-between rounded-2xl border border-line bg-paper px-3.5 py-2.5 text-left text-[14px] hover:border-ink"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * i }}
          >
            {s} <ArrowUp size={14} className="rotate-45 text-ink-3" aria-hidden="true" />
          </motion.button>
        ))}
      </div>
    </div>
  );
}

function AssistantMessage({
  message: m,
  actions,
  canRegenerate,
  onRegenerate,
}: {
  message: UiMessage;
  actions: Parameters<typeof ToolCardView>[0]['actions'];
  canRegenerate: boolean;
  onRegenerate: () => void;
}) {
  const live = m.status === 'STREAMING';
  const cards = m.tools.filter((t) => t.state === 'done' && t.card);
  return (
    <motion.div className="flex max-w-[94%] flex-col gap-2 self-start" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
      {m.tools.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Tools used">
          {m.tools.map((t) => (
            <ToolChip key={t.id} run={t} />
          ))}
        </ul>
      )}

      {live && m.stage && !m.content && (
        <p className="flex items-center gap-2 text-[13px] text-ink-3">
          <StageIcon stage={m.stage.stage} />
          <span className="shimmer-text">{m.stage.label}…</span>
        </p>
      )}

      {(m.content || (live && m.stage?.stage === 'writing')) && (
        <div className="rounded-[18px] rounded-bl-md bg-paper-2 px-3.5 py-2.5 text-[14px] leading-relaxed">
          <RichText text={m.content} />
          {live && <span className="stream-caret" aria-hidden="true" />}
        </div>
      )}

      {cards.map((t) => (
        <ToolCardView key={t.id} card={t.card!} actions={actions} />
      ))}

      {m.error && (
        <p className="flex items-center gap-1.5 text-[12.5px] text-chili">
          <AlertTriangle size={13} aria-hidden="true" /> {m.error}
        </p>
      )}

      {!live && (
        <div className="flex items-center gap-2 text-[11.5px] text-ink-3">
          {m.status === 'STOPPED' && <span className="chip !py-0 !text-[10.5px]">Stopped</span>}
          {m.source && <span>{m.source === 'ai' ? 'AI · grounded in live data' : 'Offline mode · answered by Java tools'}</span>}
          {canRegenerate && (
            <button type="button" onClick={onRegenerate} className="flex items-center gap-1 rounded-full px-2 py-1 hover:bg-paper-2 hover:text-ink" aria-label="Regenerate this answer">
              <RotateCcw size={12} aria-hidden="true" /> Regenerate
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}

function StageIcon({ stage }: { stage: string }) {
  if (stage === 'tool') return <Search size={14} className="animate-pulse" aria-hidden="true" />;
  if (stage === 'writing') return <Sparkles size={14} aria-hidden="true" />;
  return (
    <span className="flex gap-0.5" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-ink-3" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />
      ))}
    </span>
  );
}

function ToolChip({ run }: { run: ToolRun }) {
  const Icon = TOOL_ICONS[run.tool] ?? Search;
  const failed = run.state === 'done' && run.ok === false;
  return (
    <motion.li
      className={cx('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px]', failed ? 'border-amber/40 bg-amber-soft' : 'border-line bg-card')}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      title={run.summary}
    >
      {run.state === 'running' ? <Spinner className="!h-3 !w-3" /> : failed ? <AlertTriangle size={12} className="text-amber" /> : <Check size={12} className="text-leaf" />}
      <Icon size={12} aria-hidden="true" />
      <span>{run.label}</span>
    </motion.li>
  );
}

/** Minimal safe formatting: paragraphs, "- " bullets, **bold** and [K03] citations. No HTML is ever injected. */
function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <>
      {blocks.map((block, bi) => {
        const lines = block.split('\n');
        if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
          return (
            <ul key={bi} className="my-1 list-disc pl-5">
              {lines.map((l, li) => (
                <li key={li}>
                  <Inline text={l.replace(/^\s*[-•]\s+/, '')} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={bi} className={cx('whitespace-pre-wrap', bi > 0 && 'mt-2')}>
            <Inline text={block} />
          </p>
        );
      })}
    </>
  );
}

function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[K\d{2}\])/g);
  return (
    <>
      {parts.map((p, i) => {
        if (/^\*\*[^*]+\*\*$/.test(p)) return <strong key={i}>{p.slice(2, -2)}</strong>;
        if (/^\[K\d{2}\]$/.test(p))
          return (
            <span key={i} className="mx-0.5 rounded bg-card px-1 font-mono text-[10.5px] text-ink-2" title="Source in the EcoBox knowledge base">
              {p.slice(1, -1)}
            </span>
          );
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

/* ----------------------------------------------------- history / memory */

function SidePanel({
  kind,
  currentId,
  onClose,
  onOpen,
  onDeleted,
}: {
  kind: 'history' | 'memory';
  currentId: string;
  onClose: () => void;
  onOpen: (id: string) => void;
  onDeleted: (id: string) => void;
}) {
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [notes, setNotes] = useState<{ noteId: string; kind: string; text: string; time: number }[] | null>(null);

  useEffect(() => {
    if (kind === 'history') agentApi.sessions().then(setSessions).catch(() => setSessions([]));
    else agentApi.notes().then(setNotes).catch(() => setNotes([]));
  }, [kind]);

  return (
    <motion.div
      className="absolute inset-x-0 top-[61px] bottom-0 z-20 flex flex-col bg-card/98 backdrop-blur"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.2 }}
    >
      <div className="flex items-center justify-between px-4 py-3">
        <p className="text-[14px] font-semibold">{kind === 'history' ? 'Your conversations' : 'What EcoBox remembers'}</p>
        <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full hover:bg-paper-2" aria-label="Close">
          <X size={16} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {kind === 'history' ? (
          sessions === null ? (
            <Spinner />
          ) : sessions.length === 0 ? (
            <p className="text-[13px] text-ink-3">No conversations yet.</p>
          ) : (
            <ul className="grid gap-1.5">
              {sessions.map((s) => (
                <li key={s.sessionId} className={cx('flex items-center gap-2 rounded-xl border px-3 py-2', s.sessionId === currentId ? 'border-ink' : 'border-line')}>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen(s.sessionId)}>
                    <span className="block truncate text-[13.5px] font-medium">{s.title || 'Conversation'}</span>
                    <span className="block text-[11.5px] text-ink-3">{whenOf(s.updatedAt)}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Delete conversation"
                    className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-chili-soft hover:text-chili"
                    onClick={async () => {
                      await agentApi.deleteSession(s.sessionId).catch(() => undefined);
                      setSessions((list) => (list ?? []).filter((x) => x.sessionId !== s.sessionId));
                      onDeleted(s.sessionId);
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : notes === null ? (
          <Spinner />
        ) : (
          <>
            <p className="mb-3 text-[12.5px] text-ink-3">Notes you asked EcoBox to remember. They are only visible to you and used to personalise answers.</p>
            {notes.length === 0 ? (
              <p className="text-[13px] text-ink-3">Nothing yet. Try “Remember that I usually eat at FSKTM”.</p>
            ) : (
              <ul className="grid gap-1.5">
                {notes.map((n) => (
                  <li key={n.noteId} className="flex items-start gap-2 rounded-xl border border-line px-3 py-2">
                    <span className="chip mt-0.5 !py-0 !text-[10.5px]">{n.kind}</span>
                    <span className="min-w-0 flex-1 text-[13.5px]">{n.text}</span>
                    <button
                      type="button"
                      aria-label="Forget this note"
                      className="grid h-7 w-7 place-items-center rounded-full text-ink-3 hover:bg-chili-soft hover:text-chili"
                      onClick={async () => {
                        await agentApi.deleteNote(n.noteId).catch(() => undefined);
                        setNotes((list) => (list ?? []).filter((x) => x.noteId !== n.noteId));
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </motion.div>
  );
}
