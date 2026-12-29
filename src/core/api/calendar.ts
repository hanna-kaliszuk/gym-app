import { useLiveQuery } from 'dexie-react-hooks';
import { calendarMonths, chooseCalendarMonths } from '../db/chartChoice';
import { db } from '../db/db';
import { daysDone, type CalendarMonths, type DaysDone } from '../domain/calendar';

/** Every day with a workout or an activity; `recentWeeks` and `calendarMonth` lay them out. */
export function useDaysDone(): DaysDone | undefined {
  return useLiveQuery(async () =>
    daysDone(await db.sessions.toArray(), await db.sets.toArray(), await db.activityChecks.toArray()),
  );
}

/** How many months the calendar in Postępy shows at a glance. `undefined` while loading. */
export function useCalendarMonths(): CalendarMonths | undefined {
  return useLiveQuery(() => calendarMonths(db));
}

export const saveCalendarMonths = (months: CalendarMonths): Promise<void> => chooseCalendarMonths(db, months);
