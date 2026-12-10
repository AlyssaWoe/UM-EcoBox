import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useScroll, useTransform } from 'motion/react';
import { Camera, Check, ChevronRight, Footprints, Home, Locate, Map as MapIcon, Minus, Navigation2, Package, Plus, Send, Sparkles, Store } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CampusMap } from '../components/CampusMap';
import type { Stall } from '../lib/api';
import { useChapterScroll } from '../lib/chapters';
import { ChapterNav } from './ChapterNav';
import { STORY_LEG_A, STORY_WALK } from './storyRoute';
import { cx } from '../lib/format';

/** The day's walk in map units: an illustrative route from the KK hub to Engineering. */
const ROUTE = STORY_LEG_A;
const WALK_B = { m: Math.round(STORY_WALK.bMeters / 10) * 10, min: STORY_WALK.bMinutes };
/** Drawn from campus back to the selected KK hub so the line, and the walk, head back to the hub. */
const ROUTE_D = 'M ' + [...ROUTE].reverse().map((p) => `${p.x} ${p.y}`).join(' L ');

/** Frame the walk with room for the hub pin, the class label and the phone. */
const FRAME = (() => {
  const xs = ROUTE.map((p) => p.x);
  const ys = ROUTE.map((p) => p.y);
  // Leave the left third for the phone and keep the class label on the right.
  const minX = Math.min(...xs) - 280;
  const maxX = Math.max(...xs) + 100;
  const minY = Math.min(...ys) - 120;
  const maxY = Math.max(...ys) + 60;
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
})();

/** Keep the person beside the campus pin, clear of the phone preview. */
const STAND = { x: ROUTE[ROUTE.length - 1].x + 32, y: ROUTE[ROUTE.length - 1].y + 12 };

const STEPS = [
  {
    time: '12:05',
    place: 'KK1 EcoBox hub',
    title: 'Borrow a Container',
    body: 'Ask for an EcoBox at any participating KK counter. Pay the RM5 deposit at the counter and enter the code printed on the container lid. Your exact due date is emailed with calendar options.',
  },
  {
    time: '12:20',
    place: 'Campus' ,
    title: 'Find a Nearby Hub',
    body: 'Open Ask EcoBox and ask where the nearest EcoBox hub is. It can show the nearest hub, available containers and the distance from your location.',
  },
  {
    time: '16:30',
    place: 'Leaving Engineering',
    title: 'Follow the Walking Route',
    body: 'Use the campus map to view the illustrative route to your selected participating KK hub. The map also shows the walking distance and estimated time.',
  },
  {
    time: '18:40',
    place: 'KK1 EcoBox hub',
    title: 'Return the Container',
    body: 'Take a live photo of the container at a participating KK counter to complete the return process. Collect your RM5 deposit at the counter. You earn 10 points when you return the container within 3 days.',
  },
];

/** Resting points when scrolling chapter by chapter; the dot walks on the way to chapters 2 and 4. */
const STOPS = [0.1, 0.47, 0.6, 0.9] as const;

const FALLBACK_STALLS: Stall[] = [
  { locId: 'LOC-KK1', name: 'KK1 EcoBox hub', zone: 'KK1', lat: 3.1174119, lng: 101.6593829, stock: 10, openHours: '08:00-20:00', returns: 0 },
];

const EASE = [0.16, 1, 0.3, 1] as const;

