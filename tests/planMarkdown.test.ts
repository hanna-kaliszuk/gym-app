import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseExerciseName, parsePlanMarkdown, parseWeekday } from '../src/core/import/planMarkdown';

const fixture = readFileSync(fileURLToPath(new URL('./fixtures/example-plan.md', import.meta.url)), 'utf8');

describe('parsePlanMarkdown — example file', () => {
  const r = parsePlanMarkdown(fixture);

  it('has no errors or warnings', () => {
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('reads plans in order, with days', () => {
    expect(r.plans.map((p) => [p.name, p.weekdays, p.items.length])).toEqual([
      ['Góra', [0], 3],
      ['Dół', [4], 4],
      ['Extra', undefined, 1],
    ]);
  });

  it('dedupes exercises used in several plans (same object)', () => {
    expect(r.exercises).toHaveLength(7);
    const gora = r.plans[0]!.items[0]!.exercise;
    const dol = r.plans[1]!.items[3]!.exercise;
    expect(dol).toBe(gora);
  });

  it('parses types, limits, increments, rests and annotations', () => {
    const byName = Object.fromEntries(r.exercises.map((e) => [e.name, e]));
    expect(byName['Goblet squat']).toEqual({
      name: 'Goblet squat', type: 'weight', unilateral: false, lower: 8, upper: 12, increment: 2, startLoad: 16,
    });
    expect(byName['Walking lunge']).toMatchObject({ unilateral: true, increment: 2 });
    expect(byName['Assisted dip']).toMatchObject({ type: 'assisted', lower: 6, upper: 10, increment: 5 });
    expect(byName['Push-up']).toMatchObject({ type: 'bodyweight', increment: 2.5 });
    expect(byName['Plank']).toMatchObject({ type: 'time', lower: 40, upper: 60 });
    expect(byName['Farmer walk']).toMatchObject({ type: 'time', unilateral: true, lower: 20, upper: 40 });

    const rests = r.plans.flatMap((p) => p.items.map((i) => i.restSec));
    expect(rests).toEqual([90, 120, 60, 120, 75, 45, 90, 60]);
    expect(r.plans[0]!.items.map((i) => i.sets)).toEqual([3, 3, 2]);
  });

  it('merges activities by name and duration', () => {
    expect(r.activities).toEqual([
      { name: 'Yoga', weekdays: [1, 5], durationMin: 30 },
      { name: 'Bieganie', weekdays: [2] },
    ]);
  });
});

describe('exercise name annotations', () => {
  it.each([
    ['Cable fly (jednostronne)', { name: 'Cable fly', unilateral: true }],
    ['Hip hinge (start ok. 22,5 kg)', { name: 'Hip hinge', unilateral: false, startLoad: 22.5 }],
    ['Row (start 30 kg) (Jednostronne)', { name: 'Row', unilateral: true, startLoad: 30 }],
    ['Deadlift (DL), touch and go', { name: 'Deadlift (DL), touch and go', unilateral: false }],
    ['Curl (jednostronne), ', { name: 'Curl', unilateral: true }],
  ])('%j', (raw, expected) => {
    expect(parseExerciseName(raw)).toEqual(expected);
  });
});

describe('weekdays', () => {
  it.each([
    ['poniedziałek', 0], ['Wtorek', 1], ['sroda', 2], ['ŚRODA', 2], ['czw', 3],
    ['piątek', 4], ['sob.', 5], ['niedziela', 6], ['monday', null],
  ])('%s → %s', (s, d) => expect(parseWeekday(s)).toBe(d));
});

describe('errors', () => {
  const header = '| Plan | Ćwiczenie | Serie | Limit | Skok | Typ | Przerwa |\n|---|---|---|---|---|---|---|\n';

  it('reports bad rows with line numbers and keeps the good ones', () => {
    const r = parsePlanMarkdown(
      header +
        '| P | Good | 3 | 8-12 | 2,5 kg | ciężar | 90 s |\n' +
        '| P | Bad type | 3 | 8-12 | 2,5 kg | cardio | 90 s |\n' +
        '| P | Bad limit | 3 | 12-8 | 2,5 kg | ciężar | 90 s |\n' +
        '| P | Bad sets | 0 | 8-12 | x | ciężar | ? |\n',
    );
    expect(r.plans[0]!.items.map((i) => i.exercise.name)).toEqual(['Good']);
    expect(r.errors.map((e) => e.line)).toEqual([4, 5, 6]);
    expect(r.errors[2]!.message).toContain('liczba serii');
    expect(r.errors[2]!.message).toContain('skok');
    expect(r.errors[2]!.message).toContain('przerwa');
  });

  it('refuses what the app itself does not allow', () => {
    const r = parsePlanMarkdown(
      header +
        '| P | Most allowed | 20 | 1-1 | 0,5 kg | ciężar | 15 min |\n' +
        '| P | Sets | 21 | 8-12 | 2 kg | ciężar | 90 s |\n' +
        '| P | Rest | 3 | 8-12 | 2 kg | ciężar | 901 s |\n' +
        '| P | Limit | 3 | 0-10 | 2 kg | ciężar | 90 s |\n' +
        '| P | Step | 3 | 8-12 | 0 kg | ciężar | 90 s |\n' +
        '| P | (jednostronne) | 3 | 8-12 | 2 kg | ciężar | 90 s |\n\n' +
        '| Dzień | Aktywność | Czas |\n|---|---|---|\n| wtorek | Yoga | 0 min |\n',
    );
    expect(r.plans[0]!.items.map((i) => [i.exercise.name, i.sets, i.restSec])).toEqual([['Most allowed', 20, 900]]);
    expect(r.errors).toEqual([
      { line: 4, message: 'Sets: zła liczba serii „21” (od 1 do 20)' },
      { line: 5, message: 'Rest: za długa przerwa „901 s” (najwyżej 15 min)' },
      { line: 6, message: 'Limit: dolny limit musi być co najmniej 1' },
      { line: 7, message: 'Step: skok musi być większy od 0' },
      { line: 8, message: 'Brak nazwy ćwiczenia: „(jednostronne)” to sam dopisek' },
      { line: 12, message: 'Yoga: zły czas „0 min” (np. 35 min)' },
    ]);
  });

  it('an exercise can be in a plan only once, also written in another way', () => {
    const row = (plan: string, name: string) => `| ${plan} | ${name} | 3 | 8-12 | 2 kg | ciężar | 90 s |\n`;
    const r = parsePlanMarkdown(header + row('Góra', 'Row') + row('Dół', 'Row') + row('gora', 'ROW'));
    expect(r.plans.map((p) => p.items.length)).toEqual([1, 1]);
    expect(r.errors).toEqual([{ line: 5, message: 'ROW: to ćwiczenie jest już w planie „Góra”' }]);
  });

  it('missing columns', () => {
    const r = parsePlanMarkdown('| Plan | Ćwiczenie |\n|---|---|\n| A | X |\n');
    expect(r.errors[0]!.message).toMatch(/Brak kolumn/);
  });

  it('an empty file is an error', () => {
    expect(parsePlanMarkdown('# nic').errors).toHaveLength(1);
  });

  it('unknown day and unknown plan in Dni', () => {
    const r = parsePlanMarkdown(
      header + '| P | X | 3 | 8-12 | 2,5 kg | ciężar | 90 s |\n\n| Plan | Dzień |\n|---|---|\n| P | funday |\n| Q | wtorek |\n',
    );
    expect(r.errors[0]!.message).toMatch(/Nieznany dzień/);
    expect(r.warnings[0]!.message).toMatch(/nie ma planu „Q”/);
  });

  it('several days for a plan: in one cell or in several rows', () => {
    const r = parsePlanMarkdown(
      header +
        '| P | X | 3 | 8-12 | 2,5 kg | ciężar | 90 s |\n| Q | X | 3 | 8-12 | 2,5 kg | ciężar | 90 s |\n\n' +
        '| Plan | Dni |\n|---|---|\n| P | niedziela, czwartek |\n| Q | wtorek |\n| Q | sobota |\n| Q | wtorek |\n',
    );
    expect(r.errors).toEqual([]);
    expect(r.plans.map((p) => p.weekdays)).toEqual([[3, 6], [1, 5]]);
  });

  it('conflicting settings for the same exercise → warning, first wins', () => {
    const r = parsePlanMarkdown(
      header + '| P | X | 3 | 8-12 | 2,5 kg | ciężar | 90 s |\n| Q | x | 3 | 6-8 | 2,5 kg | ciężar | 90 s |\n',
    );
    expect(r.exercises).toHaveLength(1);
    expect(r.exercises[0]!.upper).toBe(12);
    expect(r.warnings).toHaveLength(1);
  });
});

// Your own plan file is not in the repository. When it exists locally, check that it parses
// cleanly. Only generic properties are asserted, so no personal data is written into tests.
const local = fileURLToPath(new URL('../moj-plan.md', import.meta.url));
describe.skipIf(!existsSync(local))('local moj-plan.md (not in git)', () => {
  it('parses without errors or warnings', () => {
    const r = parsePlanMarkdown(readFileSync(local, 'utf8'));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.plans.length).toBeGreaterThan(0);
    expect(r.plans.every((p) => p.weekdays !== undefined)).toBe(true);
    expect(r.exercises.every((e) => !/jednostronne|start/i.test(e.name))).toBe(true);
  });
});

describe('big or odd files', () => {
  const head = '| Plan | Ćwiczenie | Serie | Limit | Skok | Typ | Przerwa |\n|---|---|---|---|---|---|---|\n';
  const row = (name: string, sets = '3') => `| Góra | ${name} | ${sets} | 8-12 | 2,5 kg | ciężar | 150 s |\n`;
  const long = 1_000_000;

  it('reads a plan next to a big picture', () => {
    const r = parsePlanMarkdown(`${head}${row('Bench press')}\n[image1]: <data:image/png;base64,${'QUJD'.repeat(long)}>`);
    expect(r.errors).toEqual([]);
    expect(r.exercises.map((e) => e.name)).toEqual(['Bench press']);
  });

  // Patterns that go back over the same characters would need minutes here, not milliseconds.
  it('is not slowed down by long runs of the same character', () => {
    parsePlanMarkdown(`| a |\n|${' '.repeat(long)}x\n`);
    parseExerciseName(`x (start${' '.repeat(long)}x`);
    parseExerciseName(`${','.repeat(long)}x`);
  }, 2000);

  it('refuses what a backup could not bring back', () => {
    const r = parsePlanMarkdown(head + row('x'.repeat(2001)) + row('Bench press', '1001'));
    expect(r.errors.map((e) => e.message)).toEqual(['Za długa nazwa planu lub ćwiczenia', 'Bench press: zła liczba serii „1001” (od 1 do 20)']);
  });
});
