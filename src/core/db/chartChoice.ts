import type { GymDB } from './db';
import type { ChartMonths } from '../domain/exerciseChart';

export const CHART_KEY = 'exerciseChart';

export interface ChartChoice {
  months: ChartMonths;
  /** Null until one is chosen: then it is the exercise done most often. */
  exerciseId: string | null;
}

export async function chartChoice(db: GymDB): Promise<ChartChoice> {
  return ((await db.settings.get(CHART_KEY))?.value as ChartChoice | undefined) ?? { months: 3, exerciseId: null };
}

/** Saves what was chosen; the other part stays. */
export async function chooseChart(db: GymDB, change: Partial<ChartChoice>): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    await db.settings.put({ key: CHART_KEY, value: { ...(await chartChoice(db)), ...change } });
  });
}