export function DayStory({ stalls }: { stalls: Stall[] | null }) {
  const ref = useRef<HTMLElement>(null);
  const path = useRef<SVGPathElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const [step, setStep] = useState(0);
  const [walkState, setWalkState] = useState<'idle' | 'walking' | 'arrived'>('idle');
  const walkRun = useRef<ReturnType<typeof animate> | null>(null);
  const walker = useRef<SVGGElement>(null);
  const routeDraw = useMotionValue(0);
  const d = ROUTE_D;
  const chapters = useChapterScroll(ref, STOPS);

  useMotionValueEvent(scrollYProgress, 'change', (p) => setStep(p < 0.25 ? 0 : p < 0.5 ? 1 : p < 0.72 ? 2 : 3));

  // Scene 3 draws the route from campus back to the selected KK hub and walks the person along it.
  useEffect(() => {
    walkRun.current?.stop();
    walkRun.current = null;
    setWalkState('idle');
    const place = (x: number, y: number) => walker.current?.setAttribute('transform', `translate(${x} ${y})`);
    const end = step === 3 ? ROUTE[0] : STAND;
    place(end.x, end.y);

    if (step === 3) {
      routeDraw.set(1);
      return;
    }
    routeDraw.set(0);
    if (step !== 2) return;

    const draw = animate(routeDraw, 1, { duration: 1.2, delay: 0.3, ease: EASE });
    const startWalk = () => {
      const el = path.current;
      if (!el) return;
      const total = el.getTotalLength();
      const start = el.getPointAtLength(0);
      setWalkState('walking');
      walkRun.current = animate(0, 1, {
        duration: 7,
        ease: [0.45, 0, 0.55, 1],
        onUpdate: (v) => {
          if (v < 0.14) {
            const k = v / 0.14;
            place(STAND.x + (start.x - STAND.x) * k, STAND.y + (start.y - STAND.y) * k);
          } else {
            const k = (v - 0.14) / 0.86;
            const pt = el.getPointAtLength(total * k);
            place(pt.x, pt.y);
          }
        },
        onComplete: () => setWalkState('arrived'),
      });
    };
    const walkTimer = window.setTimeout(startWalk, 1500);

    return () => {
      draw.stop();
      window.clearTimeout(walkTimer);
      walkRun.current?.stop();
      walkRun.current = null;
    };
  }, [step]);

  useEffect(() => () => walkRun.current?.stop(), []);

  const shown = stalls && stalls.length > 0 ? stalls : FALLBACK_STALLS;
  const byId = (id: string) => shown.find((s) => s.locId === id);
  const highlight = 'LOC-KK1';
  const c = ROUTE[0];

  return (
    <section ref={ref} id="how-it-works" tabIndex={-1} data-chapters className="relative h-[600vh]" aria-labelledby="story-title">
      <div className="sticky top-[var(--header-h)] flex h-[calc(100dvh-var(--header-h))] items-center overflow-hidden">
        <div className="story-layout mx-auto grid h-full w-full max-w-[1240px] grid-rows-[minmax(0,1fr)_auto] gap-4 px-4 pt-4 pb-[96px] sm:px-6 md:pb-4 lg:grid-cols-[0.85fr_1.15fr] lg:grid-rows-1 lg:items-center lg:gap-12 lg:py-8">
          {/* Narrative */}
          <div data-chapter-overflow className="story-narrative order-2 min-h-0 lg:order-1 lg:pr-20">
            <h2 id="story-title" className="eyebrow">
              How EcoBox Works
            </h2>
            <p className="mt-2 max-w-[42ch] text-[15px] leading-relaxed text-ink-2">Follow the steps below to learn how to borrow a container, find the hub and return the container.</p>
            <ChapterNav
              className="mt-2 lg:mt-4"
              labels={STEPS.map((s) => s.time)}
              showLabels
              active={step}
              onGo={chapters.goTo}
              onNext={chapters.next}
            />
            <div className="story-copy relative mt-3 grid lg:mt-8 lg:min-h-[300px]">
                {/* Reserve the longest mobile description so the preview never resizes between steps. */}
                {STEPS.map((s, index) => (
                  <div key={s.time} aria-hidden="true" className="pointer-events-none invisible col-start-1 row-start-1 lg:hidden">
                    <StepCopy step={index} />
                  </div>
                ))}
                <motion.div
                  key={step}
                  className="col-start-1 row-start-1"
                  initial={{ opacity: 0, y: 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, ease: EASE }}
                >
                  <StepCopy step={step} />
                </motion.div>
            </div>
          </div>

          {/* Stage */}
          {/* Tapping the map or phone advances, exactly like scrolling does. */}
          <div className="story-stage relative order-1 h-full min-h-0 cursor-pointer lg:order-2 lg:h-[min(76dvh,680px)]" data-chapter-control onClick={chapters.next}>
            <div className="relative h-full overflow-hidden rounded-[28px] border border-line bg-paper-2 shadow-[0_30px_80px_-40px_rgb(19_37_27/0.45)]">
              <CampusMap stalls={shown} selectedId={highlight} labels={false} dimEmpty={false} title="Campus map showing the student's walk from the KK hub to campus and back" view={FRAME} fit="meet" compass={false} scaleBar={false} pinScale={0.5} labelScale={1.1} labelPlacement="below" attribution={false}
                foreground={<>
                  {step === 3 && <Arrival c={c} />}
                  {step === 0 && <g data-story-person="start" transform={`translate(${STAND.x} ${STAND.y}) scale(1.4)`}><StickPerson /></g>}
                  {step === 1 && <g data-story-person="asking" transform={`translate(${STAND.x} ${STAND.y}) scale(1.4)`}>
                    <StickPerson phone />
                    <Bubble text="Nearest EcoBox hub?" meta="Ask EcoBox" />
                  </g>}
                  {step === 2 && <g ref={walker} data-story-person="walking" transform={`translate(${STAND.x} ${STAND.y})`}>
                    <g transform="scale(1.4)">
                      <StickPerson walking={walkState === 'walking'} arrived={walkState === 'arrived'} />
                      {walkState === 'walking' && <Bubble text="Illustrative route" meta={`${WALK_B.min} min · ${WALK_B.m} m`} />}
                      {walkState === 'arrived' && <Bubble text="Returned to the hub" tone="done" />}
                    </g>
                  </g>}
                </>}>
                {/* The route only appears when the student follows the map. */}
                {step >= 2 && (
                  <g data-story-route>
                    <path d={d} fill="none" stroke="#fbfaf6" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
                    <path d={d} fill="none" stroke="rgb(19 37 27 / 0.3)" strokeWidth="3" strokeDasharray="0.1 9" strokeLinecap="round" />
                    <motion.path d={d} fill="none" stroke="#d5f06a" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" opacity="0.5" style={{ pathLength: routeDraw }} />
                    <motion.path ref={path} d={d} fill="none" stroke="#13251b" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" style={{ pathLength: routeDraw }} />
                  </g>
                )}
                {(step === 0 || step === 3) && (
                  <g transform={`translate(${c.x} ${c.y})`}>
                    <circle r="11" fill="#d5f06a" opacity="0.22" />
                    {/* One soft ripple per chapter change, then the dot rests. */}
                    <motion.circle
                      key={`ripple-${step}`}
                      fill="none"
                      stroke="#d5f06a"
                      strokeWidth="2"
                      initial={{ r: 6, opacity: 0.7 }}
                      animate={{ r: 17, opacity: 0 }}
                      transition={{ duration: 1.1, ease: 'easeOut' }}
                    />
                    <circle r="6" fill="#d5f06a" stroke="#13251b" strokeWidth="2.6" />
                  </g>
                )}
              </CampusMap>

              <MapOverlay step={step} start={byId('LOC-KK1')} end={byId('LOC-KK1')} />
              <span className="pointer-events-none absolute right-3 bottom-2 text-[8px] leading-none text-ink-3 md:right-16">© OpenStreetMap contributors</span>
            </div>

            <Phone time={STEPS[step].time} tab={step === 1 || step === 2 ? 'ask' : step === 0 ? 'hub' : 'box'} fullBleed={step === 3}>
                <motion.div
                  key={step}
                  className="h-full"
                  initial={{ opacity: 0, x: 22 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.45, ease: EASE }}
                >
                  {step === 0 && <BorrowScreen stall={byId('LOC-KK1')} />}
                  {step === 1 && <AskScreen stall={byId('LOC-KK1')} pending />}
                  {step === 2 && <AskScreen stall={byId('LOC-KK1')} answered />}
                  {step === 3 && <ReturnScreen />}
                </motion.div>
            </Phone>
          </div>
        </div>
      </div>
      <ol className="sr-only">
        {STEPS.map((s) => (
          <li key={s.time}>
            {s.time}, {s.place}: {s.title} {s.body}
          </li>
        ))}
      </ol>
    </section>
  );
}

