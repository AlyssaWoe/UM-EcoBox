import { motion, useMotionValueEvent, useScroll } from 'motion/react';
import { useId, useRef, useState } from 'react';
import type { Rules } from '../lib/api';
import { useChapterScroll } from '../lib/chapters';
import { cx } from '../lib/format';
import { ChapterNav } from './ChapterNav';

/**
 * The time rules as a pinned, scroll-driven timeline. Scrolling moves the box
 * along the hours; the step buttons, a tap on the card, or dragging the
 * handle move the same scroll position, so every input gives the same
 * animation. Values come from the Java constants (BORROW_HOURS,
 * BLOCK_AFTER_HOURS, POINTS_PER_RETURN).
 */
export function RulesScrubber({ rules }: { rules: Rules | null }) {
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  const due = rules?.borrowHours ?? 72;
  const block = rules?.blockHours ?? 240;
  const points = rules?.pointsPerReturn ?? 10;
  const g = rules?.gramsPerCycle ?? 30;
  const deposit = rules?.depositRm ?? 5;
  const maxH = Math.max(60, block + 20);
  const dueDays = Math.round(due / 24);
  const blockDays = Math.round(block / 24);

  // Chapter stops: early in the free window, just after it, and after the block.
  const stops = useRef([6 / maxH, (due + 6) / maxH, (block + 4) / maxH]).current;
  const chapters = useChapterScroll(ref, stops);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const [hours, setHours] = useState(6);
  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    setHours(Math.round(Math.max(0, Math.min(1, p)) * maxH * 2) / 2);
  });

  const zone = hours < due ? 'free' : hours < block ? 'late' : 'locked';
  const zoneIndex = zone === 'free' ? 0 : zone === 'late' ? 1 : 2;
  const copy = {
    free: {
      tag: `On time — Day 0 to Day ${dueDays}`,
      title: `Return within ${dueDays} days to receive ${points} points and get your RM${deposit} deposit back.`,
      body: `You are within the ${dueDays}-day borrowing period. Return the container to any participating KK hub and submit a live photo. Collect your RM${deposit} deposit at the counter. A successful return also records ${g} g of plastic avoided.`,
      facts: [
        ['Return location', 'KK hub'],
        ['Points', `+${points}`],
        ['Deposit', 'Refunded'],
      ],
    },
    late: {
      tag: `Late — After Day ${dueDays} and before Day ${blockDays}`,
      title: 'You can still return the container, but you will not receive points.',
      body: `After Day ${dueDays}, the return process remains the same, but no points are added. Reminder emails are sent on Days 1–3, followed by a warning every day from Day 4. Your account remains active until Day ${blockDays}.`,
      facts: [
        ['Return location', 'KK1 hub'],
        ['Points', '0'],
        ['Deposit', 'Refunded'],
      ],
    },
    locked: {
      tag: `Account blocked — Day ${blockDays} onwards`,
      title: 'Borrowing is paused until the person in charge receives the container.',
      body: `On Day ${blockDays}, the Java backend automatically blocks the account. Give the container to the person in charge. They will confirm that it has been received and reactivate your account.`,
      facts: [
        ['Return method', 'Through the person in charge'],
        ['Points', '0'],
        ['Borrowing', 'Paused'],
      ],
    },
  }[zone];

  const pct = (h: number) => `${(h / maxH) * 100}%`;

  return (
    <section ref={ref} id="rules" tabIndex={-1} data-chapters className="relative h-[320vh]" aria-labelledby="rules-title">
      <div data-chapter-overflow className="sticky top-[var(--header-h)] flex h-[calc(100dvh-var(--header-h))] overflow-x-hidden overflow-y-auto pb-[88px] md:pb-0">
        <div className="mx-auto my-auto grid w-full max-w-[1240px] shrink-0 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[1fr_1.2fr] lg:items-center lg:gap-16 [@media(max-height:700px)]:gap-3">
          <div>
            <p className="eyebrow">EcoBox</p>
            <h2 id="rules-title" className="display mt-3 text-[clamp(40px,5.4vw,76px)] font-medium lg:mt-4 [@media(max-height:700px)]:mt-1">
              Borrowing &amp;
              <br />
              <span className="italic">Return Rules</span>
            </h2>
            <p className="mt-4 hidden max-w-[40ch] text-[17px] leading-relaxed text-ink-2 sm:block lg:mt-6 [@media(max-height:760px)]:hidden">
              You have {dueDays} days to return a borrowed container. Select a time period below to see what happens when you return on time, return late or do not return the container by Day {blockDays}.
            </p>
          </div>

          <div className="card min-w-0 p-5 sm:p-8 [@media(max-height:700px)]:p-4">
            <div className="flex items-baseline justify-between gap-4">
              <p className="num text-[clamp(40px,6vw,64px)] leading-none font-medium [@media(max-height:700px)]:text-[34px]" aria-hidden="true">
                {Math.floor(hours)}
                <span className="text-[0.5em] text-ink-3"> h {hours % 1 ? '30' : '00'}</span>
              </p>
              <p className="text-right text-[13px] text-ink-3">after borrowing</p>
            </div>

            <div className="relative mt-6 sm:mt-8 [@media(max-height:700px)]:mt-4">
              <div className="relative h-3 overflow-hidden rounded-full" aria-hidden="true">
                <span className="absolute inset-y-0 left-0 bg-lime" style={{ width: pct(due) }} />
                <span className="absolute inset-y-0 bg-amber/70" style={{ left: pct(due), width: pct(block - due) }} />
                <span className="absolute inset-y-0 right-0 bg-chili/80" style={{ left: pct(block) }} />
              </div>
              <label htmlFor={id} className="sr-only">
                Hours after borrowing
              </label>
              <input
                id={id}
                type="range"
                min={0}
                max={maxH}
                step={0.5}
                value={hours}
                data-chapter-control
                onChange={(e) => chapters.scrubTo(Number(e.target.value) / maxH)}
                aria-valuetext={`${hours} hours: ${copy.tag}`}
                className="rules-range absolute inset-x-0 -top-3.5 h-10 w-full cursor-grab appearance-none bg-transparent active:cursor-grabbing"
              />
              <div className="relative mt-3 grid grid-cols-[auto_1fr_1fr] gap-2 font-mono text-[11.5px] text-ink-3 sm:block sm:h-4 sm:whitespace-nowrap" aria-hidden="true">
                <span className="sm:absolute sm:left-0">0 h</span>
                <span className="text-center sm:absolute sm:-translate-x-1/2" style={{ left: pct(due) }}>
                  Day {dueDays} · return deadline
                </span>
                <span className="text-right sm:absolute sm:right-0">
                  Day {blockDays} · account blocked
                </span>
              </div>
            </div>

            {/* Tapping the explanation advances, exactly like scrolling does. */}
            <div className="mt-6 min-h-[196px] cursor-pointer sm:mt-8 sm:min-h-[208px] [@media(max-height:700px)]:mt-3 [@media(max-height:700px)]:min-h-[132px]" data-chapter-control onClick={chapters.next}>
                <motion.div
                  key={zone}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                >
                  <span
                    className={cx(
                      'chip !h-auto min-h-7 !whitespace-normal py-1',
                      zone === 'free' ? 'bg-lime text-ink' : zone === 'late' ? 'bg-amber-soft text-[#6b4508]' : 'bg-chili text-paper'
                    )}
                  >
                    {copy.tag}
                  </span>
                  <p className="mt-3 text-[20px] leading-snug font-semibold sm:text-[22px] [@media(max-height:700px)]:mt-2 [@media(max-height:700px)]:text-[18px]">{copy.title}</p>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2 sm:text-[15px]">{copy.body}</p>
                  <dl className="mt-4 grid grid-cols-3 gap-2 sm:mt-5 [@media(max-height:700px)]:hidden">
                    {copy.facts.map(([k, v]) => (
                      <div key={k} className="rounded-2xl bg-paper-2 p-3">
                        <dt className="text-[11.5px] text-ink-3">{k}</dt>
                        <dd className="mt-0.5 text-[15px] font-semibold">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </motion.div>
            </div>

            <ChapterNav
              className="mt-4"
              labels={[`Day 0–${dueDays} · On time`, `Day ${dueDays}–${blockDays} · Late`, `Day ${blockDays} onwards · Account blocked`]}
              showLabels
              active={zoneIndex}
              onGo={chapters.goTo}
              onNext={chapters.next}
            />
          </div>
        </div>
      </div>
      <style>{`
        .rules-range::-webkit-slider-thumb{-webkit-appearance:none;width:44px;height:34px;border-radius:12px;background:#13251b;border:3px solid #fbfaf6;box-shadow:0 8px 20px -6px rgb(19 37 27/.5);background-image:linear-gradient(#d5f06a,#d5f06a);background-size:22px 3px;background-repeat:no-repeat;background-position:center 11px}
        .rules-range::-moz-range-thumb{width:40px;height:30px;border-radius:12px;background:#13251b;border:3px solid #fbfaf6;box-shadow:0 8px 20px -6px rgb(19 37 27/.5)}
        .rules-range::-webkit-slider-runnable-track{height:40px;background:transparent}
        .rules-range::-moz-range-track{background:transparent}
        .rules-range:focus-visible{outline:none}
        .rules-range:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 5px rgb(213 240 106/.9)}
      `}</style>
    </section>
  );
}
