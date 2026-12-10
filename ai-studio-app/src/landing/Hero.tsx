import { animate, motion, useMotionValue, useReducedMotion, useScroll, useTransform, type MotionValue } from 'motion/react';
import { ArrowRight, MapPin } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Stats } from '../lib/api';
import { clock, grams } from '../lib/format';
import { useSession } from '../lib/session';

const EASE = [0.16, 1, 0.3, 1] as const;

export function Hero({ stats }: { stats: Stats | null }) {
  const { user } = useSession();
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  // The lid springs open on load; scrolling away closes it again (the box goes back into the loop).
  const mounted = useMotionValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      mounted.set(1);
      return;
    }
    const c = animate(mounted, 1, { type: 'spring', bounce: 0.3, duration: 1.4, delay: 0.35 });
    return () => c.stop();
  }, [mounted, reduce]);
  const scrollOpen = useTransform(scrollYProgress, [0, 0.5], [1, 0]);
  const open = useTransform(() => mounted.get() * scrollOpen.get());
  const boxY = useTransform(scrollYProgress, [0, 1], [0, 80]);

  const primary = user ? { to: user.homePath, label: user.role === 'ADMIN' ? 'Open the console' : 'Go to my box' } : { to: '/login?mode=register', label: 'Start borrowing' };

  return (
    <section ref={ref} id="home" tabIndex={-1} className="grain relative overflow-hidden" aria-labelledby="hero-title">
      <div className="mx-auto grid min-h-[calc(100dvh-var(--header-h))] max-w-[1240px] items-center gap-6 px-4 pt-4 pb-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-4 lg:pb-10">
        <div className="relative z-10">
          <motion.p
            className="eyebrow flex items-center gap-2"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE }}
          >
            Universiti Malaya · reusable container programme
          </motion.p>

          <h1 id="hero-title" className="display mt-5 text-[clamp(60px,10.4vw,152px)] font-medium">
            {['Lunch,', 'minus the', 'plastic.'].map((line, i) => (
              <span key={line} className="block overflow-hidden pb-[0.06em]">
                <motion.span
                  className={i === 1 ? 'block italic font-normal' : 'block'}
                  initial={{ y: '105%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.9, ease: EASE, delay: 0.08 + i * 0.09 }}
                >
                  {i === 2 ? (
                    <span className="relative inline-block">
                      plastic
                      <svg className="pointer-events-none absolute top-[48%] left-[-3%] h-[0.22em] w-[106%] overflow-visible" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
                        <motion.path
                          d="M1 6 C 30 2, 60 9, 99 4"
                          fill="none"
                          stroke="#d9482b"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.7, ease: EASE, delay: 1.05 }}
                        />
                      </svg>
                      <span className="sr-only"> (crossed out)</span>
                    </span>
                  ) : (
                    line
                  )}
                  {i === 2 && <span className="text-leaf">.</span>}
                </motion.span>
              </span>
            ))}
          </h1>

          <motion.p
            className="mt-7 max-w-[34ch] text-[clamp(17px,1.6vw,20px)] leading-relaxed text-ink-2"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.5 }}
          >
            Borrow a reusable container at any participating KK hub.
            <span className="block text-leaf">Enjoy your meal and return the container to any participating KK hub within <em>3 days</em>.</span>
          </motion.p>

          <motion.div
            className="mt-8 flex flex-wrap gap-3"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.62 }}
          >
            <Link to={primary.to} className="btn btn-primary !min-h-[54px] !px-6 text-[16px]">
              {primary.label} <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link to="/map" className="btn btn-ghost !min-h-[54px] !px-6 text-[16px]">
              <MapPin size={18} aria-hidden="true" /> View campus map
            </Link>
          </motion.div>

          <motion.p
            className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink-3"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.9 }}
            aria-live="polite"
          >
            <span className="live-dot" aria-hidden="true" />
            {stats ? (
              <>
                <span>
                  <b className="num font-medium text-ink">{stats.stockAtStalls}</b> containers available across participating KK hubs
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <b className="num font-medium text-ink">{grams(stats.plasticG)}</b> of plastic avoided so far
                </span>
              </>
            ) : (
              <span>Checking stock across participating KK hubs…</span>
            )}
          </motion.p>
        </div>

        <motion.div className="relative mx-auto w-full max-w-[560px]" style={reduce ? undefined : { y: boxY }}>
          <LunchBox open={open} reduce={Boolean(reduce)} />
        </motion.div>
      </div>
    </section>
  );
}