function StepCopy({ step }: { step: number }) {
  const item = STEPS[step];
  return (
    <>
      <p className="font-mono text-[13px] text-ink-3">
        <span className="text-ink">{item.time}</span> · {item.place}
      </p>
      <p className="mt-2 text-[12px] font-semibold tracking-wide text-leaf uppercase">Step {step + 1}</p>
      <p className="display mt-2 text-[clamp(30px,4.2vw,58px)] font-medium">{item.title}</p>
      <p className="mt-3 max-w-[42ch] text-[15.5px] leading-relaxed text-ink-2 lg:mt-5 lg:text-[17px]">{item.body}</p>
    </>
  );
}

/* ---------- Map pieces ---------- */

/** Two rings that bloom once when the box comes back to the hub. */
function Arrival({ c }: { c: { x: number; y: number } }) {
  return (
    <g transform={`translate(${c.x} ${c.y})`} aria-hidden="true">
      {[0, 0.25].map((delay) => (
        <motion.circle
          key={delay}
          fill="none"
          stroke="#d5f06a"
          strokeWidth="2"
          initial={{ r: 8, opacity: 0.65 }}
          animate={{ r: 26, opacity: 0 }}
          transition={{ duration: 1.3, ease: 'easeOut', delay }}
        />
      ))}
    </g>
  );
}

