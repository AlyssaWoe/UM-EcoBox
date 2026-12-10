import { motion, useMotionValueEvent, useScroll } from 'motion/react';
import { useRef, useState } from 'react';
import { useChapterScroll } from '../lib/chapters';
import { ChapterNav } from './ChapterNav';

const COLS = 20;
const ROWS = 13;
const TOTAL = COLS * ROWS; // 260 = 5 lunches x 52 weeks
/** Where each step rests when scrolled chapter by chapter (the 260 boxes fill on the way to the third). */
const STOPS = [0.08, 0.3, 0.67, 0.9] as const;

const STEPS = [
  { kicker: 'One Disposable Container', lead: 'Approximately', big: '30g', body: 'of polystyrene or plastic is used for one takeaway meal.' },
  { kicker: 'Five Takeaway Meals per Week', lead: 'Five takeaway meals add up to approximately', big: '150g', body: 'of plastic each week.' },
  { kicker: 'One Year of Takeaway Meals', lead: 'Five takeaway meals a week use approximately', big: '7.8 kg', body: 'of plastic per year.' },
  { kicker: 'Reusable Container', lead: 'With EcoBox', big: '1 box', body: 'can be washed and reused for multiple meals.' },
];

/**
 * Scroll-driven data story: 260 cells fill in as the reader scrolls, then
 * collapse into one lime box. 30 g is the programme's per-box assumption
 * (GRAMS_PER_CYCLE in the Java backend).
 */
export function PlasticMath() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const [filled, setFilled] = useState(1);
  const [step, setStep] = useState(0);
  const chapters = useChapterScroll(ref, STOPS);

  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    // Each step holds for roughly a full screen of scrolling so it can be read.
    const nextStep = p < 0.2 ? 0 : p < 0.4 ? 1 : p < 0.72 ? 2 : 3;
    setStep(nextStep);
    // 1 box → 5 boxes → 260 boxes as the reader moves through the steps
    let n = 1;
    if (p >= 0.2 && p < 0.4) n = 5;
    else if (p >= 0.4) n = Math.round(5 + Math.min(1, (p - 0.42) / 0.22) * (TOTAL - 5));
    setFilled(n);
  });

  const s = STEPS[step];
  const reused = step === 3;

  return (
    <section ref={ref} id="plastic-impact" tabIndex={-1} data-chapters className="relative h-[440vh] bg-night text-paper" aria-labelledby="math-title">
      <div data-chapter-overflow className="sticky top-0 flex h-[100dvh] overflow-x-hidden overflow-y-auto pt-[var(--header-h)] pb-[80px] md:pb-0">
        <div className="mx-auto my-auto grid w-full max-w-[1240px] shrink-0 items-center gap-6 px-4 py-4 sm:gap-10 [@media(max-height:700px)]:gap-4 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="eyebrow !text-paper/75">Single-Use Plastic</p>
            <h2 id="math-title" className="display mt-3 text-[clamp(28px,3.5vw,44px)] font-medium">
              Why Reduce Plastic?
            </h2>
            <p className="mt-3 max-w-[46ch] text-[15px] leading-relaxed text-paper/75">Disposable boxes become waste after one meal. Reuse an EcoBox to reduce plastic waste.</p>
            <div className="mt-8 min-h-[240px] sm:mt-12 sm:min-h-[360px] [@media(max-height:700px)]:mt-8 [@media(max-height:700px)]:min-h-[272px]">
                <motion.div
                  key={step}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                >
                  <p className="text-[16px] text-paper/70 sm:text-[18px]">{s.lead}</p>
                  <p className={`display mt-2 font-medium ${reused ? 'text-lime text-[clamp(60px,7.5vw,104px)]' : 'text-[clamp(76px,14vw,192px)] [@media(max-height:700px)]:text-[clamp(72px,10vw,132px)]'}`}>{s.big}</p>
                  <p className="mt-3 max-w-[36ch] text-[15.5px] leading-relaxed text-paper/75 sm:mt-4 sm:text-[17px]">{s.body}</p>
                </motion.div>
            </div>
            <ChapterNav
              className="mt-5 max-w-[360px] [@media(max-height:700px)]:mt-1"
              tone="dark"
              labels={STEPS.map((x) => x.kicker)}
              active={step}
              onGo={chapters.goTo}
              onNext={chapters.next}
            />
          </div>

          {/* Tapping the grid advances, exactly like scrolling does. */}
          <div className="relative cursor-pointer" aria-hidden="true" data-chapter-control onClick={chapters.next}>
            <div
              className="grid gap-[5px] transition-[gap] duration-500 sm:gap-[7px]"
              style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: TOTAL }).map((_, i) => {
                const on = i < filled;
                const keep = reused && i === 0;
                return (
                  <span
                    key={i}
                    className="aspect-[4/3] rounded-[3px] transition-[background-color,opacity,transform] duration-500"
                    style={{
                      backgroundColor: keep ? '#d5f06a' : on ? (reused ? 'rgb(244 241 234 / 0.07)' : '#d9482b') : 'rgb(244 241 234 / 0.08)',
                      transform: keep ? 'scale(1.6)' : on && !reused ? 'scale(1)' : 'scale(0.86)',
                      transitionDelay: reused ? `${(i % COLS) * 8}ms` : '0ms',
                    }}
                  />
                );
              })}
            </div>
            <p className="mt-5 flex flex-wrap justify-between gap-x-3 gap-y-1 font-mono text-[11.5px] tracking-wide text-paper/75">
              <span>{reused ? '1 reusable container' : `${filled} disposable ${filled === 1 ? 'container' : 'containers'}`}</span>
              <span>{reused ? 'Reused instead of discarded' : `${((filled * 30) / 1000).toFixed(filled * 30 >= 1000 ? 1 : 2)} kg`}</span>
            </p>
          </div>
        </div>
      </div>
      <p className="sr-only">
        One takeaway container weighs about 30 grams. Five takeaway meals per week for 52 weeks means 260 disposable
        containers, weighing about 7.8 kilograms in total. EcoBox allows students to use one reusable container for multiple meals.
      </p>
    </section>
  );
}
