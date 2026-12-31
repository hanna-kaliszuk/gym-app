import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '../src/core/db/db';
import {
  deletePhoto,
  addPhotos,
  saveDay,
  updatePhoto,
} from '../src/core/db/body';
import type { Exercise, Photo, Session, SetLog } from '../src/core/db/types';
import {
  exerciseHistory,
  metricSeries,
  nearestPhoto,
  nowVsThreeMonths,
  recentRecords,
} from '../src/core/domain/progress';
import { monthsBefore } from '../src/core/domain/dates';
import { fitWithin } from '../src/core/photos/processImage';

const ex = (id: string, type: Exercise['type'] = 'weight'): Exercise => ({
  id, name: id, type, unilateral: false, lower: 8, upper: 12, increment: 2.5, archived: false, createdAt: 0,
});
const session = (id: string, startedAt: number, status: Session['status'] = 'done'): Session => ({
  id, planId: 'p', planName: 'Plan', inQueue: false, queueWeekday: null, status, startedAt, exercises: [],
});
const set = (id: string, sessionId: string, exerciseId: string, idx: number, endedAt: number, load: number, value: number): SetLog => ({
  id, sessionId, exerciseId, idx, startedAt: endedAt - 30, endedAt, load, value, restBeforeSec: null,
});

describe('exercise history', () => {
  const sessions = [session('s1', 100), session('s2', 200), session('s3', 300, 'active')];
  const sets = [
    set('a', 's1', 'x', 1, 110, 40, 9),
    set('b', 's1', 'x', 0, 105, 40, 10),
    set('c', 's2', 'x', 0, 205, 42.5, 8),
    set('d', 's2', 'y', 0, 206, 10, 10),
    set('e', 's3', 'x', 0, 305, 45, 8), // active workout → not history yet
  ];

  it('groups by finished workout, newest first, sets in order', () => {
    const h = exerciseHistory('x', sets, sessions);
    expect(h.map((e) => [e.sessionId, e.sets.map((s) => s.id)])).toEqual([
      ['s2', ['c']],
      ['s1', ['b', 'a']],
    ]);
  });

  it('latest record per exercise only', async () => {
    const { latestPerExercise } = await import('../src/core/domain/progress');
    const more = [...sets, set('f', 's2', 'x', 1, 207, 45, 8), set('g', 's2', 'y', 1, 208, 12, 10)];
    const recs = latestPerExercise(recentRecords([ex('x'), ex('y')], more, sessions, 0));
    expect(recs.map((r) => r.set.id)).toEqual(['g', 'f']);
  });

  it('recent records across exercises, since a date, only finished workouts', () => {
    const recs = recentRecords([ex('x'), ex('y')], sets, sessions, 0);
    expect(recs.map((r) => r.set.id)).toEqual(['c']); // 'b' is the baseline, 'e' not finished, 'd' baseline
    expect(recentRecords([ex('x')], sets, sessions, 206)).toEqual([]);
  });

  it('a record knows the best result of earlier workouts, not of its own', () => {
    const more = [...sets, set('f', 's2', 'x', 1, 207, 45, 8), set('g', 's2', 'y', 1, 208, 12, 10)];
    const previous = Object.fromEntries(recentRecords([ex('x'), ex('y')], more, sessions, 0).map((r) => [r.set.id, r.previous?.id ?? null]));
    expect(previous).toEqual({ c: 'b', f: 'b', g: null }); // 40 × 10 beats 40 × 9; 'y' was first done in s2
    // Assisted: less help is better
    const dips = [set('h', 's1', 'z', 0, 110, 25, 6), set('i', 's1', 'z', 1, 111, 30, 6), set('j', 's2', 'z', 0, 205, 20, 6)];
    expect(recentRecords([ex('z', 'assisted')], dips, sessions, 200)[0]!.previous!.id).toBe('h');
  });
});

