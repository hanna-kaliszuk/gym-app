import { useLiveQuery } from 'dexie-react-hooks';
import * as store from '../db/bodyGoal';
import { db } from '../db/db';
import type { Measurement, Metric } from '../db/types';
import {
  endDatePassed,
  finishedView,
  goalNews,
  goalView,
  type BodyGoal,
  type BodyGoalView,
  type BodyMonths,
  type FinishedBodyGoal,
  type GoalNews,
  type PastBodyGoal,
} from '../domain/bodyGoal';
import { reminderState, type BodyReminders, type ReminderState } from '../domain/bodyReminders';
import { dateKey } from '../domain/dates';
import { UserError } from '../domain/errors';
import { parseNumber } from '../domain/numbers';
import { named } from '../domain/metricName';
import { T } from '../texts';

export interface BodyGoalData {
  /** The goal being set or followed; `view` is null until it has a target and a start, and `missing` says which one has to come. */
  goal: {
    metric: Metric;
    settings: BodyGoal;
    view: BodyGoalView | null;
    missing: 'target' | 'measurement' | null;
    /** Also when the goal is reached, or has no target yet. */
    endDatePassed: boolean;
  } | null;
  /** The last goal, already ended: for its paler chart. Null once a new goal is set. */
  finished: { metric: Metric; goal: FinishedBodyGoal; view: BodyGoalView } | null;
  /** What to say about the goal in "Dziś" today, if anything: about the one followed now, or the last one, already ended. */
  news: { kind: GoalNews; metric: Metric; view: BodyGoalView } | null;
  /** The chosen period; it counts only without a start date. */
  months: BodyMonths;
}

/** Everything about the goal of the body. `undefined` while loading. */
export function useBodyGoal(): BodyGoalData | undefined {
  const data = useLiveQuery(async () => {
    const [goal, last, months] = await Promise.all([store.bodyGoal(db), store.lastBodyGoal(db), store.bodyMonths(db)]);
    const load = async (metricId: string | undefined) => {
      const metric = metricId === undefined ? undefined : await db.metrics.get(metricId);
      return metric && { metric: named(metric), series: await store.seriesOf(db, metric.id) };
    };
    return { goal, last, months, own: await load(goal?.metricId), lastOwn: await load(last?.metricId) };
  });
  if (!data) return undefined;
  const { goal, last, months, own, lastOwn } = data;
  const today = dateKey(new Date());
  const view = goal && own ? goalView(goal, own.series, months, today) : null;
  const lastView = last && lastOwn ? finishedView(last, lastOwn.series, months) : null;
  const newsOf = (of: BodyGoal | FinishedBodyGoal | null, from: typeof own, shown: BodyGoalView | null) => {
    const kind = of && from && shown && goalNews(of, shown, from.series, today);
    return kind ? { kind, metric: from.metric, view: shown } : null;
  };
  return {
    goal: goal && own ? {
      metric: own.metric,
      settings: goal,
      view,
      missing: view ? null : goal.target !== null && goal.start === null && own.series.length === 0 ? 'measurement' : 'target',
      endDatePassed: endDatePassed(goal, today),
    } : null,
    finished: last && lastOwn && lastView ? { metric: lastOwn.metric, goal: last, view: lastView } : null,
    news: view ? newsOf(goal, own, view) : newsOf(last, lastOwn, lastView),
    months,
  };
}

/** One goal of the archive. */
export interface PastGoal {
  id: string;
  metric: Metric;
  goal: PastBodyGoal;
  view: BodyGoalView;
}

/** All ended goals, the latest first. `undefined` while loading. */
export function usePastGoals(): PastGoal[] | undefined {
  return useLiveQuery(async () => {
    const [goals, months] = await Promise.all([store.pastBodyGoals(db), store.bodyMonths(db)]);
    const ids = [...new Set(goals.map((g) => g.metricId))];
    const own = new Map(await Promise.all(ids.map(async (id) => [id, { metric: await db.metrics.get(id), series: await store.seriesOf(db, id) }] as const)));
    return goals.flatMap((goal) => {
      const { metric, series } = own.get(goal.metricId)!;
      const view = metric && finishedView(goal, series, months);
      return metric && view ? [{ id: goal.id, metric: named(metric), goal, view }] : [];
    });
  });
}

const today = () => dateKey(new Date());

function typedValue(typed: string): number {
  const value = parseNumber(typed);
  if (value === null || value <= 0) throw new UserError(T.errors.aboveZero);
  return value;
}

// Every action below throws with a Polish message when something is wrong; then nothing is saved.

/** The start is taken from the last measurement. Another measurement than before begins a new goal. */
export const chooseGoalMetric = (metricId: string) => store.chooseGoalMetric(db, metricId);
/** As typed, e.g. "62,5". */
export const saveGoalStart = async (typed: string) => store.changeGoal(db, { start: typedValue(typed) }, today());
export const saveGoalTarget = async (typed: string) => store.changeGoal(db, { target: typedValue(typed) }, today());
/** 'YYYY-MM-DD'; null = "Bez daty". Gives the measurement from that day when it is another one than the start: to propose it. */
export async function saveGoalStartDate(date: string | null): Promise<Measurement | null> {
  await store.changeGoal(db, { startDate: date }, today());
  return store.goalStartThen(db);
}
export const saveGoalEndDate = (date: string | null) => store.changeGoal(db, { endDate: date }, today());
/** "Zakończ": measurements and the chart stay. */
export const finishGoal = () => store.finishGoal(db, today());
/** From the archive; the measurements stay. */
export const deletePastGoal = (id: string) => store.deletePastGoal(db, id);
/** "Usuń cel": only the measurements stay. */
export const deleteGoal = () => store.deleteGoal(db);
export const saveBodyMonths = (months: BodyMonths) => store.chooseBodyMonths(db, months);

export interface BodyRemindersData {
  measurements: ReminderState;
  photos: ReminderState;
}

/** When to measure and take photos next. `undefined` while loading. */
export function useBodyReminders(): BodyRemindersData | undefined {
  const data = useLiveQuery(async () => ({
    chosen: await store.bodyReminders(db),
    measured: (await db.measurements.toArray()).reduce<string | null>((max, m) => (max === null || m.date > max ? m.date : max), null),
    // Only the date from the index: the pictures are large.
    photographed: ((await db.photos.orderBy('date').reverse().limit(1).keys())[0] as string | undefined) ?? null,
  }));
  if (!data) return undefined;
  const now = today();
  return {
    measurements: reminderState(data.chosen.measurements, data.measured, now),
    photos: reminderState(data.chosen.photos, data.photographed, now),
  };
}

/** One of them or both; what is not given stays. */
export const saveBodyReminders = (change: Partial<BodyReminders>) => store.chooseReminders(db, change);
