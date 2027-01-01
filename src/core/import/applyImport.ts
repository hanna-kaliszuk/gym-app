import type { GymDB } from '../db/db';
import { newId } from '../db/db';
import type { Activity, Exercise, Plan, PlanItem } from '../db/types';
import { UserError } from '../domain/errors';
import { nameKey, type ParsedExercise, type ParsedPlanFile } from './planMarkdown';

export interface ExerciseChange {
  existing: Exercise;
  incoming: ParsedExercise;
  /** Human-readable field changes, e.g. "limit 8–12 → 8–10". Empty = unchanged. */
  changes: string[];
}

export interface ImportPreview {
  exercisesToAdd: ParsedExercise[];
  exercisesToUpdate: ExerciseChange[];
  exercisesUnchanged: number;
  plansToAdd: string[];
  plansToReplace: string[];
  activitiesToAdd: string[];
  activitiesToUpdate: string[];
}

interface Existing {
  exercises: Exercise[];
  plans: Plan[];
  activities: Activity[];
}

const TYPE_LABEL: Record<Exercise['type'], string> = {
  weight: 'ciężar',
  assisted: 'wspomaganie',
  bodyweight: 'powtórzenia',
  time: 'czas',
};

function diffExercise(e: Exercise, p: ParsedExercise): string[] {
  const c: string[] = [];
  if (e.type !== p.type) c.push(`typ ${TYPE_LABEL[e.type]} → ${TYPE_LABEL[p.type]}`);
  if (e.lower !== p.lower || e.upper !== p.upper) c.push(`limit ${e.lower}–${e.upper} → ${p.lower}–${p.upper}`);
  if (e.increment !== p.increment) c.push(`skok ${e.increment} → ${p.increment} kg`);
  if (e.unilateral !== p.unilateral) c.push(p.unilateral ? 'teraz jednostronne' : 'teraz obustronne');
  if (p.startLoad !== undefined && e.startLoad !== p.startLoad) c.push(`ciężar startowy → ${p.startLoad} kg`);
  if (e.archived) c.push('przywrócone z archiwum');
  return c;
}

/** What an import would change (spec §10): match by name, add or update, never delete. */
export function buildImportPreview(parsed: ParsedPlanFile, existing: Existing): ImportPreview {
  const exByKey = new Map(existing.exercises.map((e) => [nameKey(e.name), e]));
  const planKeys = new Set(existing.plans.map((p) => nameKey(p.name)));
  const actByKey = new Map(existing.activities.filter((a) => !a.onceOn).map((a) => [nameKey(a.name), a]));

  const preview: ImportPreview = {
    exercisesToAdd: [],
    exercisesToUpdate: [],
    exercisesUnchanged: 0,
    plansToAdd: [],
    plansToReplace: [],
    activitiesToAdd: [],
    activitiesToUpdate: [],
  };
  for (const p of parsed.exercises) {
    const e = exByKey.get(nameKey(p.name));
    if (!e) preview.exercisesToAdd.push(p);
    else {
      const changes = diffExercise(e, p);
      if (changes.length) preview.exercisesToUpdate.push({ existing: e, incoming: p, changes });
      else preview.exercisesUnchanged++;
    }
  }
  for (const p of parsed.plans) {
    (planKeys.has(nameKey(p.name)) ? preview.plansToReplace : preview.plansToAdd).push(p.name);
  }
  for (const a of parsed.activities) {
    const e = actByKey.get(nameKey(a.name));
    if (!e) preview.activitiesToAdd.push(a.name);
    else if (
      e.archived ||
      e.durationMin !== a.durationMin ||
      e.weekdays.length !== a.weekdays.length ||
      e.weekdays.some((d, i) => d !== a.weekdays[i])
    ) {
      preview.activitiesToUpdate.push(a.name);
    }
  }
  // Same activity name with different durations appears as several parsed entries: list once.
  preview.activitiesToAdd = [...new Set(preview.activitiesToAdd)];
  preview.activitiesToUpdate = [...new Set(preview.activitiesToUpdate)];
  return preview;
}

/** Applies a parsed plan file in one transaction. History is never touched. What is in the archive comes back. */
export async function applyImport(db: GymDB, parsed: ParsedPlanFile, now = Date.now()): Promise<void> {
  if (parsed.errors.length) throw new UserError('Plik zawiera błędy — popraw je przed importem');

  await db.transaction('rw', [db.exercises, db.plans, db.activities], async () => {
    const exercises = await db.exercises.toArray();
    const exByKey = new Map(exercises.map((e) => [nameKey(e.name), e]));
    const idByKey = new Map<string, string>();

    for (const p of parsed.exercises) {
      const key = nameKey(p.name);
      const e = exByKey.get(key);
      if (e) {
        await db.exercises.update(e.id, {
          type: p.type,
          unilateral: p.unilateral,
          lower: p.lower,
          upper: p.upper,
          increment: p.increment,
          ...(p.startLoad !== undefined ? { startLoad: p.startLoad } : {}),
          archived: false,
          archivedAt: undefined,
        });
        idByKey.set(key, e.id);
      } else {
        const id = newId();
        await db.exercises.add({ id, ...p, archived: false, createdAt: now });
        idByKey.set(key, id);
      }
    }

    const plans = await db.plans.toArray();
    const planByKey = new Map(plans.map((p) => [nameKey(p.name), p]));
    for (const p of parsed.plans) {
      const items: PlanItem[] = p.items.map((i) => ({
        exerciseId: idByKey.get(nameKey(i.exercise.name))!,
        sets: i.sets,
        restSec: i.restSec,
      }));
      const e = planByKey.get(nameKey(p.name));
      if (e) {
        await db.plans.update(e.id, { items, archived: undefined, archivedAt: undefined, ...(p.weekdays ? { weekdays: p.weekdays } : {}) });
      } else {
        await db.plans.add({ id: newId(), name: p.name, weekdays: p.weekdays ?? [], items, createdAt: now });
      }
    }

    const activities = await db.activities.toArray();
    const actByKey = new Map(activities.filter((a) => !a.onceOn).map((a) => [nameKey(a.name), a]));
    // Merge parsed entries with the same name (e.g. different durations) into one activity.
    const merged = new Map<string, { name: string; weekdays: Set<number>; durationMin?: number }>();
    for (const a of parsed.activities) {
      const key = nameKey(a.name);
      const m = merged.get(key) ?? { name: a.name, weekdays: new Set<number>(), durationMin: a.durationMin };
      a.weekdays.forEach((d) => m.weekdays.add(d));
      merged.set(key, m);
    }
    for (const [key, a] of merged) {
      const weekdays = [...a.weekdays].sort((x, y) => x - y) as Activity['weekdays'];
      const e = actByKey.get(key);
      if (e) await db.activities.update(e.id, { weekdays, durationMin: a.durationMin, archived: false, inArchive: undefined, archivedAt: undefined });
      else
        await db.activities.add({
          id: newId(),
          name: a.name,
          weekdays,
          archived: false,
          ...(a.durationMin !== undefined ? { durationMin: a.durationMin } : {}),
        });
    }
  });
}
