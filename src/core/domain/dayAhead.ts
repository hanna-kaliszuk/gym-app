import type { Activity, Plan, Session, Weekday } from '../db/types';
import { weekdayOf } from './dates';
import type { DayActivity } from './dayHistory';
import { byName } from './names';
import { planTime, type PlanTime } from './planTime';
import { turnsOn, type QueueReset } from './queue';

export interface PlanAhead {
  plan: Plan;
  time: PlanTime;
  /** The day whose turn it is in the queue, if it is not this one; null = the plan is on its own day. */
  movedFrom: Weekday | null;
}

/** What is planned for a day still to come. */
export interface DayAhead {
  /** From the queue (see turnsOn), so a missed workout moves the later ones. */
  plans: PlanAhead[];
  /** By name. */
  activities: DayActivity[];
}

export function dayAhead(
  date: Date,
  plans: Plan[],
  sessions: Session[],
  activities: Activity[],
  now: Date,
  reset: QueueReset | null = null,
): DayAhead {
  const weekday = weekdayOf(date);
  return {
    plans: turnsOn(plans, sessions, date, now, reset).map((turn) => ({
      plan: turn.plan,
      time: planTime(turn.plan.id, sessions),
      movedFrom: turn.weekday === weekday ? null : turn.weekday,
    })),
    activities: activities
      .filter((a) => !a.archived && a.weekdays.includes(weekday))
      .sort(byName)
      .map((a) => ({ id: a.id, name: a.name, durationMin: a.durationMin ?? null })),
  };
}
