import { Plus } from 'lucide-react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Rules } from '../lib/api';
import { useSession } from '../lib/session';

export function Faq({ rules }: { rules: Rules | null }) {
  const deposit = rules?.depositRm ?? 5;
  const due = rules?.borrowHours ?? 72;
  const block = rules?.blockHours ?? 240;
  const items = [
    {
      q: `How does the RM${deposit} deposit work?`,
      a: `Pay RM${deposit} at your selected KK hub counter (cash or Touch ’n Go) when you borrow a container. Collect the deposit at the participating hub where you return it. EcoBox does not accept online payments.`,
    },
    {
      q: 'Where can I return the container?',
      a: 'Return the container to any participating KK hub, including a different hub from where you borrowed it. The campus map shows the hub, its opening hours and the walking route.',
    },
    {
      q: 'Why do I need to take a photo when returning the container?',
      a: 'The photo helps verify that the container has been returned to a participating KK counter. A compressed photo is checked by Gemini for the presence of a container. The backend stores its fingerprint and a copy for committee review. Gemini does not identify the container model. Each photo can only be used once. Screenshots and downloaded images are not accepted.',
    },
    {
      q: `What happens if I return the container after ${Math.round(due / 24)} days?`,
      a: `You can still return the container, but you will not earn points. Reminder emails are sent on Days 1–3, followed by a warning every day from Day 4. On Day ${Math.round(block / 24)}, your account is blocked until the person in charge receives the container.`,
    },
    {
      q: 'Can I borrow two containers at the same time?',
      a: 'No. You can borrow one container at a time. After you return it, you can borrow another container.',
    },
    {
      q: 'What information can Ask EcoBox access?',
      a: 'Ask EcoBox uses information already stored in EcoBox, such as your borrowed container, return deadline, points and residential college. It can also access live hub stock. If you share your location, it is used once to show the walking route and is not saved.',
    },
    {
      q: 'What should I do if I lose or damage a container?',
      a: 'Contact the person in charge through WhatsApp using the link in the footer.',
    },
  ];
  return (
    <section id="faq" tabIndex={-1} className="mx-auto max-w-[1240px] px-4 py-24 sm:px-6 lg:py-32" aria-labelledby="faq-title">
      <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div>
          <h2 id="faq-title" className="display mt-4 text-[clamp(40px,5vw,68px)] font-medium">
            Frequently Asked <span className="italic">Questions</span>
          </h2>
          <p className="mt-6 max-w-[40ch] text-[17px] leading-relaxed text-ink-2">Find answers to common questions about borrowing, returning and using EcoBox.</p>
        </div>
        <div className="divide-y divide-line border-y border-line">
          {items.map((item) => (
            <details key={item.q} className="group py-1">
              <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-semibold [&::-webkit-details-marker]:hidden">
                {item.q}
                <Plus size={20} className="flex-none transition-transform duration-300 group-open:rotate-45" aria-hidden="true" />
              </summary>
              <p className="max-w-[60ch] pb-5 text-[15.5px] leading-relaxed text-ink-2">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  const { user } = useSession();
  return (
    <section className="mx-auto max-w-[1240px] px-4 pb-24 sm:px-6" aria-labelledby="cta-title">
      <div className="grain relative overflow-hidden rounded-[36px] bg-lime px-6 py-16 text-center sm:px-12 sm:py-24">
        <h2 id="cta-title" className="display mx-auto max-w-[16ch] text-[clamp(42px,6.4vw,96px)] font-medium">
          Start Using <span className="italic">EcoBox</span>
        </h2>
        <p className="mx-auto mt-5 max-w-[40ch] text-[17px] text-ink-2">Create an account before your next meal. You can borrow a container at any participating KK counter.</p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link to={user ? user.homePath : '/login?mode=register'} className="btn btn-primary !min-h-[56px] !px-7 text-[16px]">
            {user ? (user.role === 'ADMIN' ? 'Open the console' : 'Go to my box') : 'Create my account'} <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link to="/map" className="btn btn-ghost !min-h-[56px] !px-7 text-[16px] !shadow-[inset_0_0_0_1.5px_var(--color-ink)]">
            View available containers
          </Link>
        </div>
      </div>
    </section>
  );
}
