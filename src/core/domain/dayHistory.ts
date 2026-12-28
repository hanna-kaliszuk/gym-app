import type { Activity, ActivityCheck, Session, SetLog } from '../db/types';
import { dateKey } from './dates';
import { activeMs } from './pauses';

export interface DayWorkout {
  sessionId: string;
  planName: string;
  startedAt: number;
  /** False: only the day of `startedAt` is known. */
  hourKnown: boolean;
  /** Without pauses, to a full minute; null if not known. */
  minutes: number | null;
  setCount: number;
}

export interface DayActivity {
  id: string;
  name: string;
  durationMin: number | null;
}

/** What was done on one day. */
export interface DayHistory {
  /** Every finished workout by hour; also one without sets, so that it can be deleted. */
  workouts: DayWorkout[];
  /** Ticked off that day, also ones deleted or archived since; in the order they were ticked. */
  activities: DayActivity[];
  /** The others in use, by name: those that can still be added. */
  otherActivities: DayActivity[];
}

const shown = (a: Activity): DayActivity => ({ id: a.id, name: a.name, durationMin: a.durationMin ?? null });

/** `date`: 'YYYY-MM-DD'. */
export function dayHistory(
  date: string,
  sessions: Session[],
  sets: Pick<SetLog, 'sessionId'>[],
  activities: Activity[],
  checks: ActivityCheck[],
): DayHistory {
  const byId = new Map(activities.map((a) => [a.id, a]));
  const ticked = checks.filter((c) => c.date === date).sort((a, b) => a.checkedAt - b.checkedAt);
  const tickedIds = new Set(ticked.map((c) => c.activityId));
  return {
    workouts: sessions
      .filter((s) => s.status === 'done' && dateKey(new Date(s.startedAt)) === date)
      .sort((a, b) => a.startedAt - b.startedAt)
      .map((s) => ({
        sessionId: s.id,
        planName: s.planName,
        startedAt: s.startedAt,
        hourKnown: !s.hourUnknown,
        minutes: s.endedAt === undefined ? null : Math.round(activeMs(s.pauses, s.startedAt, s.endedAt) / 60_000),
        setCount: sets.filter((x) => x.sessionId === s.id).length,
      })),
    activities: ticked.flatMap((c) => {
      const activity = byId.get(c.activityId);
      return activity ? [shown(activity)] : [];
    }),
    otherActivities: activities
      .filter((a) => !a.archived && !tickedIds.has(a.id))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(shown),
  };
}
