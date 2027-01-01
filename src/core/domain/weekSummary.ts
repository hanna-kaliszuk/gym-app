import type { Activity, ActivityCheck, Plan, Session, SetLog, Weekday } from '../db/types';
import { addDays, dateKey, startOfWeek, weekdayOf } from './dates';
import { nextQueuedPlan, trainingWeekdays, type QueueReset } from './queue';

type SetOwner = Pick<SetLog, 'sessionId'>;

/**
 * Workouts that count towards the week: finished, with at least one saved set. One without sets
 * (e.g. finished by mistake) does not count, the same as in the calendar. One whose sets were
 * deleted later, together with their exercise, still does.
 */
export function countedWorkouts(sessions: Session[], sets: SetOwner[]): Session[] {
  const withSets = new Set(sets.map((s) => s.sessionId));
  return sessions.filter((s) => s.status === 'done' && (withSets.has(s.id) || s.setsDeleted));
}

export interface WeekDay {
  date: Date;
  /** There was a workout that counts (see countedWorkouts). */
  trained: boolean;
  /**
   * A training day still to come, or today with its workout still to do. A missed one is not
   * ahead: its workout waits in the queue.
   */
  ahead: boolean;
  today: boolean;
}

export interface WeekSummary {
  weekStart: Date;
  /** Monday to Sunday. */
  days: WeekDay[];
  workoutsDone: number;
  /** Number of training days in the current Monday–Sunday week. */
  workoutsPlanned: number;
  /** As many workouts as training days; never without training days. */
  goalMet: boolean;
  activitiesDone: number;
  activitiesPlanned: number;
  nextPlan: Plan | null;
}

export function weekSummary(
  plans: Plan[],
  sessions: Session[],
  sets: SetOwner[],
  activities: Activity[],
  checks: ActivityCheck[],
  now: Date,
  reset: QueueReset | null = null,
): WeekSummary {
  const weekStart = startOfWeek(now);
  const weekEnd = addDays(weekStart, 7);
  const inWeek = (t: number) => t >= weekStart.getTime() && t < weekEnd.getTime();

  const workoutsDone = countedWorkouts(sessions, sets).filter((s) => inWeek(s.startedAt)).length;
  const trainingDays = trainingWeekdays(plans);
  const workoutsPlanned = trainingDays.size;

  const today = dateKey(now);
  const trainedOn = new Set(countedWorkouts(sessions, sets).map((s) => dateKey(new Date(s.startedAt))));
  // Any finished workout settles today, also one without sets, the same as in the queue.
  const doneToday = sessions.some((s) => s.status === 'done' && dateKey(new Date(s.startedAt)) === today);
  const days = Array.from({ length: 7 }, (_, i): WeekDay => {
    const date = addDays(weekStart, i);
    const key = dateKey(date);
    const trained = trainedOn.has(key);
    const toCome = key > today || (key === today && !doneToday);
    return { date, trained, ahead: !trained && toCome && trainingDays.has(i as Weekday), today: key === today };
  });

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
    days,
    workoutsDone,
    workoutsPlanned,
    goalMet: workoutsPlanned > 0 && workoutsDone >= workoutsPlanned,
    activitiesDone,
    activitiesPlanned: slots.size,
    nextPlan: nextQueuedPlan(plans, sessions, reset),
  };
}

/** Workouts per week (see countedWorkouts) for the last `weeks` weeks (oldest first). */
export function workoutsPerWeek(
  sessions: Session[],
  sets: SetOwner[],
  weeks: number,
  now: Date,
): { weekStart: Date; count: number }[] {
  const counted = countedWorkouts(sessions, sets);
  const current = startOfWeek(now);
  const result: { weekStart: Date; count: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const ws = addDays(current, -7 * i);
    const we = addDays(ws, 7);
    const count = counted.filter((s) => s.startedAt >= ws.getTime() && s.startedAt < we.getTime()).length;
    result.push({ weekStart: ws, count });
  }
  return result;
}
