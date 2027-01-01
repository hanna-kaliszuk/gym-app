import type { ActivityCheck, Session, SetLog } from '../db/types';
import { addDays, dateKey, startOfWeek } from './dates';
import { periodOf, weeksOf } from './periods';
import { countedWorkouts } from './weekSummary';

/** What was done on a day. Days with nothing are not saved anywhere, so they have no kind. */
export type DayKind = 'activity' | 'workout' | 'both';

export interface DayDone {
  kind: DayKind;
  workouts: number;
  activities: number;
}

/** What was done on every day, by 'YYYY-MM-DD'; only days with something. */
export type DaysDone = Map<string, DayDone>;

/** Workouts that count (see countedWorkouts) and every ticked activity, also one deleted since. */
export function daysDone(
  sessions: Session[],
  sets: Pick<SetLog, 'sessionId'>[],
  checks: Pick<ActivityCheck, 'date'>[],
): DaysDone {
  const days: DaysDone = new Map();
  const add = (key: string, workouts: number, activities: number) => {
    const w = (days.get(key)?.workouts ?? 0) + workouts;
    const a = (days.get(key)?.activities ?? 0) + activities;
    days.set(key, { workouts: w, activities: a, kind: w && a ? 'both' : w ? 'workout' : 'activity' });
  };
  for (const s of countedWorkouts(sessions, sets)) add(dateKey(new Date(s.startedAt)), 1, 0);
  for (const c of checks) add(c.date, 0, 1);
  return days;
}

export interface CalendarDay {
  /** 'YYYY-MM-DD' */
  key: string;
  date: Date;
  kind: DayKind | null;
  today: boolean;
  /** After today: nothing can be there yet. */
  ahead: boolean;
}

const calendarDay = (days: DaysDone, date: Date, today: string): CalendarDay => {
  const key = dateKey(date);
  return { key, date, kind: days.get(key)?.kind ?? null, today: key === today, ahead: key > today };
};

/** How much the calendar shows at a glance. */
export type CalendarMonths = 1 | 3 | 6;

/** More than one month is shown as the weeks up to now; one month is the present one: `calendarMonth`. */
type LongPeriod = Exclude<CalendarMonths, 1>;

/** Whole weeks, enough for that many months back from any day. */
const WEEKS: Record<LongPeriod, number> = { 3: 14, 6: 27 };

/** The last weeks, oldest first, each from Monday to Sunday; the last one is the present week. */
export function recentWeeks(days: DaysDone, now: Date, months: LongPeriod): CalendarDay[][] {
  const count = WEEKS[months];
  const first = addDays(startOfWeek(now), -7 * (count - 1));
  const today = dateKey(now);
  return Array.from({ length: count }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => calendarDay(days, addDays(first, 7 * w + d), today)),
  );
}

export interface CalendarMonth {
  /** The first day of the month. */
  start: Date;
  /** Weeks from Monday; null = a day of another month. */
  weeks: (CalendarDay | null)[][];
  workouts: number;
  activities: number;
}

/** The month `back` months before the present one. */
export function calendarMonth(days: DaysDone, back: number, now: Date): CalendarMonth {
  const period = periodOf({ range: 'month', back }, now);
  const today = dateKey(now);
  const weeks = weeksOf(period).map((week) => week.map((date) => date && calendarDay(days, date, today)));
  const done = weeks.flat().flatMap((d) => (d && days.get(d.key)) || []);
  return {
    start: period.start,
    weeks,
    workouts: done.reduce((n, d) => n + d.workouts, 0),
    activities: done.reduce((n, d) => n + d.activities, 0),
  };
}