/** A little stick figure standing on the map, drawn in map units with the feet at (0,0). */
function StickPerson({ walking, phone, arrived }: { walking?: boolean; phone?: boolean; arrived?: boolean }) {
  const loop = { duration: 0.62, repeat: Infinity, ease: 'easeInOut' as const } as const;
  const limb = { transformBox: 'fill-box', transformOrigin: 'top center' } as const;
  return (
    <g aria-hidden="true" data-story-gait={walking ? 'walking' : 'standing'}>
      <ellipse cx="0" cy="-17" rx="13" ry="23" fill="#fbfaf6" opacity="0.8" />
      <ellipse cx="0" cy="1" rx="7.5" ry="2.6" fill="rgb(19 37 27 / 0.16)" />
      <motion.line
        data-story-leg="left"
        x1="0" y1="-13" x2="-4.2" y2="0"
        stroke="#13251b" strokeWidth="2.4" strokeLinecap="round"
        animate={walking ? { x2: [-8, 8, -8], y2: [0, -2, 0] } : { x2: -4.2, y2: 0 }}
        transition={walking ? loop : { duration: 0.35 }}
      />
      <motion.line
        data-story-leg="right"
        x1="0" y1="-13" x2="4.2" y2="0"
        stroke="#13251b" strokeWidth="2.4" strokeLinecap="round"
        animate={walking ? { x2: [8, -8, 8], y2: [-2, 0, -2] } : { x2: 4.2, y2: 0 }}
        transition={walking ? loop : { duration: 0.35 }}
      />
      <line x1="0" y1="-26.5" x2="0" y2="-12" stroke="#13251b" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="0" cy="-31.5" r="5" fill="#fbfaf6" stroke="#13251b" strokeWidth="2.4" />
      {arrived && <circle cx="0" cy="-31.5" r="9.5" fill="none" stroke="#d5f06a" strokeWidth="2" opacity="0.85" />}
      <motion.line
        x1="0" y1="-23.5" x2="-6.5" y2="-19"
        stroke="#13251b" strokeWidth="2.2" strokeLinecap="round" style={limb}
        animate={walking ? { rotate: [-12, 12, -12] } : undefined}
        transition={walking ? loop : { duration: 0.3 }}
      />
      <motion.line
        x1="0" y1="-23.5" x2="6.5" y2={phone ? -26 : -19}
        stroke="#13251b" strokeWidth="2.2" strokeLinecap="round" style={limb}
        animate={walking ? { rotate: [12, -12, 12] } : undefined}
        transition={walking ? loop : { duration: 0.3 }}
      />
      {phone && !walking && (
        <g transform="translate(7 -28.5) rotate(9)">
          <rect width="6.4" height="11.4" rx="1.5" fill="#13251b" />
          <rect x="0.7" y="1.1" width="5" height="7.6" rx="0.9" fill="#d5f06a" />
          <path d="M 3.2 6.6 L 2.1 4.7 L 3.2 3.6 L 4.3 4.7 Z" fill="#13251b" />
        </g>
      )}
    </g>
  );
}

/** Speech bubble above the character's head, sized to the text. */
function Bubble({ text, meta, tone = 'plain' }: { text: string; meta?: string; tone?: 'plain' | 'done' }) {
  const w = Math.min(172, Math.max(text.length * 4.3, (meta?.length ?? 0) * 3.7) + 18);
  const h = meta ? 24 : 17;
  const bg = tone === 'done' ? '#d5f06a' : '#fbfaf6';
  return (
    <g transform="translate(0 -45)" aria-hidden="true">
      <path d={`M -5.5 ${-h} L 0 4 L 5.5 ${-h}`} fill={bg} stroke="rgb(19 37 27 / 0.3)" strokeWidth="1.4" strokeLinejoin="round" />
      <rect x={-w / 2} y={-h} width={w} height={h} rx="8.5" fill={bg} stroke="rgb(19 37 27 / 0.3)" strokeWidth="1.4" />
      <text y={meta ? -h + 9.5 : -5.5} textAnchor="middle" fontSize="7.6" fontWeight="600" fontFamily="Geist, sans-serif" fill="#13251b">
        {text}
      </text>
      {meta && (
        <text y={-h + 18.5} textAnchor="middle" fontSize="6.4" fontFamily="Geist Mono, monospace" fill="#4a5a50">
          {meta}
        </text>
      )}
    </g>
  );
}

