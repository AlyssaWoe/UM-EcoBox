import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, Loader2, X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cx } from '../lib/format';

/** The EcoBox mark: a lidded box whose lid doubles as a leaf. */
export function Logo({ className, withWord = true }: { className?: string; withWord?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <rect x="4" y="12" width="24" height="15" rx="5" fill="#13251b" />
        <path d="M6 10.5c3-5.5 12.5-7.5 20-3.5-3.5 2-12.5 4.2-20 3.5Z" fill="#d5f06a" stroke="#13251b" strokeWidth="1.6" strokeLinejoin="round" />
        <rect x="9" y="17" width="14" height="2.4" rx="1.2" fill="#d5f06a" />
      </svg>
      {withWord && (
        <span className="text-[17px] font-semibold tracking-tight">
          UM <span className="display text-[19px] font-semibold italic">EcoBox</span>
        </span>
      )}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx('animate-spin', className)} size={18} aria-hidden="true" />;
}

type Tone = 'error' | 'success' | 'info' | 'warn';

export function Notice({ tone = 'info', title, children, className }: { tone?: Tone; title?: string; children?: ReactNode; className?: string }) {
  const styles: Record<Tone, string> = {
    error: 'bg-chili-soft text-[#7a2413] border-chili/30',
    success: 'bg-lime-2 text-ink border-leaf/25',
    info: 'bg-paper-2 text-ink-2 border-line',
    warn: 'bg-amber-soft text-[#6b4508] border-amber/30',
  };
  const Icon = tone === 'error' ? AlertTriangle : tone === 'success' ? CheckCircle2 : tone === 'warn' ? AlertTriangle : Info;
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('flex gap-3 rounded-2xl border p-3.5 text-[14px] leading-snug', styles[tone], className)}>
      <Icon size={18} className="mt-0.5 flex-none" aria-hidden="true" />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cx(title && 'mt-0.5 opacity-90')}>{children}</div>}
      </div>
    </div>
  );
}

/** Shows the Java exception code next to its message (useful in demos). */
export function ErrorNotice({ error, className }: { error: { code?: string; message: string } | null; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [error]);
  if (!error) return null;
  return (
    <div ref={box}>
    <Notice tone="error" className={className}>
      <span>{error.message}</span>
      {error.code && error.code !== 'OFFLINE' && (
        <span className="ml-2 inline-block rounded-md bg-white/60 px-1.5 py-0.5 font-mono text-[10.5px] tracking-wide text-[#7a2413]">
          {error.code}
        </span>
      )}
    </Notice>
    </div>
  );
}

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  wide?: boolean;
  children: ReactNode;
  /** Prevent closing (e.g. while a request is running). */
  locked?: boolean;
}

/**
 * Bottom sheet on phones, centred dialog on larger screens. Escape and the
 * backdrop close it; focus moves into it and returns afterwards.
 */
export function Sheet({ open, onClose, title, subtitle, children, locked, wide }: SheetProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) onClose();
      if (e.key === 'Tab' && panel.current) {
        const nodes = panel.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        const list = Array.from(nodes).filter((n) => !n.hasAttribute('disabled'));
        if (list.length === 0) return;
        const first = list[0];
        const last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = window.setTimeout(() => panel.current?.querySelector<HTMLElement>('[data-autofocus], input, button')?.focus(), 60);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(t);
      lastFocus.current?.focus?.();
    };
  }, [open, locked, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6">
          <motion.div
            className="absolute inset-0 bg-night/45 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !locked && onClose()}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className={cx(
              'relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:rounded-[28px]',
              wide ? 'sm:max-w-[760px]' : 'sm:max-w-[520px]'
            )}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', bounce: 0, duration: 0.38 }}
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-line-strong sm:hidden" aria-hidden="true" />
            <header className="flex items-start justify-between gap-4 px-6 pt-4 pb-2 sm:pt-6">
              <div>
                <h2 id={titleId} className="display text-[28px] font-medium">
                  {title}
                </h2>
                {subtitle && <p className="mt-1.5 text-[14px] text-ink-3">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={locked}
                className="-mr-2 grid h-11 w-11 flex-none place-items-center rounded-full text-ink-2 hover:bg-paper-2"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </header>
            <div className="overflow-y-auto px-6 pt-2 pb-[calc(24px+env(safe-area-inset-bottom))]">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/** Small labelled number used across dashboards. */
export function Stat({ label, value, hint, className }: { label: string; value: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <div className={cx('min-w-0', className)}>
      <p className="eyebrow">{label}</p>
      <p className="num mt-1.5 text-[30px] leading-none font-medium text-ink">{value}</p>
      {hint && <p className="mt-1.5 text-[13px] text-ink-3">{hint}</p>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} aria-hidden="true" />;
}
