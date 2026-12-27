import { BUILTIN_METRICS, type GymDB } from './db';

/** Deletes ALL data, in one transaction: either everything or nothing. Then it is as on the first launch. */
export async function resetAll(db: GymDB): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) await table.clear();
    await db.metrics.bulkAdd(BUILTIN_METRICS.map((m) => ({ ...m, archived: false })));
  });
}
