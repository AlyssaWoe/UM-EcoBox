import { project } from '../lib/campus';
/** Illustrative straight-line route, not turn-by-turn directions. The live hub map opens real navigation. */
export const STORY_LEG_A = [project(3.1174119, 101.6593829), project(3.11747, 101.6551)];
export const STORY_LEG_B = [...STORY_LEG_A].reverse();
export const STORY_WALK = { aMeters: 600, aMinutes: 8, bMeters: 600, bMinutes: 8 };
