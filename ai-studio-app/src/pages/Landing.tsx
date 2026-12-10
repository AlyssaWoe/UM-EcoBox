import { useEffect, useState } from 'react';
import { Background } from '../landing/Background';
import { DayStory } from '../landing/DayStory';
import { Faq, FinalCta } from '../landing/Faq';
import { ForCommittee } from '../landing/ForCommittee';
import { Hero } from '../landing/Hero';
import { IdleHint } from '../landing/IdleHint';
import { LiveCampus } from '../landing/LiveCampus';
import { PlasticMath } from '../landing/PlasticMath';
import { RulesScrubber } from '../landing/RulesScrubber';
import { WhyEcoBox } from '../landing/WhyEcoBox';
import { api, type College, type LeagueRow, type Stall, type Stats } from '../lib/api';
import { useSession } from '../lib/session';

/**
 * Landing narrative:
 * 1 Hero: the promise, with live stock from Java
 * 2 Why EcoBox: reasons to borrow a box
 * 3 Background & objectives: the UM policy gap and the four RePACK goals
 * 4 The 30-gram problem: why it matters (scroll-driven data story)
 * 5 A Tuesday with EcoBox: how it fits a real day (pinned scrollytelling)
 * 6 Rules: what happens at every hour (interactive)
 * 7 Live campus: proof it's running (real data)
 * 8 For the committee: the society's side
 * 9 FAQ and final call to action
 */
export default function Landing() {
  const { config } = useSession();
  const [stats, setStats] = useState<Stats | null>(null);
  const [stalls, setStalls] = useState<Stall[] | null>(null);
  const [colleges, setColleges] = useState<College[] | null>(null);
  const [league, setLeague] = useState<LeagueRow[] | null>(null);

  useEffect(() => {
    let alive = true;
    api.stats().then((s) => alive && setStats(s)).catch(() => undefined);
    api.locations().then((s) => alive && setStalls(s)).catch(() => undefined);
    api.collegeActivity().then((f) => alive && setColleges(f)).catch(() => undefined);
    api.league().then((l) => alive && setLeague(l)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  return (
    <>
      <Hero stats={stats} />
      <WhyEcoBox />
      <Background />
      <PlasticMath />
      <DayStory stalls={stalls} />
      <RulesScrubber rules={config?.rules ?? null} />
      <LiveCampus stats={stats} stalls={stalls} colleges={colleges} league={league} />
      <ForCommittee stats={stats} league={league} />
      <Faq rules={config?.rules ?? null} />
      <FinalCta />
      <IdleHint />
    </>
  );
}
