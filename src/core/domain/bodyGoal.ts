import type { Measurement } from '../db/types';
import { daysBetween, daysLater, monthsBefore } from './dates';

/* The one goal for a body measurement (up or down): start, target, optional dates. */

/** How far back a chart and a change go when the goal has no start date. */
export type BodyMonths = 1 | 3 | 6 | 12;

export interface BodyGoal {
  metricId: string;
  /** Null when there was no measurement to take it from: then the first one that comes. */
  start: number | null;
  /** Null until typed in: the goal is not set yet. */
  target: number | null;
  /** 'YYYY-MM-DD' */
  startDate: string | null;
  endDate: string | null;
}

/** A goal ended by the user. The chart of the last one stays until the next goal is set; all of them are in the archive. */
export interface FinishedBodyGoal extends BodyGoal {
  finishedOn: string;
  reached: boolean;
  /** Not in goals ended before 2027-01-01.6, like `months`. */
  id?: string;
  /** The period of the chart when it ended: without a start date its chart must not change with that setting. */
  months?: BodyMonths;
}

/** One in the archive: always with an id. */
export type PastBodyGoal = FinishedBodyGoal & { id: string };

/** An older goal had no id; the same goal always gets the same one. */
const withId = (goal: FinishedBodyGoal): PastBodyGoal => ({ ...goal, id: goal.id ?? `${goal.metricId} ${goal.finishedOn}` });

/**
 * All ended goals, the latest first. `last` is added when the list does not have it: a goal ended
 * before there was an archive, or from an old backup.
 */
export function pastGoals(saved: PastBodyGoal[], last: FinishedBodyGoal | null): PastBodyGoal[] {
  const own = last && withId(last);
  const all = own && !saved.some((g) => g.id === own.id) ? [own, ...saved] : saved;
  return [...all].sort((a, b) => b.finishedOn.localeCompare(a.finishedOn));
}

export interface BodyGoalView {
  start: number;
  target: number;
  /** The latest measurement; null without any. */
  now: number | null;
  /** 0–100, whole; 100 only when the target is really reached. */
  percent: number;
  reached: boolean;
  /** The end date has passed and the target is not reached. */
  late: boolean;
  /** Today is the end date and the target is not reached. */
  lastDay: boolean;
  /** The whole way, from the start to the target. */
  way: number;
  startDate: string | null;
  endDate: string | null;
  change: BodyChange | null;
  /** The chart: its first day, and its last one (the end date, if there is one). */
  from: string;
  to: string;
  points: DayValue[];
  level: GoalLevel;
  left: GoalLeft;
  pace: GoalPace;
}

export interface DayValue {
  date: string;
  value: number;
}

/** How well it goes, in four steps from the worst to the best: the colour of the goal and of its pace. */
export type GoalLevel = 1 | 2 | 3 | 4;

export interface GoalLeft {
  /** Until the end date; after it (see `late`) the days since then. Null without a date, or once the goal is reached and the date is over. */
  days: number | null;
  /** From the latest value (without any: from the start) to the target, never below 0. */
  value: number;
}

export interface GoalPace {
  /** Change in a month in the direction of the target; below 0 when moving away. Null: too little to tell. */
  value: number | null;
  /** 0–1: this pace against the one needed to be on time. Null when that cannot be told. */
  part: number | null;
  level: GoalLevel | null;
  /** Without a `value`: the first day on which a measurement will give it (today: any new one). Null when there is none to count from yet. */
  from: string | null;
}

export interface BodyChange {
  /** Negative when the value went down. */
  value: number;
  since: string;
}

/** Without errors like 60.1 + 0.2 = 60.300000000000004. */
const round = (n: number) => Math.round(n * 100) / 100;

/** First day that counts: the start date of the goal, or `months` back. */
export const countedFrom = (startDate: string | null | undefined, months: BodyMonths, today: string): string =>
  startDate ?? monthsBefore(today, months);

/** The value a measurement (`series` oldest first) had on a day: the last one until then, or the first one after. */
export const valueOn = <T extends DayValue>(series: T[], date: string): T | null => series.filter((m) => m.date <= date).at(-1) ?? series[0] ?? null;

/**
 * Change of a measurement (`series` oldest first) since `from`: from the value it had then, or
 * from the first one after. Null when there is nothing to compare.
 */
export function changeSince(series: Measurement[], from: string): BodyChange | null {
  const latest = series.at(-1);
  const base = valueOn(series, from);
  if (!latest || !base || base === latest) return null;
  return { value: round(latest.value - base.value), since: base.date > from ? base.date : from };
}

export function isReached(start: number, target: number, now: number): boolean {
  return target > start ? now >= target : now <= target;
}

export function goalPercent(start: number, target: number, now: number): number {
  if (isReached(start, target, now)) return 100;
  const part = (now - start) / (target - start);
  // Moving away from the target is 0, never less. The rounding drops errors like 28.999999999999996.
  return Math.max(0, Math.floor(Math.round(part * 1e8) / 1e6));
}

const levelOf = (value: number, [second, third, fourth]: [number, number, number]): GoalLevel => (value < second ? 1 : value < third ? 2 : value < fourth ? 3 : 4);

export const goalLevel = (percent: number): GoalLevel => levelOf(percent, [25, 50, 75]);
/** `part`: of the pace that is needed. */
export const paceLevel = (part: number): GoalLevel => levelOf(part, [0.5, 0.8, 0.95]);

/** The pace is counted from this many last months. */
const PACE_MONTHS = 3;
/** Two values closer to each other than this say more about the tape measure than about the pace. */
const PACE_LEAST_DAYS = 14;
const MONTH_DAYS = 365.25 / 12;

