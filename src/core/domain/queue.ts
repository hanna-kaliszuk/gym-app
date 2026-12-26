import type { Plan, Session, Weekday } from '../db/types';
import { addDays, sameDay, startOfDay, weekdayOf } from './dates';

type QueuePlan = Pick<Plan, 'id' | 'name' | 'weekday' | 'createdAt'>;
type QueueSession = Pick<Session, 'planId' | 'inQueue' | 'queueWeekday' | 'status' | 'startedAt'>;

/** Plans that have a weekday form the cycle, ordered Monday → Sunday. */
export function queueCycle<P extends QueuePlan>(plans: P[]): P[] {
  return plans
    .filter((p) => p.weekday !== null)
    .sort((a, b) => a.weekday! - b.weekday! || a.createdAt - b.createdAt || a.name.localeCompare(b.name));
}

/**
 * The plan that is next in the queue. Only finished workouts that were started as the
 * queued plan move the queue (spec §8): skipped days don't, out-of-order plans don't,
 * plans without a day don't.
 */
export function nextQueuedPlan<P extends QueuePlan>(plans: P[], sessions: QueueSession[]): P | null {
  const cycle = queueCycle(plans);
  if (cycle.length === 0) return null;

  let last: QueueSession | null = null;
  for (const s of sessions) {
    if (s.status === 'done' && s.inQueue && (!last || s.startedAt > last.startedAt)) last = s;
  }
  if (!last) return cycle[0]!;

  const idx = cycle.findIndex((p) => p.id === last.planId);
  if (idx >= 0) return cycle[(idx + 1) % cycle.length]!;

  // The last queued plan was deleted or lost its day: continue after its old weekday.
  const lastDay = last.queueWeekday ?? -1;
  return cycle.find((p) => p.weekday! > lastDay) ?? cycle[0]!;
}

/** True if starting `planId` now counts as doing the queued workout. */
export function isQueuedPlan(planId: string, plans: QueuePlan[], sessions: QueueSession[]): boolean {
  return nextQueuedPlan(plans, sessions)?.id === planId;
}

export function trainingWeekdays(plans: QueuePlan[]): Set<Weekday> {
  return new Set(plans.filter((p) => p.weekday !== null).map((p) => p.weekday!));
}

/**
 * The nearest training day from today on (spec §8: the countdown goes to the nearest
 * training day). Today is skipped if a workout was already finished today.
 */
export function nextTrainingDate(plans: QueuePlan[], sessions: QueueSession[], now: Date): Date | null {
  const days = trainingWeekdays(plans);
  if (days.size === 0) return null;
  const doneToday = sessions.some((s) => s.status === 'done' && sameDay(new Date(s.startedAt), now));
  const today = startOfDay(now);
  for (let d = doneToday ? 1 : 0; d <= 7; d++) {
    const date = addDays(today, d);
    if (days.has(weekdayOf(date))) return date;
  }
  return null;
}
