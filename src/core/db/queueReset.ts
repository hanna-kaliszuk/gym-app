import { UserError } from '../domain/errors';
import type { GymDB } from './db';
import { activePlans } from './plans';
import { queueReset, type QueueReset } from '../domain/queue';
import { T } from '../texts';

export const QUEUE_RESET_KEY = 'queueReset';

/** The last reset of the queue, null if there was none: then only the workouts decide. */
export async function savedQueueReset(db: GymDB): Promise<QueueReset | null> {
  return ((await db.settings.get(QUEUE_RESET_KEY))?.value as QueueReset | undefined) ?? null;
}

/**
 * Puts the queue in line with the calendar (see queueReset). Plans and workouts stay as they are.
 * Throws with a Polish message; then nothing is saved.
 */
export async function resetQueue(db: GymDB, now: Date): Promise<void> {
  await db.transaction('rw', [db.plans, db.sessions, db.settings], async () => {
    const sessions = await db.sessions.toArray();
    // Its place in the queue was decided when it was started.
    if (sessions.some((s) => s.status === 'active')) throw new UserError(T.queue.finishWorkoutFirst);
    const value = queueReset(await activePlans(db), sessions, now);
    if (!value) throw new UserError(T.queue.noPlanWithDay);
    await db.settings.put({ key: QUEUE_RESET_KEY, value });
  });
}