/** Change in a month over the last three, by the real time between the two values. Null when there is too little. */
function monthlyChange(points: DayValue[], today: string): number | null {
  const since = monthsBefore(today, PACE_MONTHS);
  const latest = points.at(-1);
  const base = valueOn(points, since);
  if (!latest || !base || latest.date <= since) return null;
  const days = daysBetween(base.date, latest.date);
  return days < PACE_LEAST_DAYS ? null : ((latest.value - base.value) / days) * MONTH_DAYS;
}

/** The first day on which one more measurement is enough for a pace. */
function paceFrom(points: DayValue[], today: string): string | null {
  const base = valueOn(points, monthsBefore(today, PACE_MONTHS));
  if (!base) return null;
  const day = daysLater(base.date, PACE_LEAST_DAYS);
  return day > today ? day : today;
}

/** The end date itself still belongs to the goal. */
export const endDatePassed = ({ endDate }: Pick<BodyGoal, 'endDate'>, today: string): boolean => endDate !== null && today > endDate;

/** What the goal looks like on `today`. Null until it has a target and a start. `series`: its measurement, oldest first. */
export function goalView(goal: BodyGoal, series: Measurement[], months: BodyMonths, today: string): BodyGoalView | null {
  const { target, startDate, endDate } = goal;
  const start = goal.start ?? series[0]?.value;
  if (target === null || start === undefined || start === target) return null;
  const latest = series.at(-1) ?? null;
  const now = latest?.value ?? null;
  const reached = now !== null && isReached(start, target, now);
  const from = countedFrom(startDate, months, today);
  const all = series.map(({ date, value }) => ({ date, value }));
  const points = all.filter((m) => m.date >= from);
  if (startDate && points[0]?.date !== startDate) points.unshift({ date: startDate, value: start });
  const late = endDatePassed(goal, today) && !reached;
  const lastDay = endDate === today && !reached;
  const percent = now === null ? 0 : goalPercent(start, target, now);
  const days = endDate === null ? null : daysBetween(today, endDate);
  const left = reached ? 0 : round(Math.abs(target - (now ?? start)));

  // What was measured before the start date does not belong to the goal.
  const counted = startDate ? points : all;
  const change = monthlyChange(counted, today);
  const towards = change === null ? null : target > start ? change : -change;
  // On the last day there is no time left for any pace.
  const needed = days === null || late || lastDay || reached ? null : (left / days) * MONTH_DAYS;
  const part = reached ? 1 : needed === null || towards === null ? null : Math.min(1, Math.max(0, round(towards / needed)));
  return {
    start,
    target,
    now,
    percent,
    reached,
    late,
    lastDay,
    way: round(Math.abs(target - start)),
    startDate,
    endDate,
    change: startDate ? (now === null ? null : { value: round(now - start), since: startDate }) : changeSince(series, from),
    from,
    to: endDate && endDate > today ? endDate : today,
    points,
    level: goalLevel(percent),
    left: { days: days === null || (reached && days < 0) ? null : Math.abs(days), value: left },
    pace: {
      // „|| 0”: no „−0”.
      value: towards === null ? null : Math.round(towards * 10) / 10 || 0,
      part,
      level: part === null ? null : paceLevel(part),
      from: change === null ? paceFrom(counted, today) : null,
    },
  };
}

/** The finished goal as it was on its last day: later measurements do not change it. `months`: for an older goal, without its own. */
export function finishedView(goal: FinishedBodyGoal, series: Measurement[], months: BodyMonths): BodyGoalView | null {
  const then = series.filter((m) => m.date <= goal.finishedOn);
  const view = goalView(goal, then, goal.months ?? months, goal.finishedOn);
  return view && { ...view, reached: goal.reached, late: false, lastDay: false };
}

/** What "Dziś" says about the goal: today is its last day, the end date has passed, or it is reached. */
export type GoalNews = 'lastDay' | 'late' | 'reached';

/** How long "Dziś" says it: the day the goal was reached and the two after, or this many days after the end date. */
export const GOAL_NEWS_DAYS = 3;

/**
 * The day the goal was reached: the first of the latest measurements that are all at the target or past it.
 * Null when the latest one is not. A corrected measurement counts as it is now.
 */
export function reachedOn({ start, target, startDate }: Pick<BodyGoalView, 'start' | 'target' | 'startDate'>, series: DayValue[]): string | null {
  const counted = startDate ? series.filter((m) => m.date >= startDate) : series;
  const before = counted.map((m) => isReached(start, target, m.value)).lastIndexOf(false);
  return counted[before + 1]?.date ?? null;
}

/** `goal`: followed now, or already ended (`finishedOn`). `view` and `series` (oldest first) are of the same goal. */
export function goalNews(goal: BodyGoal | FinishedBodyGoal, view: BodyGoalView, series: DayValue[], today: string): GoalNews | null {
  const finishedOn = 'finishedOn' in goal ? goal.finishedOn : null;
  if (view.reached) {
    // What was measured after the end does not change a finished goal.
    const day = reachedOn(view, finishedOn === null ? series : series.filter((m) => m.date <= finishedOn));
    const days = day === null ? -1 : daysBetween(day, today);
    return days >= 0 && days < GOAL_NEWS_DAYS ? 'reached' : null;
  }
  // Ended without reaching it: that was the decision, nothing more to say.
  if (finishedOn !== null || view.endDate === null) return null;
  const over = daysBetween(view.endDate, today);
  if (over === 0) return 'lastDay';
  return over > 0 && over <= GOAL_NEWS_DAYS ? 'late' : null;
}
