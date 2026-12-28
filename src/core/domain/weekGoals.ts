import type { Session, SetLog } from '../db/types';
import { addDays, dateKey, startOfWeek } from './dates';
import { countedWorkouts } from './weekSummary';

/**
 * The weekly goal (the number of training days) and when it changed, oldest first. A week keeps
 * the goal it had, also after the plans change. `from` = Monday of the first week with this goal;
 * null = from the beginning: what the goal was before it was saved is not known, so earlier weeks
 * get the first one.
 */
export interface GoalChange {
  from: string | null;
  goal: number;
}

/** The goal of the week that starts on `monday`; `present` if none was saved yet. */
export function goalOfWeek(changes: GoalChange[], monday: Date, present: number): number {
  const key = dateKey(monday);
  return changes.filter((c) => c.from === null || c.from <= key).at(-1)?.goal ?? changes[0]?.goal ?? present;
}

/** The changes with the goal of the present week set to `goal`; the same array if it is that already. */
export function withGoal(changes: GoalChange[], goal: number, now: Date): GoalChange[] {
  // Before the first training day there is no goal to save yet, so that it does not count as an earlier one.
  if (changes.length === 0) return goal > 0 ? [{ from: null, goal }] : changes;
  const monday = startOfWeek(now);
  if (goalOfWeek(changes, monday, goal) === goal) return changes;
  const key = dateKey(monday);
  // Changed again in the same week: only the last goal of a week counts.
  const before = changes.filter((c) => c.from === null || c.from < key);
  return before.at(-1)?.goal === goal ? before : [...before, { from: key, goal }];
}

export interface WeekOfYear {
  weekStart: Date;
  /** Its goal was met. */
  met: boolean;
}

export interface GoalProgress {
  /** Workouts that count in the present week, and its goal (0 = no training days). */
  done: number;
  goal: number;
  met: boolean;
  /** Weeks in a row with the goal met. The present week adds to it, but cannot break it. */
  streak: number;
  /** Every week of the present year; one at the turn of the years belongs where most of its days are. */
  year: WeekOfYear[];
}

export function goalProgress(
  sessions: Session[],
  sets: Pick<SetLog, 'sessionId'>[],
  changes: GoalChange[],
  present: number,
  now: Date,
): GoalProgress {
  const done = new Map<string, number>();
  for (const s of countedWorkouts(sessions, sets)) {
    const key = dateKey(startOfWeek(new Date(s.startedAt)));
    done.set(key, (done.get(key) ?? 0) + 1);
  }
  const thisWeek = startOfWeek(now);
  const goalOf = (monday: Date) =>
    monday.getTime() === thisWeek.getTime() ? present : goalOfWeek(changes, monday, present);
  const doneIn = (monday: Date) => done.get(dateKey(monday)) ?? 0;
  const met = (monday: Date) => goalOf(monday) > 0 && doneIn(monday) >= goalOf(monday);

  let streak = met(thisWeek) ? 1 : 0;
  const oldest = [...done.keys()].sort()[0];
  // A week without training days had nothing to meet: it neither adds to the streak nor breaks it.
  for (let w = addDays(thisWeek, -7); oldest !== undefined && dateKey(w) >= oldest; w = addDays(w, -7)) {
    if (met(w)) streak++;
    else if (goalOf(w) > 0) break;
  }

  // The year of a week is the year of its Thursday; 4 January is always in the first one.
  const yearNumber = addDays(thisWeek, 3).getFullYear();
  const year: WeekOfYear[] = [];
  for (let w = startOfWeek(new Date(yearNumber, 0, 4)); addDays(w, 3).getFullYear() === yearNumber; w = addDays(w, 7))
    year.push({ weekStart: w, met: w <= thisWeek && met(w) });

  return { done: doneIn(thisWeek), goal: present, met: met(thisWeek), streak, year };
}
