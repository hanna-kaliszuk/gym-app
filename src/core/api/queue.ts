import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { activePlans } from '../db/plans';
import * as store from '../db/queueReset';
import type { Plan, Session, Weekday } from '../db/types';
import { dateKey, daysBetween } from '../domain/dates';
import { nextInQueue, nextTrainingDate, queueReset, type QueueReset } from '../domain/queue';

/** „Wyzeruj kolejkę” in Ustawienia. */
export interface QueueState {
  /** Next now; `weekday` = the day whose turn it is. Null = no plan has a day, so there is no queue. */
  next: { planName: string; weekday: Weekday } | null;
  /** Next after a reset, on the nearest training day; in how many days that is (0 = today). */
  afterReset: { planName: string; weekday: Weekday; daysAway: number } | null;
  /** A reset would change nothing: the queue is in line with the calendar. */
  agrees: boolean;
  /** Name of the workout being done: until it is finished the queue cannot be reset. */
  inWorkout: string | null;
}

export function queueState(plans: Plan[], sessions: Session[], saved: QueueReset | null, now: Date): QueueState {
  const next = nextInQueue(plans, sessions, saved);
  const reset = queueReset(plans, sessions, now);
  const after = reset && nextInQueue(plans, sessions, reset);
  const date = nextTrainingDate(plans, sessions, now);
  return {
    next: next && { planName: next.plan.name, weekday: next.weekday },
    afterReset: after && date && { planName: after.plan.name, weekday: after.weekday, daysAway: daysBetween(dateKey(now), dateKey(date)) },
    agrees: next?.plan === after?.plan && next?.weekday === after?.weekday,
    inWorkout: sessions.find((s) => s.status === 'active')?.planName ?? null,
  };
}

/** Live. `undefined` while loading. */
export function useQueueState(): QueueState | undefined {
  const data = useLiveQuery(async () => ({
    plans: await activePlans(db),
    sessions: await db.sessions.toArray(),
    saved: await store.savedQueueReset(db),
  }));
  return data && queueState(data.plans, data.sessions, data.saved, new Date());
}

/** Plans and history stay as they are. Throws with a Polish message. */
export const resetQueue = () => store.resetQueue(db, new Date());
