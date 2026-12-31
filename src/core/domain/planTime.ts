import type { Session } from '../db/types';
import { activeMs } from './pauses';

/** How long a plan usually takes. `workouts` = how many it is based on. */
export interface PlanTime {
  /** null = not known yet: no workout with it was done to the end. */
  minutes: number | null;
  workouts: number;
}

const LAST_WORKOUTS = 5;

/**
 * Time of a plan from its last finished workouts, without pauses, to the nearest 5 minutes.
 * Workouts ended early are left out (they say nothing about the whole plan). The middle value,
 * not the average: one workout someone forgot to finish does not change it.
 */
export function planTime(planId: string, sessions: Session[]): PlanTime {
  const minutes = sessions
    .filter((s) => s.planId === planId && s.status === 'done' && !s.endedEarly && s.endedAt !== undefined)
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, LAST_WORKOUTS)
    .map((s) => activeMs(s.pauses, s.startedAt, s.endedAt!) / 60_000)
    .sort((a, b) => a - b);
  if (minutes.length === 0) return { minutes: null, workouts: 0 };
  const half = Math.floor(minutes.length / 2);
  const middle = minutes.length % 2 ? minutes[half]! : (minutes[half - 1]! + minutes[half]!) / 2;
  return { minutes: Math.max(5, Math.round(middle / 5) * 5), workouts: minutes.length };
}