/** Map-app chrome over the stage: a route card that follows the story, and map controls. */
function MapOverlay({ step, start, end }: { step: number; start?: Stall; end?: Stall }) {
  const closing = (s?: Stall) => s?.openHours?.split(/[-–]/)[1]?.trim() ?? '';
  const until = (s?: Stall) => (closing(s) ? `open until ${closing(s)}` : 'open now');
  const shortName = (s?: Stall) => (s?.name ?? 'KK1 EcoBox hub').replace(' (One Stop Centre)', '');
  const cards = [
    { icon: Store, title: start?.name ?? 'KK1 EcoBox hub', meta: `${start?.stock ?? 18} containers · ${until(start)}`, tag: 'Borrowing location' },
    { icon: Sparkles, title: 'Ask EcoBox', meta: 'Find the nearest hub, available containers and distance.', tag: 'Engineering College' },
    { icon: Navigation2, title: shortName(end), meta: `${WALK_B.min} min · ${WALK_B.m} m · container with you`, tag: 'Illustrative route' },
    { icon: Check, title: `Returned at ${shortName(end)}`, meta: '18:40 · on time · +10 points', tag: 'Return completed' },
  ];
  const c = cards[step];
  const Icon = c.icon;
  return (
    <>
      <div className="pointer-events-none absolute top-3 right-3 left-3 flex justify-end md:top-4 md:right-4" aria-hidden="true">
          <motion.div
            key={step}
            className="flex max-w-[52%] items-center gap-2 rounded-2xl border border-line bg-card/95 py-2 pr-3 pl-2 md:max-w-[300px] md:gap-3 md:py-2.5 md:pr-4 md:pl-2.5 shadow-[0_12px_32px_-16px_rgb(19_37_27/0.45)] backdrop-blur"
            initial={{ opacity: 0, y: -10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            <span className={cx('grid h-7 w-7 flex-none place-items-center rounded-lg md:h-9 md:w-9 md:rounded-xl', step === 3 ? 'bg-lime text-ink' : 'bg-ink text-lime')}>
              <Icon size={17} strokeWidth={2.4} />
            </span>
            <span className="min-w-0">
              <span className="hidden text-[10.5px] font-semibold tracking-wide text-ink-3 uppercase md:block">{c.tag}</span>
              <span className="block text-[11.5px] leading-tight font-semibold md:text-[14px]">{c.title}</span>
              <span className="hidden truncate font-mono text-[11.5px] text-ink-2 md:block">{c.meta}</span>
            </span>
          </motion.div>
      </div>
      <div className="pointer-events-none absolute right-4 bottom-4 hidden flex-col gap-2 md:flex" aria-hidden="true">
        <div className="overflow-hidden rounded-xl border border-line bg-card/95 shadow-sm">
          <span className="grid h-9 w-9 place-items-center border-b border-line">
            <Plus size={16} />
          </span>
          <span className="grid h-9 w-9 place-items-center">
            <Minus size={16} />
          </span>
        </div>
        <span className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-card/95 text-leaf shadow-sm">
          <Locate size={16} />
        </span>
        <span className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-card/95 shadow-sm">
          <Navigation2 size={15} className="fill-ink" />
        </span>
      </div>
    </>
  );
}

/* ---------- Phone ---------- */

type Tab = 'home' | 'hub' | 'box' | 'ask';

/** A phone floating on the map. Screens are designed at 262 px wide and scaled. */
function Phone({ children, time, tab, fullBleed }: { children: ReactNode; time: string; tab: Tab; fullBleed?: boolean }) {
  const phone = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frame = phone.current;
    const display = screen.current;
    const stage = frame?.parentElement;
    if (!frame || !display || !stage) return;
    const fit = () => {
      const border = window.innerWidth >= 768 ? 14 : 8;
      const preferred = window.innerWidth >= 1024 ? 262 : window.innerWidth >= 768 ? 230 : 136;
      const heightLimit = Math.max(0, stage.clientHeight - 24);
      frame.style.width = `${Math.min(preferred, Math.max(border, (heightLimit - border) * 9 / 17 + border))}px`;
      display.style.setProperty('--phone-scale', String(display.clientWidth / 262));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    window.addEventListener('resize', fit);
    return () => { observer.disconnect(); window.removeEventListener('resize', fit); };
  }, []);
  return (
    <div ref={phone} className="story-phone absolute bottom-2 left-2 w-[136px] md:bottom-3 md:left-3 md:w-[230px] lg:bottom-5 lg:left-5 lg:w-[262px]" aria-hidden="true">
      {/* side buttons */}
      <span className="absolute top-[22%] -left-[2px] h-[7%] w-[3px] rounded-l bg-[#2a3a31]" />
      <span className="absolute top-[31%] -left-[2px] h-[7%] w-[3px] rounded-l bg-[#2a3a31]" />
      <span className="absolute top-[26%] -right-[2px] h-[11%] w-[3px] rounded-r bg-[#2a3a31]" />
      <div className="rounded-[24px] bg-[#0b140f] p-[4px] shadow-[0_40px_70px_-24px_rgb(13_26_19/0.7),inset_0_0_0_1px_rgb(255_255_255/0.08)] md:rounded-[42px] md:p-[7px]">
        <div ref={screen} className="relative aspect-[9/17] overflow-hidden rounded-[20px] bg-paper md:rounded-[35px]">
          <div className="h-full origin-top-left" style={{ width: '262px', height: 'calc(262px * 17 / 9)', transform: 'scale(var(--phone-scale, 0.49))' }}>
            <div className="flex h-full flex-col">
              <StatusBar time={time} dark={fullBleed} />
              {!fullBleed && <AppBar />}
              <div className={cx('min-h-0 flex-1', fullBleed ? '' : 'px-3.5 pt-1')}>{children}</div>
              {!fullBleed && <TabBar tab={tab} />}
              <div className={cx('flex h-[18px] flex-none items-start justify-center', fullBleed ? 'bg-night' : 'bg-card')}>
                <span className={cx('h-[4px] w-[96px] rounded-full', fullBleed ? 'bg-paper/70' : 'bg-ink/80')} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusBar({ time, dark }: { time: string; dark?: boolean }) {
  const fg = dark ? '#f4f1ea' : '#13251b';
  return (
    <div className={cx('relative flex h-[34px] flex-none items-center justify-between px-6 pt-1', dark ? 'bg-night' : 'bg-paper')}>
      <span className="text-[12px] font-semibold tabular-nums" style={{ color: fg }}>
        {time}
      </span>
      <span className="absolute top-[8px] left-1/2 h-[20px] w-[74px] -translate-x-1/2 rounded-full bg-[#050a07]" />
      <span className="flex items-center gap-[5px]" style={{ color: fg }}>
        <svg width="16" height="10" viewBox="0 0 16 10" fill="currentColor">
          <rect x="0" y="7" width="3" height="3" rx="0.8" />
          <rect x="4.3" y="5" width="3" height="5" rx="0.8" />
          <rect x="8.6" y="2.5" width="3" height="7.5" rx="0.8" />
          <rect x="12.9" y="0" width="3" height="10" rx="0.8" />
        </svg>
        <svg width="14" height="10" viewBox="0 0 14 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <path d="M1 3.6a9 9 0 0 1 12 0" />
          <path d="M3.3 6a5.6 5.6 0 0 1 7.4 0" />
          <circle cx="7" cy="8.6" r="0.9" fill="currentColor" stroke="none" />
        </svg>
        <svg width="24" height="11" viewBox="0 0 24 11" fill="none">
          <rect x="0.6" y="0.6" width="20" height="9.8" rx="2.8" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" />
          <rect x="2.3" y="2.3" width="14" height="6.4" rx="1.6" fill="currentColor" />
          <path d="M22.2 3.6v3.8" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </span>
    </div>
  );
}

function AppBar() {
  return (
    <div className="flex h-[42px] flex-none items-center justify-between px-3.5">
      <span className="flex items-center gap-1.5">
        <span className="grid h-[22px] w-[22px] place-items-center rounded-[7px] bg-ink">
          <span className="h-[6px] w-[12px] rounded-t-full bg-lime" />
        </span>
        <span className="text-[13.5px] font-semibold">
          UM <span className="font-display italic">EcoBox</span>
        </span>
      </span>
      <span className="flex items-center gap-2">
        <span className="rounded-full bg-lime-2 px-2 py-[3px] font-mono text-[9.5px] font-semibold text-leaf">40 pts</span>
        <span className="grid h-[24px] w-[24px] place-items-center rounded-full bg-leaf text-[9.5px] font-semibold text-paper">AR</span>
      </span>
    </div>
  );
}

function TabBar({ tab }: { tab: Tab }) {
  const items: { id: Tab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'hub', label: 'Hub', icon: MapIcon },
    { id: 'box', label: 'My box', icon: Package },
    { id: 'ask', label: 'Ask', icon: Sparkles },
  ];
  return (
    <div className="flex h-[50px] flex-none items-center justify-around border-t border-line bg-card px-2">
      {items.map(({ id, label, icon: Icon }) => (
        <span key={id} className={cx('flex flex-col items-center gap-[2px] text-[9px] font-medium', id === tab ? 'text-ink' : 'text-ink-3')}>
          <span className={cx('grid h-[22px] w-[38px] place-items-center rounded-full', id === tab && 'bg-lime')}>
            <Icon size={14} strokeWidth={id === tab ? 2.4 : 2} />
          </span>
          {label}
        </span>
      ))}
    </div>
  );
}

/* ---------- Screens ---------- */

function useTyped(text: string, startDelay = 350, every = 110) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let i = 0;
    let t: number;
    const tick = () => {
      i += 1;
      setN(i);
      if (i < text.length) t = window.setTimeout(tick, every);
    };
    t = window.setTimeout(tick, startDelay);
    return () => window.clearTimeout(t);
  }, [text, startDelay, every]);
  return text.slice(0, n);
}

