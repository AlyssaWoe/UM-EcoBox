import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';

const IDLE_MS = 3200;

/** True while a pinned chapter section ([data-chapters]) fills the screen. */
function inPinnedSection(): boolean {
  const sections = document.querySelectorAll<HTMLElement>('[data-chapters]');
  for (const el of sections) {
    const r = el.getBoundingClientRect();
    if (r.top <= 80 && r.bottom >= window.innerHeight - 4) return true;
  }
  return false;
}

/**
 * A small caption at the bottom of the screen that appears only when the
 * reader pauses inside an animated section, reminding them that scrolling,
 * tapping the scene or pressing Next all continue the story. It hides as
 * soon as they move again and never blocks taps.
 */
export function IdleHint() {
  const [show, setShow] = useState(false);
  const [touch, setTouch] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    setTouch(window.matchMedia('(pointer: coarse)').matches);
    let timer = 0;
    const arm = () => {
      setShow(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setShow(inPinnedSection()), IDLE_MS);
    };
    arm();
    const events: (keyof WindowEventMap)[] = ['scroll', 'wheel', 'pointerdown', 'keydown', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, arm, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, arm));
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(92px+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 md:bottom-6" aria-live="polite">
      <AnimatePresence>
        {show && (
          <motion.p
            className="flex items-center gap-2 rounded-full border border-line bg-card/95 px-4 py-2 text-[12.5px] font-medium text-ink-2 shadow-[0_10px_30px_-12px_rgb(19_37_27/0.45)] backdrop-blur"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6, transition: { duration: 0.15 } }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            <motion.span
              aria-hidden="true"
              className="grid h-5 w-5 place-items-center rounded-full bg-ink text-lime"
              animate={reduce ? undefined : { y: [0, 3, 0] }}
              transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
            >
              <ChevronDown size={13} strokeWidth={2.6} />
            </motion.span>
            {touch ? 'Swipe up, tap a step or press Next to continue.' : 'Scroll, click a step or press Next to continue.'}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
