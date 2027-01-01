import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { saveMeasurements, WrongValues } from '../src/core';
import type { Measurement } from '../src/core';
import { BUILTIN_METRICS, db } from '../src/core/db/db';
import { dayBefore, measuredDay, measuredDays, nearestDay, openMetric, valuesBefore } from '../src/core/domain/bodyDay';

const METRICS = BUILTIN_METRICS.map((m) => ({ ...m, archived: false }));
const m = (metricId: string, date: string, value: number): Measurement => ({ id: `${metricId}|${date}`, metricId, date, value });
const ALL = [
  m('waist', '2026-07-06', 74),
  m('waist', '2026-12-20', 72),
  m('waist', '2027-02-01', 71.8),
  m('waist', '2027-03-18', 71),
  m('weight', '2027-02-01', 62.9),
  m('weight', '2027-03-18', 62.4),
  m('arm', '2027-03-18', 31),
];
const day = (date: string, startDate: string | null = null, months: 1 | 3 | 6 | 12 = 3) => measuredDay(date, METRICS, ALL, { startDate, months });
const changes = (d: ReturnType<typeof day>) => d.values.map((v) => [v.metric.id, v.value, v.change]);

describe('one day of measurements', () => {
  it('the change counts from the first point of the chart', () => {
    const d = day('2027-03-18');
    expect(changes(d)).toEqual([['weight', 62.4, -0.5], ['waist', 71, -1], ['arm', 31, null]]);
    expect(d.values[1]!.points.map((p) => p.date)).toEqual(['2026-12-20', '2027-02-01', '2027-03-18']);
    expect(d.missing.map((x) => x.id)).toEqual(['hips', 'thigh']);
    expect(d.since).toBe('different');
    expect(day('2027-02-01').since).toBe('2026-12-20');
  });

  it('from the start date of the goal, unless the day is before it', () => {
    expect(day('2027-03-18', '2026-07-06').values[1]).toMatchObject({ change: -3 });
    expect(day('2027-02-01', '2027-03-01').values[1]).toMatchObject({ change: -0.2 });
  });

  it('nothing else in the period: from the last value before it', () => {
    expect(day('2026-12-20', null, 1)).toMatchObject({ since: '2026-07-06', values: [{ change: -2 }] });
  });

  it('a day without anything, and the days with something', () => {
    expect(day('2027-03-11')).toEqual({ date: '2027-03-11', values: [], missing: [], since: null });
    expect(measuredDays(ALL)).toEqual(['2026-07-06', '2026-12-20', '2027-02-01', '2027-03-18']);
    expect(valuesBefore('2027-03-18', METRICS, ALL)).toEqual({ weight: 62.9, waist: 71.8 });
  });

  it('the day before, and the one to go to from a day without measurements', () => {
    const days = measuredDays(ALL);
    expect([dayBefore(days, '2027-02-01'), dayBefore(days, '2026-07-06')]).toEqual(['2026-12-20', undefined]);
    expect([nearestDay(days, '2027-02-10'), nearestDay(days, '2026-01-01'), nearestDay([], '2026-01-01')]).toEqual(['2027-02-01', '2026-07-06', undefined]);
  });

  it('whose chart is open: the waist first, and always one that was measured', () => {
    const d = day('2027-03-18');
    expect([openMetric(d, undefined), openMetric(d, 'arm'), openMetric(d, null)]).toEqual(['waist', 'arm', null]);
    expect(openMetric(d, 'hips')).toBe('weight');
    expect(openMetric({ values: d.values.filter((v) => v.metric.id === 'arm') }, undefined)).toBe('arm');
    expect(openMetric({ values: [] }, undefined)).toBeNull();
  });
});

describe('saving a day as typed', () => {
  it('saves, changes and takes away together; nothing when something is wrong', async () => {
    const saved = async () => Object.fromEntries((await db.measurements.toArray()).map((x) => [x.metricId, x.value]));
    await saveMeasurements('2026-01-04', { weight: '62,4', waist: '70' });
    await saveMeasurements('2026-01-04', { weight: '62', waist: '' });
    expect(await saved()).toEqual({ weight: 62 });
    const wrong = await saveMeasurements('2026-01-04', { weight: '61', waist: 'abc', hips: '0' }).catch((e: unknown) => e);
    expect(wrong).toBeInstanceOf(WrongValues);
    expect((wrong as WrongValues).metricIds).toEqual(['waist', 'hips']);
    expect(await saved()).toEqual({ weight: 62 });
    await expect(saveMeasurements('2999-01-01', { weight: '61' })).rejects.toThrow('jeszcze nie nadszedł');
    await expect(saveMeasurements('', { weight: '61' })).rejects.toThrow('Wybierz datę');
  });
});
