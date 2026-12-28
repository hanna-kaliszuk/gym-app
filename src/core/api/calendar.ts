import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { daysDone, type DaysDone } from '../domain/calendar';

/** Every day with a workout or an activity; `recentWeeks` and `calendarMonth` lay them out. */
export function useDaysDone(): DaysDone | undefined {
  return useLiveQuery(async () =>
    daysDone(await db.sessions.toArray(), await db.sets.toArray(), await db.activityChecks.toArray()),
  );
}
