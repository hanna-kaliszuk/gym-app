import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import * as p from '../db/plans';
import { savedQueueReset } from '../db/queueReset';
import { dateOfKey } from '../domain/dates';
import { dayAhead, type DayAhead } from '../domain/dayAhead';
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

/** What is planned for a day after today ('YYYY-MM-DD'). `undefined` while loading. */
export function useDayAhead(date: string): DayAhead | undefined {
  return useLiveQuery(
    async () =>
      dayAhead(
        dateOfKey(date),
        await p.activePlans(db),
        await db.sessions.toArray(),
        await db.activities.toArray(),
        new Date(),
        await savedQueueReset(db),
      ),
    [date],
  );
}

/** An activity in use was done on `date`, today or earlier. Throws with a Polish message. */
export const addDoneActivity = (id: string, date: string) => p.addDoneActivity(db, id, date, Date.now());
/** Only from this day; the activity itself and its other days stay. */
export const removeDoneActivity = (id: string, date: string) => p.removeDoneActivity(db, id, date);
