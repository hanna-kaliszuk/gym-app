import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Activity, Exercise } from '../src/core';
import { buildDayPlans } from '../src/core/api/plans';
import { GymDB } from '../src/core/db/db';
import { activeActivities, activeExercises, createActivity, createExercise } from '../src/core/db/plans';
import { dayHistory } from '../src/core/domain/dayHistory';
import { chartExercises } from '../src/core/domain/exerciseChart';
import { byName, compareNames } from '../src/core/domain/names';

describe('the order of names', () => {
  it('Polish letters come right after the ones without a mark, numbers by their value', () => {
    expect(['Żuraw', 'Plan 10', 'Łydki', 'Zebra', 'Plan 2', 'Luz', 'Ściąganie', 'Martwy ciąg', 'Squat'].sort(compareNames)).toEqual([
      'Luz',
      'Łydki',
      'Martwy ciąg',
      'Plan 2',
      'Plan 10',
      'Squat',
      'Ściąganie',
      'Zebra',
      'Żuraw',
    ]);
  });

  it('of things that have a name', () => {
    expect([{ name: 'Łyżwy' }, { name: 'Marsz' }, { name: 'Lekcja' }].sort(byName).map((x) => x.name)).toEqual(['Lekcja', 'Łyżwy', 'Marsz']);
  });
});

describe('every list of names has this order', () => {
  const names = ['Plan 10', 'Łydki', 'Plan 2', 'Luz'];
  const inOrder = ['Luz', 'Łydki', 'Plan 2', 'Plan 10'];
  const activities: Activity[] = names.map((name) => ({ id: name, name, weekdays: [0], archived: false }));

  it('the library of exercises, and activities of the same first day', async () => {
    const db = new GymDB('names');
    for (const name of names) {
      await createExercise(db, { name, type: 'weight', unilateral: false, lower: 8, upper: 12, increment: 2.5 }, []);
      await createActivity(db, { name, weekdays: [2] });
    }
    await createActivity(db, { name: 'Żagle', weekdays: [0] });
    expect((await activeExercises(db)).map((e) => e.name)).toEqual(inOrder);
    expect((await activeActivities(db)).map((a) => a.name)).toEqual(['Żagle', ...inOrder]);
    db.close();
    await db.delete();
  });

  it('activities on a day of the week, and those to add to a past day', () => {
    expect(buildDayPlans(0, [], [], activities).activities.map((a) => a.name)).toEqual(inOrder);
    expect(dayHistory('2026-12-25', [], [], activities, []).otherActivities.map((a) => a.name)).toEqual(inOrder);
  });

  it('exercises for the chart, done equally often', () => {
    const exercises: Pick<Exercise, 'id' | 'name' | 'archived'>[] = names.map((name) => ({ id: name, name, archived: false }));
    expect(chartExercises(exercises, [], []).map((x) => x.exercise.name)).toEqual(inOrder);
  });
});
