import type { Activity, ActivityCheck, Plan, Session } from '../db/types';
import { addDays, dateKey, startOfWeek, weekdayOf } from './dates';
import { nextQueuedPlan, trainingWeekdays } from './queue';

export interface WeekSummary {
  weekStart: Date;
  workoutsDone: number;
  /** Number of training days in the current Monday–Sunday week. */
  workoutsPlanned: number;
  activitiesDone: number;
  activitiesPlanned: number;
  nextPlan: Plan | null;
}

export function weekSummary(
  plans: Plan[],
  sessions: Session[],
  activities: Activity[],
  checks: ActivityCheck[],
  now: Date,
): WeekSummary {
  const weekStart = startOfWeek(now);
  const weekEnd = addDays(weekStart, 7);
  const inWeek = (t: number) => t >= weekStart.getTime() && t < weekEnd.getTime();

  const workoutsDone = sessions.filter((s) => s.status === 'done' && inWeek(s.startedAt)).length;
  const workoutsPlanned = trainingWeekdays(plans).size;

  // Activity slots this week: one per (activity, scheduled day).
  const slots = new Set<string>();
  for (let d = 0; d < 7; d++) {
    const day = addDays(weekStart, d);
    for (const a of activities) {
      if (!a.archived && a.weekdays.includes(weekdayOf(day))) slots.add(`${a.id}|${dateKey(day)}`);
    }
  }
  const activitiesDone = checks.filter((c) => slots.has(`${c.activityId}|${c.date}`)).length;

  return {
    weekStart,
    workoutsDone,
    workoutsPlanned,
    activitiesDone,
    activitiesPlanned: slots.size,
    nextPlan: nextQueuedPlan(plans, sessions),
  };
}

/** Finished workouts per week for the last `weeks` weeks (oldest first). */
export function workoutsPerWeek(sessions: Session[], weeks: number, now: Date): { weekStart: Date; count: number }[] {
  const current = startOfWeek(now);
  const result: { weekStart: Date; count: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const ws = addDays(current, -7 * i);
    const we = addDays(ws, 7);
    const count = sessions.filter(
      (s) => s.status === 'done' && s.startedAt >= ws.getTime() && s.startedAt < we.getTime(),
    ).length;
    result.push({ weekStart: ws, count });
  }
  return result;
}
