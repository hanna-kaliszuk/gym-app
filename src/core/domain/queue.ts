import type { Plan, Session, Weekday } from '../db/types';
import { addDays, dateKey, daysBetween, sameDay, startOfDay, weekdayOf } from './dates';
import { byName } from './names';

type QueuePlan = Pick<Plan, 'id' | 'name' | 'weekdays' | 'createdAt'>;
type QueueSession = Pick<Session, 'planId' | 'inQueue' | 'queueWeekday' | 'status' | 'startedAt'>;

/** One turn in the queue: a plan on one of its days. A plan with two days has two turns. */
export interface QueueTurn<P> {
  plan: P;
  weekday: Weekday;
}

/**
 * The queue set by hand („Wyzeruj kolejkę”): this turn is next, whatever was done before `from`.
 * Workouts from then on move it as always.
 */
export interface QueueReset {
  /** ms */
  from: number;
  planId: string;
  weekday: Weekday;
}

/**
 * All turns of a week, Monday → Sunday: the cycle the queue goes through. The name decides only
 * between plans of one day made at the same moment (imported together). On purpose not `byName`:
 * another order here could change which workout is next.
 */
export function queueCycle<P extends QueuePlan>(plans: P[]): QueueTurn<P>[] {
  return plans
    .flatMap((plan) => plan.weekdays.map((weekday) => ({ plan, weekday })))
    .sort((a, b) => a.weekday - b.weekday || a.plan.createdAt - b.plan.createdAt || a.plan.name.localeCompare(b.plan.name));
}

/** Plans of one day, in the order of the queue: the older one first. */
export const plansOn = <P extends QueuePlan>(plans: P[], day: Weekday): P[] =>
  queueCycle(plans)
    .filter((t) => t.weekday === day)
    .map((t) => t.plan);

/** Every plan once, in the order of its first day; plans without a day last. */
export function plansByDay<P extends QueuePlan>(plans: P[]): P[] {
  return [...new Set([...queueCycle(plans).map((t) => t.plan), ...plans])];
}

/**
 * The turn that is next in the queue. Only finished workouts that were started as the
 * queued plan move the queue (spec §8): skipped days don't, out-of-order plans don't,
 * plans without a day don't. After a `reset` only workouts since then count.
 */
export function nextInQueue<P extends QueuePlan>(plans: P[], sessions: QueueSession[], reset: QueueReset | null = null): QueueTurn<P> | null {
  const cycle = queueCycle(plans);
  if (cycle.length === 0) return null;

  let last: QueueSession | null = null;
  for (const s of sessions) {
    if (s.status === 'done' && s.inQueue && s.startedAt >= (reset?.from ?? 0) && (!last || s.startedAt > last.startedAt)) last = s;
  }
  if (!last) return reset ? resetTurn(cycle, reset) : cycle[0]!;

  const { planId, queueWeekday } = last;
  const own = cycle.filter((t) => t.plan.id === planId);
  // The same turn; or the plan's only day, if it was moved to another one since.
  const done = own.find((t) => t.weekday === queueWeekday) ?? (own.length === 1 ? own[0] : undefined);
  if (done) return cycle[(cycle.indexOf(done) + 1) % cycle.length]!;

  // That turn is gone (plan deleted, its days changed): continue after its old weekday.
  const lastDay = queueWeekday ?? -1;
  return cycle.find((t) => t.weekday > lastDay) ?? cycle[0]!;
}

/** The turn that was set; if it is gone, the nearest one from its day on: of its plan, or else of any. */
function resetTurn<P extends QueuePlan>(cycle: QueueTurn<P>[], { planId, weekday }: QueueReset): QueueTurn<P> {
  const own = cycle.filter((t) => t.plan.id === planId);
  const left = own.length > 0 ? own : cycle;
  return left.find((t) => t.weekday >= weekday) ?? left[0]!;
}

export function nextQueuedPlan<P extends QueuePlan>(plans: P[], sessions: QueueSession[], reset: QueueReset | null = null): P | null {
  return nextInQueue(plans, sessions, reset)?.plan ?? null;
}

/**
 * Every plan once, in the order they are likely to be started: the next one in the queue, then
 * the others as their nearest turns come; plans without a day last, by name.
 */
export function plansFromNext<P extends QueuePlan>(plans: P[], sessions: QueueSession[], reset: QueueReset | null = null): P[] {
  const cycle = queueCycle(plans);
  const next = nextInQueue(plans, sessions, reset);
  const start = cycle.findIndex((t) => t.plan === next?.plan && t.weekday === next.weekday);
  const turns = start < 0 ? cycle : [...cycle.slice(start), ...cycle.slice(0, start)];
  const free = plans.filter((p) => p.weekdays.length === 0).sort(byName);
  return [...new Set([...turns.map((t) => t.plan), ...free])];
}

export function trainingWeekdays(plans: QueuePlan[]): Set<Weekday> {
  return new Set(plans.flatMap((p) => p.weekdays));
}

/** Any finished workout counts, also one out of the queue. */
export function trainedOn(sessions: Pick<Session, 'status' | 'startedAt'>[], day: Date): boolean {
  return sessions.some((s) => s.status === 'done' && sameDay(new Date(s.startedAt), day));
}

/**
 * The nearest training day from today on (spec §8: the countdown goes to the nearest
 * training day). Today is skipped if a workout was already finished today.
 */
export function nextTrainingDate(plans: QueuePlan[], sessions: QueueSession[], now: Date): Date | null {
  const days = trainingWeekdays(plans);
  if (days.size === 0) return null;
  const today = startOfDay(now);
  for (let d = trainedOn(sessions, now) ? 1 : 0; d <= 7; d++) {
    const date = addDays(today, d);
    if (days.has(weekdayOf(date))) return date;
  }
  return null;
}

/**
 * The turns expected on `date`, today or later, if no training day is missed until then. Every
 * training day takes as many turns as it has plans, starting with today, unless there was a workout
 * today. So the first turn of the nearest training day is always the next one in the queue.
 */
export function turnsOn<P extends QueuePlan>(
  plans: P[],
  sessions: QueueSession[],
  date: Date,
  now: Date,
  reset: QueueReset | null = null,
): QueueTurn<P>[] {
  const cycle = queueCycle(plans);
  const next = nextInQueue(plans, sessions, reset);
  const turnsOf = (day: Date) => cycle.filter((t) => t.weekday === weekdayOf(day)).length;
  let at = cycle.findIndex((t) => t.plan === next?.plan && t.weekday === next.weekday);
  const last = daysBetween(dateKey(now), dateKey(date));
  const first = trainedOn(sessions, now) ? 1 : 0;
  if (at < 0 || last < first) return [];
  for (let d = first; d < last; d++) at += turnsOf(addDays(startOfDay(now), d));
  return Array.from({ length: turnsOf(date) }, (_, i) => cycle[(at + i) % cycle.length]!);
}

/**
 * A reset that puts the queue in line with the calendar: next is the first plan of the nearest
 * training day. Null without training days.
 */
export function queueReset(plans: QueuePlan[], sessions: QueueSession[], now: Date): QueueReset | null {
  const date = nextTrainingDate(plans, sessions, now);
  const turn = date && queueCycle(plans).find((t) => t.weekday === weekdayOf(date));
  if (!turn) return null;
  // From the start of the day, so that today's workout added later counts: it is saved with the
  // time of noon. But what was already done today does not count.
  const from = trainedOn(sessions, now) ? now : startOfDay(now);
  return { from: from.getTime(), planId: turn.plan.id, weekday: turn.weekday };
}