function BorrowScreen({ stall }: { stall?: Stall }) {
  const typed = useTyped('07');
  const done = typed.length === 2;
  return (
    <div className="flex h-full flex-col pb-3">
      <p className="text-[10px] font-semibold tracking-wide text-ink-3 uppercase">Step 1 of 1</p>
      <p className="display text-[23px] leading-tight font-medium">Borrow a box</p>

      <p className="mt-3 text-[10px] font-semibold text-ink-2">Enter the code printed on the lid</p>
      <div className={cx('mt-1 flex items-center rounded-[12px] border-[1.5px] bg-card px-3 py-2 font-mono text-[18px] transition-colors', done ? 'border-leaf' : 'border-ink')}>
        <span className="text-ink-3">{stall?.zone ?? 'KK1'}-</span>
        <span>{typed}</span>
        {!done && <motion.span className="ml-0.5 inline-block h-[18px] w-[2px] bg-ink" animate={{ opacity: [1, 0, 1] }} transition={{ duration: 0.9, repeat: Infinity }} />}
        {done && (
          <motion.span className="ml-auto grid h-5 w-5 place-items-center rounded-full bg-leaf text-paper" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', bounce: 0.5, duration: 0.5 }}>
            <Check size={12} strokeWidth={3} />
          </motion.span>
        )}
      </div>
      <p className={cx('mt-1 h-[14px] text-[9.5px] text-leaf transition-opacity duration-300', done ? 'opacity-100' : 'opacity-0')}>Container found · clean and ready</p>

      <p className="mt-1.5 text-[10px] font-semibold text-ink-2">Pick-up point</p>
      <div className="mt-1 flex items-center gap-2.5 rounded-[12px] border-[1.5px] border-ink bg-card p-2.5">
        <span className="grid h-4 w-4 flex-none place-items-center rounded-full border-[1.5px] border-ink">
          <span className="h-2 w-2 rounded-full bg-ink" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11.5px] font-semibold">{stall?.name ?? 'KK1 EcoBox hub'}</span>
          <span className="block text-[9.5px] text-ink-3">Participating KK hub · {stall?.stock ?? 10} containers</span>
        </span>
      </div>

      <div className="mt-2 flex items-center gap-2 rounded-[12px] bg-paper-2 px-2.5 py-2 text-[10px]">
        <span className="grid h-4 w-4 place-items-center rounded-[5px] bg-ink text-lime">
          <Check size={10} strokeWidth={3} />
        </span>
        I paid the RM5 deposit at the counter
      </div>

      <motion.div
        className="mt-auto flex items-center justify-center gap-1.5 rounded-full bg-ink py-2.5 text-[11.5px] font-semibold text-paper"
        animate={done ? { scale: [1, 0.95, 1] } : undefined}
        transition={{ delay: 0.9, duration: 0.35 }}
      >
        Start my 3-day borrowing period <ChevronRight size={13} />
      </motion.div>
    </div>
  );
}

