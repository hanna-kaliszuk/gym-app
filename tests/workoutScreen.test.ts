import 'fake-indexeddb/auto';
// Before everything from src: it replaces the hooks used there
import { render, reopenApp, textOf } from './activeWorkoutUi';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/core/db/db';
import { startSession } from '../src/core/db/repo';
import {
  chooseLoad,
  endSet,
  endWarmup,
  finishWorkout,
  goToExercise,
  pauseWorkout,
  resumeWorkout,
  saveSet,
  skipExercise,
  startSet,
} from '../src/core/db/workout';
import type { Target } from '../src/core/db/types';
import { applyImport } from '../src/core/import/applyImport';
import { parsePlanMarkdown } from '../src/core/import/planMarkdown';
import { formatTarget } from '../src/ui/format';

/*
 * What the screen of the active workout shows and allows at every moment.
 * Plan "Góra": Lat pulldown 3 sets, rest 90 s · Assisted dip 3 sets, rest 120 s · Push-up 2 sets, rest 60 s
 * Plan "Extra": Farmer walk 2 sets, one-sided, in seconds
 */
const fixture = readFileSync(fileURLToPath(new URL('./fixtures/example-plan.md', import.meta.url)), 'utf8');
const T0 = Date.UTC(2027, 0, 4, 17, 0, 0);
const at = (sec: number) => T0 + sec * 1000;

interface Screen {
  /** The exercise the screen is about; null in the warm-up. */
  name: string | null;
  /** "2/3" or "extra". */
  set: string;
  target: string | null;
  /** The marked row of the table (null = none) and the number of saved sets in it. */
  current: number | null;
  saved: number;
  /** The field with the load of the coming set; null = no field. */
  load: { of: string; kg: string } | null;
  /** The exercise after this one, or 'last'. */
  next: string;
  main: string;
  /** Seconds on the clock; negative = over the planned rest. */
  clock: number;
  /** What "Więcej" offers. */
  more: string[];
  goTo: 'yes' | 'paused' | 'unsavedSet';
}

const MAIN: Record<string, string> = {
  'Wznów trening': 'resume',
  'Koniec rozgrzewki': 'endWarmup',
  'Koniec serii': 'endSet',
  'Zapisz serię': 'saveSet',
  'Start serii': 'startSet',
  'Zakończ trening': 'finish',
};

let id: string;

/** `later`: the window for saving the set was closed with "Później". */
async function screen(sec: number, { later = false } = {}): Promise<Screen> {
  const session = (await db.sessions.get(id))!;
  reopenApp();
  let parts = await render(session, at(sec));
  const press = async (label: string) => {
    parts.find((p) => p.type === 'button' && textOf(p.props.children) === label)!.props.onClick();
    parts = await render(session, at(sec));
  };
  if (later) {
    parts.find((p) => p.type === 'SetEntry')!.props.onCancel();
    parts = await render(session, at(sec));
  }
  await press('Więcej');
  const part = (type: string) => parts.find((p) => p.type === type)?.props;
  const byClass = (name: string) => parts.find((p) => p.props.className === name)?.props;
  const heading = textOf(byClass('ex-name')!.children);
  const more = part('MoreSheet')!;
  const timer = part('Timer')!;
  const load = part('LoadStepper');
  const line = textOf(byClass('next-line small')!.children);
  const table = part('SetTable');
  return {
    name: heading === 'Rozgrzewka' ? null : heading,
    set: timer.set.startsWith('seria dodatkowa') ? 'extra' : /\d+\/\d+/.exec(timer.set)![0],
    target: byClass('set-line') ? textOf(byClass('set-line')!.children).replace(/^Cel: | na stronę$/g, '') : null,
    current: table?.current ?? null,
    saved: table?.done.length ?? 0,
    load: load ? { of: load.exercise.name, kg: load.value } : null,
    next: line === 'To ostatnie ćwiczenie.' ? 'last' : line.replace('Następne ćwiczenie: ', ''),
    main: MAIN[textOf(part('MainButton')!.children)]!,
    clock: timer.v.restLeftSec ?? timer.v.phaseElapsedSec,
    more: [more.onExtraSet && 'extraSet', more.onCorrectLast && 'correctLast', more.onSkip && 'skip'].filter(Boolean),
    goTo: more.goToBlocked === null ? 'yes' : more.goToBlocked === 'Najpierw wznów trening.' ? 'paused' : 'unsavedSet',
  };
}