/** Bird's-eye nasi lemak in an EcoBox; the lid lifts on load and closes as you scroll. */
function LunchBox({ open, reduce }: { open: MotionValue<number>; reduce: boolean }) {
  const lidX = useTransform(open, (o) => o * 26);
  const lidY = useTransform(open, (o) => o * -236);
  const lidR = useTransform(open, (o) => o * 5);
  const lidScaleY = useTransform(open, (o) => 1 - o * 0.32);
  const [left, setLeft] = useState(72 * 3600 - 19);
  useEffect(() => {
    const id = window.setInterval(() => setLeft((s) => (s > 0 ? s - 1 : 72 * 3600)), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="relative">
      <svg viewBox="0 0 560 600" className="h-auto w-full overflow-visible" role="img" aria-label="An open EcoBox with nasi lemak inside, its lid lifted above it">
        <ellipse cx="280" cy="578" rx="210" ry="18" fill="rgb(19 37 27 / 0.12)" />
        {/* box */}
        <g transform="translate(60 260)">
          <rect x="0" y="0" width="440" height="300" rx="52" fill="#fbfaf6" stroke="#13251b" strokeWidth="5" />
          <rect x="18" y="18" width="404" height="264" rx="38" fill="none" stroke="rgb(19 37 27 / 0.18)" strokeWidth="2" />
          <path d="M 286 30 L 286 270" stroke="#13251b" strokeWidth="4" strokeLinecap="round" />
          <path d="M 300 150 L 410 150" stroke="#13251b" strokeWidth="4" strokeLinecap="round" />
          {/* rice mound */}
          <path d="M 60 170 C 52 92, 118 52, 168 58 C 232 64, 268 112, 258 176 C 250 236, 186 258, 134 250 C 86 242, 64 214, 60 170 Z" fill="#fffdf6" stroke="#13251b" strokeWidth="3" />
          {[
            [110, 110], [150, 92], [196, 104], [128, 150], [176, 140], [214, 160], [104, 196], [150, 206], [196, 214], [226, 120],
          ].map(([x, y], i) => (
            <path key={i} d={`M ${x} ${y} l 9 -3`} stroke="rgb(19 37 27 / 0.28)" strokeWidth="2.4" strokeLinecap="round" />
          ))}
          {/* half egg */}
          <g transform="translate(176 190) rotate(-14)">
            <ellipse rx="40" ry="30" fill="#ffffff" stroke="#13251b" strokeWidth="3" />
            <circle r="16" cx="3" fill="#f0b43a" stroke="#13251b" strokeWidth="2.5" />
          </g>
          {/* pandan leaf */}
          <path d="M 70 92 C 96 64, 150 40, 206 46" fill="none" stroke="#2f8a5a" strokeWidth="10" strokeLinecap="round" />
          {/* sambal */}
          <path d="M 318 64 C 344 40, 396 44, 404 80 C 412 116, 380 136, 350 132 C 318 128, 300 92, 318 64 Z" fill="#d9482b" stroke="#13251b" strokeWidth="3" />
          <path d="M 336 82 c 10 -8 26 -8 34 2" stroke="#f6a08c" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          {/* cucumber */}
          {[
            [330, 206], [372, 196], [356, 240],
          ].map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <circle r="22" fill="#2f8a5a" stroke="#13251b" strokeWidth="3" />
              <circle r="15" fill="#cfe9a6" />
              <circle r="3" fill="#2f8a5a" />
            </g>
          ))}
          {/* peanuts + anchovies */}
          {[
            [86, 236], [100, 252], [72, 220], [240, 244], [252, 228],
          ].map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx="7" ry="5" fill="#b9772d" stroke="#13251b" strokeWidth="1.6" />
          ))}
        </g>

        {/* lid: drawn in its closed position, lifted by the motion transform */}
        <motion.g style={{ x: lidX, y: lidY, rotate: lidR, scaleY: lidScaleY, transformOrigin: '50% 0%' }}>
          <g transform="translate(60 260)">
            <rect x="0" y="0" width="440" height="300" rx="52" fill="#13251b" />
            <rect x="22" y="22" width="396" height="256" rx="36" fill="none" stroke="rgb(213 240 106 / 0.35)" strokeWidth="2" strokeDasharray="3 9" />
            <path d="M 170 104 C 196 58, 262 46, 300 64 C 276 94, 214 118, 170 104 Z" fill="#d5f06a" />
            <path d="M 176 102 C 214 90, 250 78, 290 66" stroke="#13251b" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <text x="220" y="192" textAnchor="middle" fontFamily="Geist Mono, monospace" fontSize="40" fontWeight="500" fill="#d5f06a" letterSpacing="2">
              KK1-07
            </text>
            <text x="220" y="232" textAnchor="middle" fontFamily="Geist, sans-serif" fontSize="16" fill="rgb(244 241 234 / 0.6)" letterSpacing="3">
              RETURN TO ANY KK HUB
            </text>
          </g>
        </motion.g>
      </svg>

      <motion.div
        className="absolute bottom-[8%] left-[-2%] rounded-[18px] bg-card px-4 py-3 shadow-[0_18px_50px_-18px_rgb(19_37_27/0.45)] sm:left-[-6%]"
        initial={reduce ? false : { opacity: 0, y: 16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', bounce: 0.25, duration: 0.9, delay: 1.2 }}
        aria-hidden="true"
      >
        <p className="eyebrow !text-[10px]">Time to return</p>
        <p className="num text-[26px] leading-tight font-medium">{clock(left)}</p>
      </motion.div>
      <motion.div
        className="absolute top-[2%] right-[0%] flex items-center gap-2 rounded-full bg-lime px-3.5 py-2 text-[13px] font-semibold shadow-[0_12px_30px_-12px_rgb(19_37_27/0.4)]"
        initial={reduce ? false : { opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', bounce: 0.3, duration: 0.8, delay: 1.45 }}
        aria-hidden="true"
      >
        +10 points · 30 g saved
      </motion.div>
    </div>
  );
}