describe('measurements', () => {
  it('series sorted by date; summary of changes', () => {
    const all = [
      { id: '1', metricId: 'weight', date: '2027-02-01', value: 61.2 },
      { id: '2', metricId: 'weight', date: '2027-01-01', value: 62 },
      { id: '3', metricId: 'waist', date: '2027-01-01', value: 70 },
      { id: '4', metricId: 'weight', date: '2027-03-01', value: 60.9 },
    ];
    const s = metricSeries('weight', all);
    expect(s.map((m) => m.value)).toEqual([62, 61.2, 60.9]);
  });
});

describe('photos: dates and matching', () => {
  it.each([
    ['2027-05-31', '2027-02-28'],
    ['2028-05-31', '2028-02-29'], // leap year
    ['2027-03-15', '2026-12-15'],
    ['2027-01-01', '2026-10-01'],
  ])('monthsBefore(%s, 3) = %s', (d, expected) => {
    expect(monthsBefore(d, 3)).toBe(expected);
  });

  const photos = [
    { id: 'f1', pose: 'front' as const, date: '2027-01-10' },
    { id: 'f2', pose: 'front' as const, date: '2027-02-20' },
    { id: 'f3', pose: 'front' as const, date: '2027-05-01' },
    { id: 's1', pose: 'side' as const, date: '2027-02-01' },
  ];

  it('nearest photo of a pose; ties go to the earlier one', () => {
    expect(nearestPhoto(photos, 'front', '2027-02-01')?.id).toBe('f2'); // 19 days vs 22
    expect(nearestPhoto(photos, 'front', '2027-01-30')?.id).toBe('f1'); // 20 vs 21
    expect(nearestPhoto(photos, 'back', '2027-02-01')).toBeNull();
  });

  it('"now vs 3 months ago": latest vs the photo nearest to 3 months earlier', () => {
    const r = nowVsThreeMonths(photos, 'front');
    expect([r?.before.id, r?.after.id]).toEqual(['f2', 'f3']); // target 2027-02-01
    expect(nowVsThreeMonths(photos, 'side')).toBeNull(); // only one side photo
  });

  it('fitWithin keeps the aspect ratio and never upscales', () => {
    expect(fitWithin(4032, 3024, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(3024, 4032, 2000)).toEqual({ width: 1500, height: 2000 });
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(4032, 3024, 400)).toEqual({ width: 400, height: 300 });
  });
});

