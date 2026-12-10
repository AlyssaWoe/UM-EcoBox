import { FlaskConical, Megaphone, Recycle, Users } from 'lucide-react';

const FACTS = [
  {
    year: '2019',
    title: 'UM Introduced a Single-Use Plastic Ban',
    body: 'Universiti Malaya launched its Policy on Single-Use Plastics Banning at Cafeteria and Food Premises in 2019.',
  },
  {
    year: '2024',
    title: 'Zero Single-Use Plastics Guideline',
    body: 'The policy was updated with the Zero Single-Use Plastics Guideline, extending the same goal across campus food premises.',
  },
  {
    year: '89%',
    title: 'Campus Food Premises Still Use Disposables',
    body: 'Seven years into the policy framework, 89% of campus food premises still hand out single-use plastics for takeaway meals.',
  },
];

const OBJECTIVES = [
  {
    icon: Recycle,
    title: 'Reduce Plastic Waste',
    body: 'Reduce single-use plastic consumption by making reusable containers an easy option for takeaway meals.',
  },
  {
    icon: FlaskConical,
    title: 'Pilot System Trial',
    body: 'The pilot at Warung Skoda evaluates student participation and vendor workflows.',
  },
  {
    icon: Users,
    title: 'Encourage Student Participation',
    body: 'Make reusable containers convenient for students, without requiring them to bring their own container or plan ahead.',
  },
  {
    icon: Megaphone,
    title: 'Raise Sustainability Awareness',
    body: 'Help students understand plastic pollution and develop more sustainable habits on campus.',
  },
];

/**
 * Background and objectives, taken from the GreenStride RePACK briefing:
 * the UM policy timeline, the reality gap, and the four RePACK objectives.
 */
export function Background() {
  return (
    <section id="background" tabIndex={-1} className="mx-auto max-w-[1240px] px-4 py-24 sm:px-6 lg:py-32" aria-labelledby="background-title">
      <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div>
          <p className="eyebrow">Founded by RePACK</p>
          <h2 id="background-title" className="display mt-4 text-[clamp(38px,5vw,68px)] font-medium">
            RePACK
            <br />
            <span className="italic">Background</span>
          </h2>
          <p className="mt-6 max-w-[46ch] text-[16px] leading-relaxed text-ink-2">
            RePACK (Reduce Problematic &amp; Unnecessary Single-Use Plastics) is a 24-week (168-day),
            youth-led sustainability initiative with four core team members at Universiti Malaya. It is carried out
            under WWF-Malaysia’s Eco-Champion Awards 2026.
          </p>
          <p className="mt-4 max-w-[46ch] text-[16px] leading-relaxed text-ink-2">
            Universiti Malaya has introduced policies to reduce single-use plastics, but disposable packaging is still used at campus food premises. RePACK
            aims to make reusable containers easier for students to use by providing a borrowing and return system.
          </p>

          <dl className="mt-9 grid gap-3">
            {FACTS.map((fact) => (
              <div key={fact.year} className="flex items-start gap-4 rounded-2xl border border-line bg-card p-4">
                <dt className="num w-14 flex-none text-[22px] leading-none font-medium text-leaf">{fact.year}</dt>
                <dd>
                  <p className="text-[15px] font-semibold">{fact.title}</p>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-ink-3">{fact.body}</p>
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div id="objectives" tabIndex={-1}>
          <p className="eyebrow">Project Objectives</p>
          <h3 className="display mt-4 text-[clamp(30px,3.5vw,44px)] font-medium">Project Objectives</h3>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {OBJECTIVES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="rounded-2xl border border-line bg-card p-5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime-2 text-leaf">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <p className="mt-4 text-[15.5px] font-semibold">{title}</p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-3">{body}</p>
              </li>
            ))}
          </ul>

          <div className="mt-6 rounded-2xl bg-night p-6 text-paper">
            <p className="eyebrow !text-paper/75">Ongoing pilot programme</p>
            <p className="mt-2 text-[15.5px] leading-relaxed text-paper/85">
              The ongoing pilot at Warung Skoda uses 20 containers. Students have 3 days to return a container, and email reminders are sent.
              Students must return containers in person to the same counter on weekdays. This website is being developed for future use by the programme.
            </p>
            <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-paper/10 p-3">
                <dt className="text-[11px] text-paper/75">Containers</dt>
                <dd className="num mt-1 text-[22px] leading-none text-lime">20</dd>
              </div>
              <div className="rounded-xl bg-paper/10 p-3">
                <dt className="text-[11px] text-paper/75">Return period</dt>
                <dd className="num mt-1 text-[22px] leading-none text-lime">3 days</dd>
              </div>
              <div className="rounded-xl bg-paper/10 p-3">
                <dt className="text-[11px] text-paper/75">Account blocked</dt>
                <dd className="num mt-1 text-[22px] leading-none text-lime">Day 10</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
