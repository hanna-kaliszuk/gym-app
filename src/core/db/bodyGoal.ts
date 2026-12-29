import type { GymDB } from './db';
import type { Measurement } from './types';
import { goalView, isReached, valueOn, type BodyGoal, type BodyMonths, type FinishedBodyGoal } from '../domain/bodyGoal';
import { DEFAULT_REMINDERS, type BodyReminders } from '../domain/bodyReminders';
import { metricSeries } from '../domain/progress';

/* The goal, the period of the charts and the reminders are settings, so they are in every backup. */

export const GOAL_KEY = 'bodyGoal';
export const LAST_GOAL_KEY = 'lastBodyGoal';
export const BODY_MONTHS_KEY = 'bodyMonths';
export const REMINDERS_KEY = 'bodyReminders';

const read = async <T>(db: GymDB, key: string): Promise<T | undefined> => (await db.settings.get(key))?.value as T | undefined;

export const bodyGoal = async (db: GymDB): Promise<BodyGoal | null> => (await read<BodyGoal>(db, GOAL_KEY)) ?? null;
export const lastBodyGoal = async (db: GymDB): Promise<FinishedBodyGoal | null> => (await read<FinishedBodyGoal>(db, LAST_GOAL_KEY)) ?? null;
export const bodyMonths = async (db: GymDB): Promise<BodyMonths> => (await read<BodyMonths>(db, BODY_MONTHS_KEY)) ?? 3;
export const bodyReminders = async (db: GymDB): Promise<BodyReminders> => ({ ...DEFAULT_REMINDERS, ...(await read<BodyReminders>(db, REMINDERS_KEY)) });

export async function chooseBodyMonths(db: GymDB, months: BodyMonths): Promise<void> {
  await db.settings.put({ key: BODY_MONTHS_KEY, value: months });
}

/** Saves what was chosen; the other reminder stays. */
export async function chooseReminders(db: GymDB, change: Partial<BodyReminders>): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    await db.settings.put({ key: REMINDERS_KEY, value: { ...(await bodyReminders(db)), ...change } });
  });
}

export const seriesOf = async (db: GymDB, metricId: string): Promise<Measurement[]> =>
  metricSeries(metricId, await db.measurements.where('[metricId+date]').between([metricId, ''], [metricId, '\uffff']).toArray());

/** The measurement of the goal; the start is its last value. Another one than before begins a new goal. */
export async function chooseGoalMetric(db: GymDB, metricId: string): Promise<void> {
  await db.transaction('rw', [db.settings, db.metrics, db.measurements], async () => {
    const metric = await db.metrics.get(metricId);
    if (!metric || metric.archived) throw new Error('Nie ma takiego pomiaru');
    if ((await bodyGoal(db))?.metricId === metricId) return;
    const start = (await seriesOf(db, metricId)).at(-1)?.value ?? null;
    const goal: BodyGoal = { metricId, start, target: null, startDate: null, endDate: null };
    await db.settings.put({ key: GOAL_KEY, value: goal });
  });
}

type GoalChange = Partial<Pick<BodyGoal, 'start' | 'target' | 'startDate' | 'endDate'>>;

/** `today`: 'YYYY-MM-DD'. Throws with a Polish message; then nothing is saved. */
export async function changeGoal(db: GymDB, change: GoalChange, today: string): Promise<void> {
  await db.transaction('rw', [db.settings, db.measurements], async () => {
    const old = await bodyGoal(db);
    if (!old) throw new Error('Najpierw wybierz pomiar');
    const goal: BodyGoal = { ...old, ...change };
    for (const v of [change.start, change.target])
      if (v !== undefined && (v === null || !Number.isFinite(v) || v <= 0)) throw new Error('Wartość musi być większa od 0');
    for (const d of [change.startDate, change.endDate]) if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Zła data');
    const start = goal.start ?? (await seriesOf(db, goal.metricId))[0]?.value;
    if (goal.target !== null && goal.target === start) throw new Error('Wartość docelowa musi różnić się od początkowej');
    if (change.startDate && change.startDate > today) throw new Error('Data startu nie może być z przyszłości');
    if (change.endDate && change.endDate <= today) throw new Error('Data realizacji celu musi dotyczyć przyszłości');
    if (goal.startDate && goal.endDate && goal.endDate <= goal.startDate) throw new Error('Data celu musi być po dacie startu');
    // A changed goal may be reached, or late, once more.
    if ('start' in change || 'target' in change) delete goal.reachedSeen;
    if ('endDate' in change) delete goal.lateSeen;
    await db.settings.put({ key: GOAL_KEY, value: goal });
    // The chart of the last goal stays only until the next one is set.
    if (goal.target !== null) await db.settings.delete(LAST_GOAL_KEY);
  });
}

/**
 * The start is the last measurement, so with a start date from the past it may be wrong: the one from
 * that day, to be proposed. Null when there is nothing better than the start that is set.
 */
export async function goalStartThen(db: GymDB): Promise<Measurement | null> {
  const goal = await bodyGoal(db);
  if (!goal?.startDate) return null;
  const then = valueOn(await seriesOf(db, goal.metricId), goal.startDate);
  return then && then.value !== goal.start && then.value !== goal.target ? then : null;
}

/** "Jeszcze nie", or the window about the date closed: that question does not come back. */
export async function putOffGoalQuestion(db: GymDB, question: 'reached' | 'late'): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const goal = await bodyGoal(db);
    if (goal) await db.settings.put({ key: GOAL_KEY, value: { ...goal, [question === 'reached' ? 'reachedSeen' : 'lateSeen']: true } });
  });
}

/** Ends the goal, reached or not. The measurements stay, and so does its chart. */
export async function finishGoal(db: GymDB, today: string): Promise<void> {
  await db.transaction('rw', [db.settings, db.measurements], async () => {
    const goal = await bodyGoal(db);
    if (!goal) throw new Error('Nie ma celu');
    const series = await seriesOf(db, goal.metricId);
    const view = goalView(goal, series, await bodyMonths(db), today);
    if (!view) throw new Error('Najpierw ustaw cel');
    const { reachedSeen: _r, lateSeen: _l, ...rest } = goal;
    const finished: FinishedBodyGoal = { ...rest, start: view.start, finishedOn: today, reached: view.reached };
    await db.settings.put({ key: LAST_GOAL_KEY, value: finished });
    await db.settings.delete(GOAL_KEY);
  });
}

/** Deletes the goal without a trace; the measurements stay. */
export async function deleteGoal(db: GymDB): Promise<void> {
  await db.settings.delete(GOAL_KEY);
}

/**
 * After a change of measurements: a goal that is no longer reached (a mistake was corrected)
 * will ask again when it is. Call inside a transaction with `settings` and `measurements`.
 */
export async function recheckGoal(db: GymDB): Promise<void> {
  const goal = await bodyGoal(db);
  if (!goal?.reachedSeen || goal.target === null) return;
  const series = await seriesOf(db, goal.metricId);
  const start = goal.start ?? series[0]?.value;
  const now = series.at(-1)?.value;
  if (start !== undefined && now !== undefined && isReached(start, goal.target, now)) return;
  const { reachedSeen: _, ...rest } = goal;
  await db.settings.put({ key: GOAL_KEY, value: rest });
}

