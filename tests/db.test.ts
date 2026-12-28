import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '../src/core/db/db';
import { getActiveSession, logSet, proposeTarget, startSession } from '../src/core/db/repo';
import { finishWorkout as finishSession } from '../src/core/db/workout';
import { applyImport, buildImportPreview } from '../src/core/import/applyImport';
import { parsePlanMarkdown } from '../src/core/import/planMarkdown';

const fixture = readFileSync(fileURLToPath(new URL('./fixtures/example-plan.md', import.meta.url)), 'utf8');

let db: GymDB;
let n = 0;
beforeEach(async () => {
  db = new GymDB(`test-${n++}`);
  await db.open();
});
afterEach(async () => {
  db.close();
  await db.delete();
});

const byName = async (name: string) => (await db.exercises.toArray()).find((e) => e.name === name)!;
const planByName = async (name: string) => (await db.plans.toArray()).find((p) => p.name === name)!;

/** Logs sets [load, value] for one exercise, 2 min apart. */
async function doSets(sessionId: string, exerciseId: string, start: number, results: [number, number][]) {
  let t = start;
  for (const [load, value] of results) {
    await logSet(db, { sessionId, exerciseId, startedAt: t, endedAt: t + 40_000, load, value });
    t += 120_000;
  }
}

describe('database', () => {
  it('starts empty, with only the built-in body metrics', async () => {
    expect(await db.plans.count()).toBe(0);
    expect(await db.exercises.count()).toBe(0);
    expect((await db.metrics.orderBy('id').toArray()).sort((a, b) => a.order - b.order).map((m) => m.name)).toEqual([
      'Waga ciała', 'Talia', 'Biodra', 'Udo', 'Ramię', 'Klatka',
    ]);
  });

  it('imports the example plan file', async () => {
    await applyImport(db, parsePlanMarkdown(fixture));
    expect(await db.plans.count()).toBe(3);
    expect(await db.exercises.count()).toBe(7);
    expect(await db.activities.count()).toBe(2);
    const dol = await planByName('Dół');
    expect(dol.weekdays).toEqual([4]);
    expect(dol.items).toHaveLength(4);
  });

  it('a result from plan X is the base in plan Y (shared history, §5 / §13)', async () => {
    await applyImport(db, parsePlanMarkdown(fixture));
    const pulldown = await byName('Lat pulldown');
    expect(await proposeTarget(db, pulldown)).toMatchObject({ load: null, value: 8, firstTime: true });

    const s1 = await startSession(db, await planByName('Góra'), 1_000);
    // Each set: its last result + 1.
    await doSets(s1.id, pulldown.id, 2_000, [[40, 9], [40, 9], [40, 8]]);
    await finishSession(db, s1.id, 900_000);
    expect(await proposeTarget(db, pulldown)).toMatchObject({ load: 40, setValues: [10, 10, 9], firstTime: false });

    const s2 = await startSession(db, await planByName('Dół'), 2_000_000);
    const target = s2.exercises.find((e) => e.exerciseId === pulldown.id)!.target;
    expect(target).toEqual({ load: 40, value: 10 });
  });

  it('importing a plan that is in the archive brings it back', async () => {
    await applyImport(db, parsePlanMarkdown(fixture));
    const plan = (await db.plans.toArray())[0]!;
    await db.plans.update(plan.id, { archived: true });
    await applyImport(db, parsePlanMarkdown(fixture));
    expect((await db.plans.get(plan.id))!.archived).toBeUndefined();
  });

  it('the active workout does not count as history; only one can be active', async () => {
    await applyImport(db, parsePlanMarkdown(fixture));
    const pulldown = await byName('Lat pulldown');
    const s1 = await startSession(db, await planByName('Góra'), 1_000);
    await doSets(s1.id, pulldown.id, 2_000, [[40, 12]]);
    expect((await proposeTarget(db, pulldown)).firstTime).toBe(true);
    expect((await getActiveSession(db))?.id).toBe(s1.id);
    await expect(startSession(db, await planByName('Dół'))).rejects.toThrow();
  });

  it('records rest between sets and set order', async () => {
    await applyImport(db, parsePlanMarkdown(fixture));
    const pulldown = await byName('Lat pulldown');
    const s = await startSession(db, await planByName('Góra'), 0);
    await doSets(s.id, pulldown.id, 10_000, [[40, 9], [40, 9]]);
    const sets = await db.sets.where('sessionId').equals(s.id).sortBy('idx');
    expect(sets.map((x) => [x.idx, x.restBeforeSec])).toEqual([[0, null], [1, 80]]);
  });

  it('startSession marks queue status (cases 1 and 2)', async () => {
    await applyImport(db, parsePlanMarkdown(fixture));
    // Queue: Góra (Mon) → Dół (Fri). Extra has no day.
    const out = await startSession(db, await planByName('Dół'), 1_000); // out of order
    expect(out.inQueue).toBe(false);
    await finishSession(db, out.id, 2_000);
    const extra = await startSession(db, await planByName('Extra'), 3_000);
    expect(extra.inQueue).toBe(false);
    await finishSession(db, extra.id, 4_000);
    const queued = await startSession(db, await planByName('Góra'), 5_000);
    expect(queued.inQueue).toBe(true);
  });

  it('re-import: no duplicates, history kept, limits updated, nothing deleted (decision B)', async () => {
    await applyImport(db, parsePlanMarkdown(fixture));
    const pulldown = await byName('Lat pulldown');
    const s = await startSession(db, await planByName('Góra'), 1_000);
    await doSets(s.id, pulldown.id, 2_000, [[40, 9], [40, 9], [40, 9]]);
    await finishSession(db, s.id, 900_000);

    // Manually added data must survive the re-import.
    await db.plans.add({ id: 'mine', name: 'Mój', weekdays: [], items: [], createdAt: 0 });
    await db.exercises.update(pulldown.id, { archived: true });

    const changed = fixture
      .replace('| Góra | Lat pulldown | 3 | 8-12 |', '| Góra | Lat pulldown | 3 | 6-10 |')
      .replace('| Góra | Push-up | 2 | 10-20 | 2,5 kg | powtórzenia | 60 s |\n', '')
      .replace('| Extra | Farmer walk', '| Nowy | Farmer walk');
    const parsed = parsePlanMarkdown(changed);
    expect(parsed.warnings.map((w) => w.message).join()).toMatch(/Lat pulldown/); // 6-10 vs 8-12 in Dół

    const preview = buildImportPreview(parsed, {
      exercises: await db.exercises.toArray(),
      plans: await db.plans.toArray(),
      activities: await db.activities.toArray(),
    });
    expect(preview.exercisesToAdd).toEqual([]);
    expect(preview.exercisesToUpdate.map((c) => [c.existing.name, c.changes])).toEqual([
      ['Lat pulldown', ['limit 8–12 → 6–10', 'przywrócone z archiwum']],
    ]);
    expect(preview.plansToAdd).toEqual(['Nowy']);
    expect(preview.plansToReplace).toEqual(['Góra', 'Dół']);
    expect(preview.activitiesToAdd).toEqual([]);

    await applyImport(db, parsed);
    expect(await db.exercises.count()).toBe(7); // Push-up removed from file, but not deleted
    expect(await db.plans.count()).toBe(5); // Góra, Dół, Extra, Mój, Nowy
    const updated = await db.exercises.get(pulldown.id);
    expect(updated).toMatchObject({ lower: 6, upper: 10, archived: false });
    expect((await planByName('Góra')).items).toHaveLength(2);
    expect(await db.sets.where('[exerciseId+endedAt]').between([pulldown.id, -Infinity], [pulldown.id, Infinity]).count()).toBe(3);
    expect((await proposeTarget(db, (await db.exercises.get(pulldown.id))!)).load).toBe(40);
  });

  it('refuses to import a file with errors', async () => {
    const bad = parsePlanMarkdown('| Plan | Ćwiczenie | Serie | Limit | Skok | Typ | Przerwa |\n|---|---|---|---|---|---|---|\n| A | X | 3 | 8-12 | 2 kg | ??? | 90 s |');
    await expect(applyImport(db, bad)).rejects.toThrow();
    expect(await db.exercises.count()).toBe(0);
  });
});
