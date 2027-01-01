import { UserError } from '../domain/errors';
import { newId, type GymDB } from './db';
import type { Measurement } from './types';
import { goalView, pastGoals, valueOn, type BodyGoal, type BodyMonths, type FinishedBodyGoal, type PastBodyGoal } from '../domain/bodyGoal';
import { DEFAULT_REMINDERS, type BodyReminders } from '../domain/bodyReminders';
import { metricSeries } from '../domain/progress';

/* The goal, the period of the charts and the reminders are settings, so they are in every backup. */

export const GOAL_KEY = 'bodyGoal';
export const LAST_GOAL_KEY = 'lastBodyGoal';
/** All ended goals, also the last one. */
export const PAST_GOALS_KEY = 'pastBodyGoals';
export const BODY_MONTHS_KEY = 'bodyMonths';
export const REMINDERS_KEY = 'bodyReminders';

const read = async <T>(db: GymDB, key: string): Promise<T | undefined> => (await db.settings.get(key))?.value as T | undefined;

export const bodyGoal = async (db: GymDB): Promise<BodyGoal | null> => (await read<BodyGoal>(db, GOAL_KEY)) ?? null;
export const lastBodyGoal = async (db: GymDB): Promise<FinishedBodyGoal | null> => (await read<FinishedBodyGoal>(db, LAST_GOAL_KEY)) ?? null;
export const pastBodyGoals = async (db: GymDB): Promise<PastBodyGoal[]> => pastGoals((await read<PastBodyGoal[]>(db, PAST_GOALS_KEY)) ?? [], await lastBodyGoal(db));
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
    if (!metric || metric.archived) throw new UserError('Nie ma takiego pomiaru');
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
    if (!old) throw new UserError('Najpierw wybierz pomiar');
    const goal: BodyGoal = { ...old, ...change };
    for (const v of [change.start, change.target])
      if (v !== undefined && (v === null || !Number.isFinite(v) || v <= 0)) throw new UserError('Wartość musi być większa od 0');
    for (const d of [change.startDate, change.endDate]) if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new UserError('Zła data');
    const start = goal.start ?? (await seriesOf(db, goal.metricId))[0]?.value;
    if (goal.target !== null && goal.target === start) throw new UserError('Wartość docelowa musi różnić się od początkowej');
    if (change.startDate && change.startDate > today) throw new UserError('Data startu nie może być z przyszłości');
    if (change.endDate && change.endDate <= today) throw new UserError('Data realizacji celu musi dotyczyć przyszłości');
    if (goal.startDate && goal.endDate && goal.endDate <= goal.startDate) throw new UserError('Data celu musi być po dacie startu');
    await db.settings.put({ key: GOAL_KEY, value: goal });
    // The chart of the last goal stays only until the next one is set; then it is in the archive alone.
    if (goal.target !== null && (await lastBodyGoal(db))) {
      await db.settings.put({ key: PAST_GOALS_KEY, value: await pastBodyGoals(db) });
      await db.settings.delete(LAST_GOAL_KEY);
    }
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

/** Ends the goal, reached or not. The measurements stay, and so does its chart. */
export async function finishGoal(db: GymDB, today: string): Promise<void> {
  await db.transaction('rw', [db.settings, db.measurements], async () => {
    const goal = await bodyGoal(db);
    if (!goal) throw new UserError('Nie ma celu');
    const series = await seriesOf(db, goal.metricId);
    const months = await bodyMonths(db);
    const view = goalView(goal, series, months, today);
    if (!view) throw new UserError('Najpierw ustaw cel');
    // One by one: a goal from before 2026-12-31.2 may have more fields, which mean nothing now.
    const { metricId, target, startDate, endDate } = goal;
    const finished: PastBodyGoal = { id: newId(), metricId, start: view.start, target, startDate, endDate, finishedOn: today, reached: view.reached, months };
    await db.settings.put({ key: PAST_GOALS_KEY, value: [finished, ...(await pastBodyGoals(db))] });
    await db.settings.put({ key: LAST_GOAL_KEY, value: finished });
    await db.settings.delete(GOAL_KEY);
  });
}

/** Takes an ended goal out of the archive, and its chart out of "Cel"; the measurements stay. */
export async function deletePastGoal(db: GymDB, id: string): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const last = await lastBodyGoal(db);
    const all = await pastBodyGoals(db);
    await db.settings.put({ key: PAST_GOALS_KEY, value: all.filter((g) => g.id !== id) });
    if (last && pastGoals([], last)[0]!.id === id) await db.settings.delete(LAST_GOAL_KEY);
  });
}

/** Deletes the goal without a trace; the measurements stay. */
export async function deleteGoal(db: GymDB): Promise<void> {
  await db.settings.delete(GOAL_KEY);
}
