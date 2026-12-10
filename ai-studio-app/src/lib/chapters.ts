import { animate } from 'motion/react';
import { useCallback, useEffect, type RefObject } from 'react';

/**
 * Chapters for pinned, scroll-driven landing sections.
 *
 * The scroll position is the single source of truth for every animation, so
 * scrolling, swiping, tapping a step, tapping the stage or dragging a slider
 * all move the same thing and the animation looks identical whichever is used:
 *  - wheel / trackpad: one gesture = one chapter, glided smoothly (a fast fling
 *    can never skip a step); touch scrolling stays native
 *  - goTo(i) / next(): glide to a chapter from a click or tap
 *  - scrubTo(p): jump instantly (used while dragging a slider)
 * Before the first stop and after the last one, scrolling is left alone so the
 * reader can leave the section.
 *
 * `stops` are progress values (0..1) measured like Motion's useScroll with
 * offset ['start start', 'end end'].
 */

const QUIET_MS = 120;
let glide: { stop: () => void } | null = null;
let gliding = false;

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Smoothly scrolls the window to `top`; a newer glide cancels the older one. */
export function glideWindowTo(top: number, onDone?: () => void): void {
  glide?.stop();
  const from = window.scrollY;
  const distance = Math.abs(top - from);
  if (distance < 2 || reducedMotion()) {
    window.scrollTo({ top, behavior: 'instant' });
    gliding = false;
    onDone?.();
    return;
  }
  gliding = true;
  glide = animate(from, top, {
    duration: Math.min(1.1, Math.max(0.45, distance / 3000)),
    ease: [0.33, 1, 0.68, 1],
    onUpdate: (v) => window.scrollTo({ top: v, behavior: 'instant' }),
    onComplete: () => {
      gliding = false;
      glide = null;
      onDone?.();
    },
  });
}

function metrics(el: HTMLElement) {
  const range = el.offsetHeight - window.innerHeight;
  const top = el.getBoundingClientRect().top + window.scrollY;
  return { range, top, p: range > 0 ? (window.scrollY - top) / range : 0 };
}

export interface Chapters {
  /** Glide to chapter i. */
  goTo: (index: number) => void;
  /** Glide to the next chapter, or out of the section after the last one. */
  next: () => void;
  /** Jump to a progress value immediately (slider dragging). */
  scrubTo: (progress: number) => void;
}

export function useChapterScroll(ref: RefObject<HTMLElement | null>, stops: readonly number[]): Chapters {
  useEffect(() => {
    if (reducedMotion()) return;
    let waitForQuiet = false;
    let lastWheel = 0;

    const onWheel = (e: WheelEvent) => {
      const el = ref.current;
      if (!el || e.ctrlKey || e.deltaY === 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      // Read longer chapter copy before advancing the page to the next step.
      const overflow = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-chapter-overflow]') : null;
      if (overflow && (e.deltaY > 0
        ? overflow.scrollTop + overflow.clientHeight < overflow.scrollHeight - 1
        : overflow.scrollTop > 1)) return;
      const now = performance.now();
      const sinceLast = now - lastWheel;
      lastWheel = now;
      const { range, p } = metrics(el);
      if (range <= 0 || p < -0.06 || p > 1) return;

      // Swallow the rest of a gesture (wheel spin or trackpad momentum).
      if (gliding) {
        e.preventDefault();
        waitForQuiet = true;
        return;
      }
      if (waitForQuiet) {
        if (sinceLast < QUIET_MS) {
          e.preventDefault();
          return;
        }
        waitForQuiet = false;
      }
      const down = e.deltaY > 0;
      const target = down ? stops.find((s) => s > p + 0.012) : [...stops].reverse().find((s) => s < p - 0.012);
      if (target === undefined) return; // let the reader leave the section
      e.preventDefault();
      const m = metrics(el);
      glideWindowTo(m.top + target * m.range, () => {
        waitForQuiet = true;
      });
    };

    // Any other input takes over immediately.
    const cancel = (e: Event) => {
      if (!glide) return;
      // Clicks on chapter controls start their own glide; don't cancel those.
      if (e.type === 'pointerdown' && (e.target as HTMLElement | null)?.closest('[data-chapter-control]')) return;
      glide.stop();
      glide = null;
      gliding = false;
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', cancel);
    window.addEventListener('pointerdown', cancel);
    window.addEventListener('touchstart', cancel, { passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', cancel);
      window.removeEventListener('pointerdown', cancel);
      window.removeEventListener('touchstart', cancel);
    };
  }, [ref, stops]);

  const goTo = useCallback(
    (index: number) => {
      const el = ref.current;
      if (!el) return;
      const m = metrics(el);
      const stop = stops[Math.max(0, Math.min(stops.length - 1, index))];
      glideWindowTo(m.top + stop * m.range);
    },
    [ref, stops]
  );

  const next = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const m = metrics(el);
    const target = stops.find((s) => s > m.p + 0.012);
    // After the last chapter, continue to whatever comes after the section.
    glideWindowTo(target === undefined ? m.top + el.offsetHeight - 64 : m.top + target * m.range);
  }, [ref, stops]);

  const scrubTo = useCallback(
    (progress: number) => {
      const el = ref.current;
      if (!el) return;
      glide?.stop();
      glide = null;
      gliding = false;
      const m = metrics(el);
      window.scrollTo({ top: m.top + Math.max(0, Math.min(1, progress)) * m.range, behavior: 'instant' });
    },
    [ref]
  );

  return { goTo, next, scrubTo };
}
