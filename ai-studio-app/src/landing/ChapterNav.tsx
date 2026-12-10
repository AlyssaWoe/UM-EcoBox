import { ChevronDown } from 'lucide-react';
import { cx } from '../lib/format';

interface Props {
  /** One label per chapter (shown above the bar when `showLabels`, always used for screen readers). */
  labels: string[];
  active: number;
  onGo: (index: number) => void;
  onNext: () => void;
  tone?: 'light' | 'dark';
  showLabels?: boolean;
  nextLabel?: string;
  className?: string;
}

/**
 * Clickable chapter steps plus a "Next" button for the pinned landing
 * sections. They glide the page to the chapter, so tapping and scrolling
 * drive exactly the same animation.
 */
export function ChapterNav({ labels, active, onGo, onNext, tone = 'light', showLabels = false, nextLabel = 'Next', className }: Props) {
  const dark = tone === 'dark';
  const last = active >= labels.length - 1;
  return (
    <div className={cx('flex min-w-0 items-end gap-3', className)}>
      <ol className="flex min-w-0 flex-1 gap-1.5" aria-label="Steps">
        {labels.map((label, i) => (
          <li key={label} className="min-w-0 flex-1">
            <button
              type="button"
              data-chapter-control
              onClick={() => onGo(i)}
              aria-current={i === active ? 'step' : undefined}
              aria-label={`Step ${i + 1} of ${labels.length}: ${label}`}
              className="group block w-full py-2 text-left outline-none"
            >
              {showLabels && (
                <span
                  className={cx(
                    'mb-1.5 block font-mono text-[11.5px] break-words whitespace-normal transition-colors duration-500',
                    i <= active ? (dark ? 'text-paper' : 'text-ink') : dark ? 'text-paper/75' : 'text-ink-3',
                    'group-hover:underline'
                  )}
                >
                  {label}
                </span>
              )}
              <span
                className={cx(
                  'block h-1 rounded-full transition-colors duration-500 group-focus-visible:ring-2 group-focus-visible:ring-lime',
                  i <= active ? (dark ? 'bg-lime' : 'bg-ink') : dark ? 'bg-paper/15 group-hover:bg-paper/35' : 'bg-line-strong group-hover:bg-ink/40'
                )}
              />
            </button>
          </li>
        ))}
      </ol>
      <button
        type="button"
        data-chapter-control
        onClick={onNext}
        className={cx(
          'flex flex-none items-center gap-1 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors',
          dark ? 'border-paper/25 text-paper/80 hover:bg-paper/10' : 'border-line-strong text-ink-2 hover:bg-paper-2'
        )}
      >
        {last ? 'Continue' : nextLabel}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
