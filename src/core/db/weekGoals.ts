import type { GymDB } from './db';
import { activePlans } from './plans';
import { trainingWeekdays } from '../domain/queue';
import { withGoal, type GoalChange } from '../domain/weekGoals';

export const WEEK_GOALS_KEY = 'weekGoals';

export async function savedGoals(db: GymDB): Promise<GoalChange[]> {
  return ((await db.settings.get(WEEK_GOALS_KEY))?.value as GoalChange[] | undefined) ?? [];
}

/** Saves the goal of the present week, as the plans are now; nothing is written if it is saved already. */
export async function rememberGoal(db: GymDB, now: Date): Promise<void> {
  await db.transaction('rw', [db.plans, db.settings], async () => {
    const saved = await savedGoals(db);
    const changes = withGoal(saved, trainingWeekdays(await activePlans(db)).size, now);
    if (changes !== saved) await db.settings.put({ key: WEEK_GOALS_KEY, value: changes });
  });
}
