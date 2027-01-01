import { activePlans } from '../db/plans';
import { useLiveQuery } from 'dexie-react-hooks';
import { backupReminderDue, LAST_EXPORT_KEY, oldestDataAt } from '../backup/backup';
import { db } from '../db/db';
import { savedQueueReset } from '../db/queueReset';
import { startSession } from '../db/repo';
import type { Activity, ActivityCheck, Exercise, Plan, Session, SetLog, Weekday } from '../db/types';
import { dateKey, startOfDay, weekdayOf } from '../domain/dates';
import { latestPerExercise, recentRecords, type RecordEvent } from '../domain/progress';
import { nextTrainingDate, plansByDay, plansFromNext, trainedOn, type QueueReset } from '../domain/queue';
import { weekSummary, workoutsPerWeek, type WeekSummary } from '../domain/weekSummary';

/** Everything the "Trening" start screen shows. */
export interface TrainingHome {
  /** An unfinished workout — the app goes straight back to it (e.g. after closing the app). */
  activeWorkout: Session | null;
  hasPlans: boolean;
  /** Show the backup reminder; `everExported` = a backup was made before (but is old). */
  backupReminder: { everExported: boolean } | null;
  /** Next training day: in how many days (0 = today), which weekday, which plan. */
  next: { daysAway: number; weekday: Weekday; planName: string | null } | null;
  /**
   * Today's workout: waiting; done (any finished workout counts, as in the queue); a day without
   * one; or no plan has a day at all.
   */
  today: 'todo' | 'done' | 'rest' | 'unplanned';
  /** The plan the big start button starts (the next one in the queue, if it has exercises). */
  defaultPlan: Plan | null;
  /** Every plan that can be started (has exercises), queue order first; `inQueue` = it is the next one. */
  otherPlans: { plan: Plan; inQueue: boolean }[];
  /** The same plans for the window that starts a workout: `defaultPlan` first, then as their turns come, without a day last. */
  startPlans: { plan: Plan; inQueue: boolean }[];
  week: WeekSummary;
  /** Workouts per week, last 8 weeks (oldest first). */
  weeks: { weekStart: Date; count: number }[];
  /** Newest record per exercise in the last 30 days, at most 5. */
  records: RecordEvent[];
  /** Scheduled for today, then others (also one-off ones) ticked off today although they are not. */
  todaysActivities: { activity: Activity; done: boolean }[];
  /** The rest: not scheduled today and not ticked off. */
  otherActivities: Activity[];
}

interface TrainingData {
  plans: Plan[];
  sessions: Session[];
  activities: Activity[];
  checks: ActivityCheck[];
  exercises: Exercise[];
  sets: SetLog[];
  lastExport: number | null;
  oldest: number | null;
  queueReset: QueueReset | null;
}

export function buildTrainingHome(d: TrainingData, now: Date): TrainingHome {
  const week = weekSummary(d.plans, d.sessions, d.sets, d.activities, d.checks, now, d.queueReset);
  const next = nextTrainingDate(d.plans, d.sessions, now);
  const today = weekdayOf(now);
  const doneToday = trainedOn(d.sessions, now);
  const checked = new Set(d.checks.filter((c) => c.date === dateKey(now)).map((c) => c.activityId));
  const activities = d.activities.filter((a) => !a.archived || a.onceOn === dateKey(now));
  const scheduled = activities.filter((a) => a.weekdays.includes(today));
  const unscheduled = activities.filter((a) => !a.weekdays.includes(today));
  const startable = d.plans.filter((p) => p.items.length > 0);
  const defaultPlan = week.nextPlan && week.nextPlan.items.length > 0 ? week.nextPlan : (startable[0] ?? null);
  const withQueue = (plan: Plan) => ({ plan, inQueue: plan.id === week.nextPlan?.id });
  // Turns are counted among all plans, also the ones that cannot be started.
  const byTurn = plansFromNext(d.plans, d.sessions, d.queueReset).filter((p) => p.items.length > 0);
  return {
    activeWorkout: d.sessions.find((s) => s.status === 'active') ?? null,
    hasPlans: d.plans.length > 0,
    backupReminder: backupReminderDue(d.lastExport, d.oldest, now.getTime()) ? { everExported: d.lastExport !== null } : null,
    next: next
      ? {
          daysAway: Math.round((next.getTime() - startOfDay(now).getTime()) / 86_400_000),
          weekday: weekdayOf(next),
          planName: week.nextPlan?.name ?? null,
        }
      : null,
    today: doneToday ? 'done' : !next ? 'unplanned' : dateKey(next) === dateKey(now) ? 'todo' : 'rest',
    defaultPlan,
    otherPlans: plansByDay(startable).map(withQueue),
    startPlans: [...new Set([...(defaultPlan ? [defaultPlan] : []), ...byTurn])].map(withQueue),
    week,
    weeks: workoutsPerWeek(d.sessions, d.sets, 8, now),
    records: latestPerExercise(recentRecords(d.exercises, d.sets, d.sessions, now.getTime() - 30 * 86_400_000)).slice(0, 5),
    todaysActivities: [...scheduled, ...unscheduled.filter((a) => checked.has(a.id))].map((activity) => ({
      activity,
      done: checked.has(activity.id),
    })),
    otherActivities: unscheduled.filter((a) => !checked.has(a.id)),
  };
}

/** Live: updates by itself whenever the data changes. `undefined` while loading. */
export function useTrainingHome(): TrainingHome | undefined {
  const data = useLiveQuery(
    async (): Promise<TrainingData> => ({
      plans: await activePlans(db),
      sessions: await db.sessions.toArray(),
      activities: await db.activities.toArray(),
      checks: await db.activityChecks.toArray(),
      exercises: await db.exercises.toArray(),
      sets: await db.sets.toArray(),
      lastExport: ((await db.settings.get(LAST_EXPORT_KEY))?.value as number | undefined) ?? null,
      oldest: await oldestDataAt(db),
      queueReset: await savedQueueReset(db),
    }),
  );
  return data && buildTrainingHome(data, new Date());
}

/** Starts a workout of `plan` (the queue moves on only if it was the queued plan). */
export async function startWorkout(plan: Plan): Promise<void> {
  await startSession(db, plan);
}

/** Ticks an activity off for today (or un-ticks it), also one not scheduled today. */
export async function setActivityDone(activityId: string, done: boolean): Promise<void> {
  const date = dateKey(new Date());
  if (done) await db.activityChecks.put({ activityId, date, checkedAt: Date.now() });
  else await db.activityChecks.delete([activityId, date]);
}
