import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import './WhyEcoBox.css';

const BENEFITS = [
  {
    title: 'Free up your bag space',
    description:
      'Skip carrying an empty container all day—borrow one when you decide to get a takeaway meal. Pick up an EcoBox at any participating KK hub and return it to any participating hub within three days.',
  },
  {
    title: 'Save on takeaway fees',
    description:
      'Stalls often charge RM0.30–RM0.50 extra for a disposable box. With EcoBox, borrowing is completely free—just pay a RM5 deposit that you get right back when you return the container.',
  },
  {
    title: 'Carry hot meals with confidence',
    description:
      'Paper and thin plastic boxes soften when filled with hot, saucy food. EcoBox’s sturdy metal container holds its shape, making meals like curry or soupy noodles much easier and safer to carry.',
  },
  {
    title: 'Play your part on Earth Online',
    description:
      "You don't need a massive lifestyle overhaul to protect the planet—every box you reuse cuts real plastic waste on campus, starting with everyday players like you and me.",
  },
];

export function WhyEcoBox() {
  return (
    <section id="why-ecobox" className="border-y border-line bg-paper" aria-labelledby="why-ecobox-title">
      <div className="mx-auto max-w-[1240px] px-4 py-14 sm:px-6 sm:py-20">
        <h2 id="why-ecobox-title" className="display text-[clamp(38px,5vw,68px)] font-medium">
          Why use <span className="italic">EcoBox?</span>
        </h2>
        <ul className="mt-7 grid gap-4 sm:mt-9 sm:grid-cols-2">
          {BENEFITS.map(({ title, description }) => (
            <li key={title}>
              <details className="ecobox-benefit-box">
                <summary className="ecobox-benefit-lid">
                  <span className="ecobox-benefit-handle" aria-hidden="true" />
                  <span className="ecobox-benefit-brand" aria-hidden="true">UM EcoBox</span>
                  <h3 className="ecobox-benefit-title">{title}</h3>
                  <span className="ecobox-benefit-action" aria-hidden="true">
                    <span className="ecobox-benefit-open-label">Tap to open</span>
                    <span className="ecobox-benefit-close-label">Tap to close</span>
                    <span className="ecobox-benefit-toggle"><Plus size={18} /></span>
                  </span>
                  <span className="ecobox-benefit-clip ecobox-benefit-clip-left" aria-hidden="true" />
                  <span className="ecobox-benefit-clip ecobox-benefit-clip-right" aria-hidden="true" />
                </summary>
                <div className="ecobox-benefit-interior">
                  <p>{description}</p>
                </div>
              </details>
            </li>
          ))}
        </ul>
        <Link to="/login?mode=register" className="btn btn-primary mt-7 w-full sm:w-auto">
          Get started
        </Link>
      </div>
    </section>
  );
}