describe('body data in the database', () => {
  let db: GymDB;
  let n = 0;
  beforeEach(async () => {
    db = new GymDB(`body-${n++}`);
    await db.open();
  });
  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('one value per metric per day; validation; delete', async () => {
    await saveDay(db, '2027-01-04', { weight: 62.4 });
    await saveDay(db, '2027-01-04', { weight: 62.1 }); // replaces
    await saveDay(db, '2027-01-04', { waist: 70 });
    expect((await db.measurements.toArray()).map((m) => [m.metricId, m.value]).sort()).toEqual([
      ['waist', 70],
      ['weight', 62.1],
    ]);
    await expect(saveDay(db, '2027-1-4', { weight: 60 })).rejects.toThrow();
    await expect(saveDay(db, '2027-01-05', { weight: 0 })).rejects.toThrow();
    await expect(saveDay(db, '2027-01-05', { nope: 10 })).rejects.toThrow();
    await saveDay(db, '2027-01-04', { weight: null });
    expect(await db.measurements.count()).toBe(1);
  });

  it('photo bytes are stored as ArrayBuffers and can be deleted', async () => {
    const image = new Uint8Array([1, 2, 3]).buffer;
    const thumb = new Uint8Array([4]).buffer;
    const input = { pose: 'front' as const, mime: 'image/jpeg', image, thumb, width: 3, height: 1 };
    const [p] = (await addPhotos(db, [{ date: '2027-01-04', ...input }])) as [Photo];
    const stored = await db.photos.get(p.id);
    expect(new Uint8Array(stored!.image)).toEqual(new Uint8Array([1, 2, 3]));
    expect(new Uint8Array(stored!.thumb)).toEqual(new Uint8Array([4]));
    await expect(addPhotos(db, [{ date: 'x', ...input }])).rejects.toThrow();
    await deletePhoto(db, p.id);
    expect(await db.photos.count()).toBe(0);
  });

  it('a photo can be edited: pose, date, picture (date and pose kept); bad input refused', async () => {
    const buf = (...b: number[]) => new Uint8Array(b).buffer;
    const [p] = (await addPhotos(db, [{ date: '2027-01-04', pose: 'front', mime: 'image/jpeg', image: buf(1), thumb: buf(2), width: 1, height: 1 }])) as [Photo];
    await updatePhoto(db, p.id, { pose: 'side' });
    await updatePhoto(db, p.id, { date: '2027-01-10' });
    await updatePhoto(db, p.id, { picture: { mime: 'image/jpeg', image: buf(7, 7), thumb: buf(8), width: 2, height: 1 } });
    const stored = (await db.photos.get(p.id))!;
    expect(stored).toMatchObject({ pose: 'side', date: '2027-01-10', width: 2, height: 1, rev: 1 });
    expect(new Uint8Array(stored.image)).toEqual(new Uint8Array([7, 7]));
    expect(new Uint8Array(stored.thumb)).toEqual(new Uint8Array([8]));
    await expect(updatePhoto(db, p.id, { date: '10.01.2027' })).rejects.toThrow(/Zła data/);
    await expect(updatePhoto(db, p.id, { pose: 'top' as never })).rejects.toThrow(/Złe ujęcie/);
    await expect(updatePhoto(db, 'nope', { pose: 'back' })).rejects.toThrow(/Nie ma takiego/);
    expect(await db.photos.count()).toBe(1);
  });

  it('the crop is saved next to the whole picture, kept with a new date, gone with a new picture', async () => {
    const buf = (...b: number[]) => new Uint8Array(b).buffer;
    const picture = { mime: 'image/jpeg', image: buf(1, 2, 3), thumb: buf(2), width: 1500, height: 2000 };
    const [p] = (await addPhotos(db, [{ date: '2027-01-04', pose: 'front', ...picture }])) as [Photo];
    const stored = async () => (await db.photos.get(p.id))!;
    expect(await stored()).not.toHaveProperty('crop');

    await updatePhoto(db, p.id, { crop: { x: 0.4, y: 0.5, zoom: 2 } });
    await updatePhoto(db, p.id, { date: '2027-01-05' });
    expect((await stored()).crop).toEqual({ x: 0.4, y: 0.5, zoom: 2 });
    expect(new Uint8Array((await stored()).image)).toEqual(new Uint8Array([1, 2, 3]));
    await updatePhoto(db, p.id, { crop: { x: 0, y: 0, zoom: 1 } }); // past the edge
    expect((await stored()).crop!.x).toBeCloseTo(1 / 3);

    await updatePhoto(db, p.id, { picture });
    expect(await stored()).not.toHaveProperty('crop');
    await updatePhoto(db, p.id, { picture, crop: { x: 0.5, y: 0.5, zoom: 3 } });
    expect(await stored()).toMatchObject({ rev: 2, crop: { zoom: 3 } });
  });

  it('several photos at once: all or none', async () => {
    const picture = { mime: 'image/jpeg', image: new ArrayBuffer(1), thumb: new ArrayBuffer(1), width: 3, height: 4 };
    await expect(addPhotos(db, [{ date: '2027-01-04', pose: 'front', ...picture }, { date: 'x', pose: 'side', ...picture }])).rejects.toThrow(/Zła data/);
    expect(await db.photos.count()).toBe(0);
    await addPhotos(db, [{ date: '2027-01-04', pose: 'front', ...picture, crop: { x: 0.5, y: 0.5, zoom: 2 } }, { date: '2027-01-04', pose: 'side', ...picture }]);
    expect((await db.photos.toArray()).map((p) => [p.pose, p.crop?.zoom]).sort()).toEqual([['front', 2], ['side', undefined]]);
  });
});

describe('chart scale', async () => {
  const { nearestIndex, linear } = await import('../src/ui/charts/scale');
  it('nearestIndex / linear', () => {
    expect(nearestIndex([0, 10, 20], 14)).toBe(1);
    expect(nearestIndex([0, 10, 20], 16)).toBe(2);
    expect(linear(0, 10, 100, 0)(5)).toBe(50);
    expect(linear(3, 3, 0, 10)(3)).toBe(5);
  });
});
