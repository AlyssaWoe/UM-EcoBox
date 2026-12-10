import { MessageCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { User } from '../../lib/api';
import type { useGeo } from '../../lib/geo';
import { AgentChat } from './AgentChat';

/** Keep the chat mounted while minimized so the draft, conversation and stream survive. */
export function FloatingEcoChat({ user, geo }: { user: User; geo: ReturnType<typeof useGeo> }) {
  const [open, setOpen] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const opened = useRef(false);

  useEffect(() => {
    if (open) {
      opened.current = true;
      panel.current?.querySelector<HTMLButtonElement>('[aria-label="Minimize Ask EcoBox"]')?.focus();
    } else if (opened.current) launcher.current?.focus();
  }, [open]);

  return <>
    <button ref={launcher} hidden={open} type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="ask-ecobox-popup" aria-label="Open Ask EcoBox"
      className="fixed right-4 bottom-[calc(92px+env(safe-area-inset-bottom))] z-[60] flex items-center gap-2.5 rounded-full border border-lime/50 bg-ink px-5 py-3.5 font-semibold text-paper shadow-[0_10px_35px_-8px_rgb(19_37_27/0.55)] hover:bg-leaf md:right-6 md:bottom-6">
      <MessageCircle size={23} className="text-lime" aria-hidden="true" /> Ask EcoBox
    </button>
    <div ref={panel} id="ask-ecobox-popup" hidden={!open} role="dialog" aria-modal="false" aria-label="Ask EcoBox chat"
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); } }}
      className="fixed inset-x-3 bottom-[calc(92px+env(safe-area-inset-bottom))] z-[60] h-[min(620px,calc(100dvh-var(--header-h)-128px))] rounded-[24px] shadow-[0_18px_65px_-15px_rgb(19_37_27/0.5)] md:left-auto md:right-6 md:bottom-6 md:h-[min(640px,calc(100dvh-var(--header-h)-48px))] md:w-[440px]">
      <AgentChat user={user} geo={geo} active={open} onMinimize={() => setOpen(false)} className="h-full" />
    </div>
  </>;
}
