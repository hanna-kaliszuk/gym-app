import type { GymDB } from './db';
import type { CalendarMonths } from '../domain/calendar';
import type { ChartMonths } from '../domain/exerciseChart';

export const CHART_KEY = 'exerciseChart';
export const CALENDAR_KEY = 'calendarMonths';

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

export async function calendarMonths(db: GymDB): Promise<CalendarMonths> {
  return ((await db.settings.get(CALENDAR_KEY))?.value as CalendarMonths | undefined) ?? 3;
}

export async function chooseCalendarMonths(db: GymDB, months: CalendarMonths): Promise<void> {
  await db.settings.put({ key: CALENDAR_KEY, value: months });
}
