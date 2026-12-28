import { liveQuery } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { activePlans } from '../db/plans';
import { rememberGoal, savedGoals } from '../db/weekGoals';
import { trainingWeekdays } from '../domain/queue';
import { goalProgress, type GoalProgress } from '../domain/weekGoals';

/** Saves the goal of the week now and after every change of the plans, whoever makes it. */
export function watchWeekGoal(): void {
  liveQuery(() => db.plans.toArray()).subscribe({
    next: () => void rememberGoal(db, new Date()).catch((e: unknown) => console.warn('Week goal not saved', e)),
    error: (e: unknown) => console.warn('Week goal not saved', e),
  });
}

/** The goal of this week, the streak, and the weeks of the year. `undefined` while loading. */
export function useGoalProgress(): GoalProgress | undefined {
  const data = useLiveQuery(async () => ({
    sessions: await db.sessions.toArray(),
    sets: await db.sets.toArray(),
    changes: await savedGoals(db),
    present: trainingWeekdays(await activePlans(db)).size,
  }));
  return data && goalProgress(data.sessions, data.sets, data.changes, data.present, new Date());
}