function AskScreen({ stall, pending, answered }: { stall?: Stall; pending?: boolean; answered?: boolean }) {
  const [thinking, setThinking] = useState(!answered);
  useEffect(() => {
    if (answered) {
      setThinking(false);
      return;
    }
    if (pending) {
      setThinking(true);
      return;
    }
    const t = window.setTimeout(() => setThinking(false), 1100);
    return () => window.clearTimeout(t);
  }, [pending, answered]);
  const close = stall?.openHours?.split(/[-–]/)[1]?.trim() ?? '21:30';
  return (
    <div className="flex h-full flex-col pb-2.5">
      <div className="flex items-center gap-2 border-b border-line pb-2">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-lime">
          <Sparkles size={13} />
        </span>
        <span>
          <span className="block text-[12px] font-semibold">Ask EcoBox</span>
          <span className="block text-[9px] text-ink-3">View available containers and your return deadline</span>
        </span>
      </div>
      <div className="mt-2.5 flex flex-1 flex-col gap-2">
        <p className="max-w-[86%] self-end rounded-[14px] rounded-br-[4px] bg-ink px-2.5 py-1.5 text-[10.5px] leading-snug text-paper">
          Where is the nearest EcoBox hub?
        </p>
        <AnimatePresence mode="wait">
          {thinking ? (
            <motion.span key="dots" className="flex gap-1 self-start rounded-[14px] rounded-bl-[4px] bg-paper-2 px-3 py-2.5" exit={{ opacity: 0 }}>
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-ink-3" animate={{ y: [0, -3, 0] }} transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }} />
              ))}
            </motion.span>
          ) : (
            <motion.div key="answer" className="max-w-[92%] self-start" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}>
              <p className="rounded-[14px] rounded-bl-[4px] bg-paper-2 px-2.5 py-1.5 text-[10.5px] leading-snug">
                The KK1 EcoBox hub is about {WALK_B.min} minutes away. You have 2 days and 11 hours 35 minutes remaining.
              </p>
              <div className="mt-1.5 rounded-[12px] border border-line bg-card p-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="min-w-0 truncate text-[10.5px] font-semibold">{stall?.name ?? 'KK1 EcoBox hub'}</span>
                  <span className="flex-none rounded-full bg-lime-2 px-1.5 whitespace-nowrap text-[8.5px] font-semibold text-leaf">{stall?.stock ?? 18} containers</span>
                </div>
                <p className="mt-0.5 font-mono text-[9px] text-ink-3">
                  {WALK_B.min} min · {WALK_B.m} m · open until {close}
                </p>
                <p className="mt-1.5 flex items-center justify-center gap-1 rounded-full bg-ink py-1 text-[9.5px] font-semibold text-paper">
                  <Footprints size={10} /> Walking directions
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="mt-2 flex gap-1 overflow-hidden">
        {['How much time do I have left?', 'Where is the hub?'].map((s) => (
          <span key={s} className="flex-none rounded-full border border-line px-2 py-1 text-[9px] text-ink-2">
            {s}
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex items-center gap-1.5 rounded-full border border-line bg-card py-1 pr-1 pl-3">
        <span className="flex-1 text-[10px] text-ink-3">Ask anything…</span>
        <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-lime">
          <Send size={11} />
        </span>
      </div>
    </div>
  );
}

function ReturnScreen() {
  const [snapped, setSnapped] = useState(false);
  const pts = useMotionValue(0);
  const ptsText = useTransform(pts, (v) => `+${Math.round(v)}`);
  useEffect(() => {
    const t = window.setTimeout(() => setSnapped(true), 1300);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!snapped) return;
    const c = animate(pts, 10, { duration: 0.9, delay: 0.35, ease: EASE });
    return () => c.stop();
  }, [snapped, pts]);

  return (
    <div className="relative flex h-full flex-col bg-night text-paper">
      <div className="flex items-center justify-between px-4 pt-1 text-[10.5px]">
        <span className="text-paper/70">Cancel</span>
        <span className="font-semibold">Return KK1-07</span>
        <span className="text-paper/40">Help</span>
      </div>
      {/* Viewfinder */}
      <div className="relative mx-3 mt-2.5 flex-1 overflow-hidden rounded-[18px] bg-[#1d2b22]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_60%,#3a4a3f,transparent_70%)]" />
        {/* the box on a counter */}
        <div className="absolute inset-x-0 top-[34%] mx-auto h-[70px] w-[118px] rounded-[16px] border-[3px] border-[#e8e4d8] bg-[#d7d2c4]">
          <div className="mx-auto mt-[22px] h-[14px] w-[34px] rounded-t-full bg-leaf-2" />
        </div>
        <div className="absolute inset-x-6 top-[62%] h-[2px] bg-paper/10" />
        {/* corner brackets */}
        {['top-4 left-4 border-t-2 border-l-2 rounded-tl-lg', 'top-4 right-4 border-t-2 border-r-2 rounded-tr-lg', 'bottom-4 left-4 border-b-2 border-l-2 rounded-bl-lg', 'bottom-4 right-4 border-b-2 border-r-2 rounded-br-lg'].map((c) => (
          <span key={c} className={cx('absolute h-6 w-6 border-lime', c)} />
        ))}
        {!snapped && (
          <motion.span className="absolute inset-x-5 h-[2px] bg-lime/80 shadow-[0_0_12px_#d5f06a]" initial={{ top: '18%' }} animate={{ top: '82%' }} transition={{ duration: 1.1, ease: 'easeInOut' }} />
        )}
        <span className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-night/70 px-2 py-[2px] text-[9px] text-paper/80">Fit the container in the frame</span>
        <AnimatePresence>{snapped && <motion.span className="absolute inset-0 bg-white" initial={{ opacity: 0.9 }} animate={{ opacity: 0 }} transition={{ duration: 0.5 }} />}</AnimatePresence>
      </div>

      {!snapped ? (
        <div className="flex flex-none items-center justify-center py-4">
          <span className="grid h-[52px] w-[52px] place-items-center rounded-full border-[3px] border-paper/80">
            <span className="grid h-[40px] w-[40px] place-items-center rounded-full bg-paper text-ink">
              <Camera size={16} />
            </span>
          </span>
        </div>
      ) : (
        <motion.div
          className="absolute inset-x-0 bottom-0 rounded-t-[22px] bg-paper px-4 pt-4 pb-3 text-ink"
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          transition={{ type: 'spring', bounce: 0.2, duration: 0.6, delay: 0.2 }}
        >
          <div className="flex items-center gap-2.5">
            <motion.span className="grid h-9 w-9 place-items-center rounded-full bg-lime" initial={{ scale: 0.3 }} animate={{ scale: 1 }} transition={{ type: 'spring', bounce: 0.55, duration: 0.6, delay: 0.4 }}>
              <Check size={18} strokeWidth={3} />
            </motion.span>
            <span>
              <span className="block text-[12px] leading-tight font-semibold">Returned · KK hub</span>
              <span className="block text-[9.5px] text-ink-3">18:40 · on time · photo verified</span>
            </span>
            <motion.span className="num ml-auto text-[26px] leading-none font-medium text-leaf">{ptsText}</motion.span>
          </div>
          <div className="mt-3 rounded-[12px] bg-paper-2 px-2.5 py-2">
            <div className="flex justify-between text-[9.5px]">
              <span className="font-semibold">Sprout → Sapling</span>
              <span className="font-mono text-ink-3">50 / 150</span>
            </div>
            <div className="mt-1 h-[5px] rounded-full bg-card">
              <motion.div className="h-full rounded-full bg-leaf" initial={{ width: '27%' }} animate={{ width: '33%' }} transition={{ duration: 0.9, delay: 0.5 }} />
            </div>
          </div>
          <p className="mt-2 text-center text-[9.5px] text-ink-3">Collect your RM5 deposit at the counter · 30 g of plastic avoided</p>
        </motion.div>
      )}
    </div>
  );
}
