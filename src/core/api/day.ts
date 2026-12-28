import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { dayHistory, type DayHistory } from '../domain/dayHistory';

/** Workouts and activities of one day ('YYYY-MM-DD'). `undefined` while loading. */
export function useDayHistory(date: string): DayHistory | undefined {
  return useLiveQuery(
    async () =>
      dayHistory(
        date,
        await db.sessions.toArray(),
        await db.sets.toArray(),
        await db.activities.toArray(),
        await db.activityChecks.toArray(),
      ),
    [date],
  );
}