const target = (type: Parameters<typeof formatTarget>[0], load: Target['load'], value: number) => formatTarget(type, { load, value });

async function start(plan: string) {
  id = (await startSession(db, (await db.plans.toArray()).find((p) => p.name === plan)!, at(0))).id;
}

/** One set of 30 s; the rest counts from `sec` + 30. */
async function doSet(sec: number, load: number, value: number, opts: { extra?: boolean } = {}) {
  await startSet(db, id, at(sec), opts);
  await endSet(db, id, at(sec + 30));
  await saveSet(db, id, { load, value });
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  await applyImport(db, parsePlanMarkdown(fixture));
});

describe('the screen of the active workout', () => {
  it('warm-up: the first exercise is what comes next', async () => {
    await start('Góra');
    expect(await screen(30)).toMatchObject({ name: null, target: null, load: null, next: 'Lat pulldown', main: 'endWarmup', clock: 30, more: [], goTo: 'yes' });
    await goToExercise(db, id, 2);
    expect(await screen(30)).toMatchObject({ name: null, next: 'Push-up', main: 'endWarmup' });
  });

  it('a set and the rest after it', async () => {
    await start('Góra');
    await endWarmup(db, id, at(10));
    expect(await screen(20)).toEqual({
      name: 'Lat pulldown',
      set: '1/3',
      target: target('weight', null, 8),
      current: 1,
      saved: 0,
      load: { of: 'Lat pulldown', kg: '' },
      next: 'Assisted dip',
      main: 'startSet',
      clock: 10,
      more: ['skip'],
      goTo: 'yes',
    });
    await startSet(db, id, at(20));
    expect(await screen(25)).toMatchObject({ set: '1/3', current: 1, load: null, main: 'endSet', clock: 5, more: [], goTo: 'unsavedSet' });
    await endSet(db, id, at(50));
    // Behind the window for saving it everything is already about the second set
    expect(await screen(60)).toMatchObject({ set: '2/3', load: null, main: 'startSet', clock: 80, more: [], goTo: 'unsavedSet' });
    await saveSet(db, id, { load: 42.5, value: 9 });
    expect(await screen(60)).toMatchObject({
      set: '2/3',
      target: target('weight', 42.5, 9),
      current: 2,
      saved: 1,
      load: { of: 'Lat pulldown', kg: '42,5' },
      main: 'startSet',
      clock: 80,
      more: ['skip'],
      goTo: 'yes',
    });
    await chooseLoad(db, id, 45);
    expect(await screen(60)).toMatchObject({ target: target('weight', 45, 8), load: { kg: '45' } });
    await chooseLoad(db, id, null);
    expect(await screen(60)).toMatchObject({ target: target('weight', 42.5, 9), load: { kg: '' } });
    expect((await screen(150)).clock).toBe(-10);
  });

  it('a set put off with "Później": the main button saves it, nothing else is possible before', async () => {
    await start('Góra');
    await startSet(db, id, at(0));
    await endSet(db, id, at(30));
    expect(await screen(40, { later: true })).toMatchObject({
      name: 'Lat pulldown', set: '2/3', current: 2, saved: 0, load: null, main: 'saveSet', more: [], goTo: 'unsavedSet',
    });
  });

  it('the last set of an exercise: while it is saved the screen is already about the next one', async () => {
    await start('Góra');
    await doSet(0, 40, 9);
    await doSet(100, 40, 9);
    await startSet(db, id, at(200));
    expect(await screen(210)).toMatchObject({ name: 'Lat pulldown', set: '3/3', next: 'Assisted dip', main: 'endSet' });
    await endSet(db, id, at(230));
    const next = { name: 'Assisted dip', set: '1/3', target: target('assisted', null, 6), next: 'Push-up', clock: 110 };
    // In the table under the window still the sets of the one being saved
    expect(await screen(240)).toMatchObject({ ...next, current: 3, saved: 2, load: null, main: 'startSet', more: [] });
    expect(await screen(240, { later: true })).toMatchObject({ ...next, current: 1, saved: 0, load: null, main: 'saveSet', more: [] });
    await saveSet(db, id, { load: 40, value: 9 });
    expect(await screen(240)).toMatchObject({
      ...next, current: 1, saved: 0, load: { of: 'Assisted dip', kg: '' }, main: 'startSet', more: ['extraSet', 'correctLast', 'skip'], goTo: 'yes',
    });
    await chooseLoad(db, id, 25);
    expect(await screen(240)).toMatchObject({ target: target('assisted', 25, 6), load: { of: 'Assisted dip', kg: '25' } });
  });

  it('the last exercise: after its last set the workout ends', async () => {
    await start('Góra');
    await skipExercise(db, id); // not offered in the warm-up, but the action works
    await endWarmup(db, id, at(5));
    await skipExercise(db, id);
    expect(await screen(10)).toMatchObject({ name: 'Push-up', set: '1/2', next: 'last', main: 'startSet', more: [] }); // the only one left is not skipped
    await doSet(10, 0, 12);
    expect(await screen(50)).toMatchObject({ name: 'Push-up', set: '2/2', next: 'last', main: 'startSet', more: [] });
    await startSet(db, id, at(100));
    await endSet(db, id, at(130));
    const end = { name: 'Push-up', set: '2/2', next: 'last', load: null, clock: 10 };
    expect(await screen(140)).toMatchObject({ ...end, main: 'finish', current: 2, saved: 1 });
    expect(await screen(140, { later: true })).toMatchObject({ ...end, main: 'saveSet', current: null, saved: 1 });
    await saveSet(db, id, { load: 0, value: 12 });
    // Corrected in the table, so not under "Więcej"
    expect(await screen(140)).toMatchObject({ ...end, main: 'finish', current: null, saved: 2, more: ['extraSet'], goTo: 'yes' });
  });

  it('an extra set, then back to the plan', async () => {
    await start('Góra');
    for (const sec of [0, 100, 200]) await doSet(sec, 40, 9);
    await startSet(db, id, at(300), { extra: true });
    expect(await screen(310)).toMatchObject({ name: 'Lat pulldown', set: 'extra', current: 4, saved: 3, main: 'endSet', more: [] });
    await endSet(db, id, at(330));
    expect(await screen(340)).toMatchObject({ name: 'Assisted dip', set: '1/3', current: 4, saved: 3, main: 'startSet' });
    await saveSet(db, id, { load: 40, value: 9 });
    expect(await screen(340)).toMatchObject({ name: 'Assisted dip', set: '1/3', main: 'startSet', more: ['extraSet', 'correctLast', 'skip'] });

    // Chosen from the list: the coming set is the extra one already
    await goToExercise(db, id, 0);
    expect(await screen(340)).toMatchObject({
      name: 'Lat pulldown', set: 'extra', current: 5, saved: 4, load: { of: 'Lat pulldown', kg: '40' }, next: 'Assisted dip', main: 'startSet', more: [], goTo: 'yes',
    });
  });

  it('an extra set of the last exercise', async () => {
    await start('Extra');
    for (const sec of [0, 100]) await doSet(sec, 20, 30);
    expect(await screen(140)).toMatchObject({ set: '2/2', main: 'finish', more: ['extraSet'] });
    await startSet(db, id, at(200), { extra: true });
    expect(await screen(210)).toMatchObject({ set: 'extra', next: 'last', main: 'endSet', more: [] });
    await endSet(db, id, at(230));
    expect(await screen(240)).toMatchObject({ set: 'extra', main: 'finish', current: 3, saved: 2 });
    await saveSet(db, id, { load: 20, value: 30 });
    expect(await screen(240)).toMatchObject({ set: 'extra', main: 'finish', current: null, saved: 3, more: ['extraSet'] });
  });

  it('an exercise left in the middle comes back where it was', async () => {
    await start('Góra');
    await doSet(0, 40, 10);
    await goToExercise(db, id, 2);
    expect(await screen(40)).toMatchObject({ name: 'Push-up', set: '1/2', saved: 0, next: 'Lat pulldown', main: 'startSet', more: ['skip'] });
    await doSet(100, 0, 12);
    await startSet(db, id, at(200));
    await endSet(db, id, at(230));
    const back = { name: 'Lat pulldown', set: '2/3', target: target('weight', 40, 10), next: 'Assisted dip', clock: 80 };
    expect(await screen(240)).toMatchObject({ ...back, current: 2, saved: 1 }); // the table: Push-up
    expect(await screen(240, { later: true })).toMatchObject({ ...back, current: 2, saved: 1, main: 'saveSet' });
    await saveSet(db, id, { load: 0, value: 12 });
    expect(await screen(240)).toMatchObject({ ...back, current: 2, saved: 1, load: { of: 'Lat pulldown', kg: '40' }, more: ['extraSet', 'correctLast', 'skip'] });
    await startSet(db, id, at(300));
    expect(await screen(310)).toMatchObject({ name: 'Lat pulldown', set: '2/3', next: 'Assisted dip', main: 'endSet' });
  });

  it('skipped exercises: the next one, and nothing left after all of them', async () => {
    await start('Góra');
    for (const sec of [0, 100, 200]) await doSet(sec, 40, 9);
    await skipExercise(db, id);
    expect(await screen(240)).toMatchObject({ name: 'Push-up', set: '1/2', next: 'last', clock: 50, more: ['extraSet', 'correctLast', 'skip'] });
    await skipExercise(db, id);
    expect(await screen(240)).toMatchObject({ name: 'Lat pulldown', set: '3/3', current: null, saved: 3, load: null, next: 'last', main: 'finish', more: ['extraSet'], goTo: 'yes' });
    await goToExercise(db, id, 1);
    expect(await screen(240)).toMatchObject({ name: 'Assisted dip', set: '1/3', next: 'last', main: 'startSet', more: [] });
  });

  it('a pause: only resuming, whatever it interrupted, and the clock stands still', async () => {
    await start('Góra');
    await pauseWorkout(db, id, at(20));
    expect(await screen(500)).toMatchObject({ name: null, main: 'resume', clock: 20, more: [], goTo: 'paused' });
    // The last tick of the clock may be older than the pause
    expect((await screen(19)).clock).toBe(20);
    await resumeWorkout(db, id, at(500));

    await startSet(db, id, at(500));
    await pauseWorkout(db, id, at(510));
    expect(await screen(600)).toMatchObject({ set: '1/3', main: 'resume', clock: 10, more: [], goTo: 'paused' });
    await resumeWorkout(db, id, at(600));
    await endSet(db, id, at(620));
    await pauseWorkout(db, id, at(630));
    expect(await screen(700)).toMatchObject({ set: '2/3', current: 2, saved: 0, main: 'resume', clock: 80, more: [], goTo: 'paused' });
    await resumeWorkout(db, id, at(700));
    expect(await screen(700)).toMatchObject({ main: 'startSet', current: 1, clock: 80, goTo: 'unsavedSet' }); // the window is back
    await saveSet(db, id, { load: 40, value: 9 });
    await pauseWorkout(db, id, at(710));
    expect(await screen(900)).toMatchObject({ set: '2/3', load: null, main: 'resume', clock: 70, more: [], goTo: 'paused' });
    await resumeWorkout(db, id, at(900));

    // Between exercises the last set can still be corrected
    await doSet(900, 40, 9);
    await doSet(1000, 40, 9);
    await pauseWorkout(db, id, at(1040));
    expect(await screen(1100)).toMatchObject({ name: 'Assisted dip', main: 'resume', clock: 110, more: ['correctLast'], goTo: 'paused' });
  });

  it('targets of the last workout: behind the window already that of the next set', async () => {
    await start('Góra');
    for (const [sec, reps] of [[0, 10], [100, 9], [200, 8]] as const) await doSet(sec, 40, reps);
    await finishWorkout(db, id, at(300));
    await start('Góra');
    await endWarmup(db, id, at(1000));
    expect(await screen(1000)).toMatchObject({ target: target('weight', 40, 11), load: { kg: '40' } });
    await startSet(db, id, at(1000));
    await endSet(db, id, at(1030));
    expect((await screen(1030)).target).toBe(target('weight', 40, 10));
    await saveSet(db, id, { load: 40, value: 11 });
    expect((await screen(1030)).target).toBe(target('weight', 40, 10));
  });
});
