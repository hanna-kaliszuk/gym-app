import { expect, test, type Locator, type Page } from '@playwright/test';

const SATURDAY = new Date(2027, 2, 6, 12);

type Row = Record<string, unknown>;

/** Puts rows straight into the database, then opens the app again. */
async function seed(page: Page, data: Record<string, Row[]>) {
  await page.locator('.tabbar').waitFor();
  await page.evaluate(async (all) => {
    const open = indexedDB.open('gym-app');
    const db = await new Promise<IDBDatabase>((r) => (open.onsuccess = () => r(open.result)));
    const tx = db.transaction(Object.keys(all), 'readwrite');
    for (const [store, rows] of Object.entries(all)) for (const row of rows) tx.objectStore(store).put(row);
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  }, data);
  await page.reload();
}

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const activity = (id: string, name: string, durationMin?: number, weekdays = EVERY_DAY): Row => ({ id, name, weekdays, durationMin, archived: false });
const PLAN: Record<string, Row[]> = {
  exercises: [{ id: 'e', name: 'Przysiad', type: 'weight', unilateral: false, lower: 8, upper: 12, increment: 2.5, archived: false, createdAt: 1 }],
  plans: [{ id: 'p', name: 'Plan A', weekdays: [1, 3, 5], items: [{ exerciseId: 'e', sets: 3, restSec: 120 }], createdAt: 1 }],
};

const at = new Date(2027, 0, 7, 9).getTime(); // long enough ago for the reminder about the backup
const WORKOUT: Record<string, Row[]> = {
  sessions: [{ id: 's', planId: 'p', planName: 'Plan A', inQueue: true, queueWeekday: 3, status: 'done', startedAt: at, endedAt: at + 3_600_000, exercises: [] }],
};

async function start(page: Page, data: Record<string, Row[]>, day = SATURDAY) {
  await page.clock.install({ time: day });
  await page.goto('/');
  await seed(page, { ...PLAN, settings: [{ key: 'lastExportAt', value: day.getTime() }], ...data });
  await page.locator('.today-list').waitFor();
}

const rows = (page: Page) => page.locator('.today-list > .list > .swipe-row');
const box = async (l: Locator) => (await l.boundingBox())!;

async function swipe(page: Page, row: Locator, by = 140) {
  const { x, y, width, height } = await box(row);
  const [from, middle] = [x + width - 60, y + height / 2];
  await page.mouse.move(from, middle);
  await page.mouse.down();
  await page.mouse.move(from - by / 2, middle);
  await page.mouse.move(from - by, middle);
  await page.mouse.up();
}

test('a row: the name, its time right after it, the circle at the right edge', async ({ page }) => {
  const activities = [activity('a', 'Spacer', 30), activity('b', 'Joga'), activity('c', 'Rozciąganie i rolowanie nóg po bieganiu', 120), activity('d', 'Basen', 40, [2]), activity('e', 'Tańce', undefined, [2])];
  await start(page, { activities });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const card = await box(page.locator('.today-list > .list'));
    await expect(rows(page)).toHaveCount(3);
    for (const row of await rows(page).all()) {
      const [name, mark] = [await box(row.locator('.activity-name')), await box(row.locator('.activity-mark'))];
      expect(name.x).toBeCloseTo(card.x + 16, 0); // also without a time
      expect(mark.x + mark.width).toBeCloseTo(card.x + card.width - 16, 0);
    }
    const [walk, yoga, long] = [rows(page).nth(0), rows(page).nth(1), rows(page).nth(2)];
    expect((await box(walk)).height).toBe(56);
    const [name, time] = [await box(walk.locator('.activity-name')), await box(walk.locator('.activity-time'))];
    expect(time.x - name.x - name.width).toBeCloseTo(10, 0);
    await expect(yoga.locator('.activity-time')).toHaveCount(0);
    expect((await box(yoga)).height).toBe(56);
    // A long name takes more lines; the time stays before the circle
    const [last, mark] = [await box(long.locator('.activity-time')), await box(long.locator('.activity-mark'))];
    expect(mark.x - last.x - last.width).toBeCloseTo(10, 0);
    expect(last.height).toBeLessThan(24);
  }

  await rows(page).nth(1).getByRole('button', { name: 'Joga' }).click();
  await expect(rows(page).nth(1).getByRole('button')).toHaveAttribute('aria-pressed', 'true');
});

test('an activity without a time is deleted with a swipe', async ({ page }) => {
  await start(page, { activities: [activity('a', 'Spacer', 30), activity('b', 'Joga')] });
  const yoga = rows(page).filter({ hasText: 'Joga' });
  await swipe(page, yoga);
  // The name stays in view, the circle gives way to the button
  await expect(yoga.locator('.activity-mark')).toHaveCSS('opacity', '0');
  await expect.poll(async () => Math.round((await box(yoga.locator('.activity-name'))).x - (await box(yoga)).x)).toBe(16);
  await yoga.getByRole('button', { name: 'Usuń', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Usuń' }).click();
  await expect(rows(page)).toHaveText([/^Spacer 30 min/]);
  await page.reload();
  await expect(rows(page)).toHaveText([/^Spacer 30 min/]);
});

test('„Dodaj aktywność” is the last row, and the only one without activities; the list has a name, but no heading', async ({ page }) => {
  await start(page, { activities: [activity('d', 'Basen', 40, [2])] });
  const list = page.getByRole('region', { name: 'Dzisiejsze aktywności' });
  await expect(list.getByRole('listitem')).toHaveText(['Dodaj aktywność']);
  await expect(page.getByRole('heading', { name: 'Dzisiejsze aktywności' })).toHaveCount(0);
  await expect(page.getByText('Brak aktywności')).toHaveCount(0);

  await list.getByRole('button', { name: 'Dodaj aktywność' }).click();
  const dialog = page.getByRole('dialog', { name: 'Dodaj kolejną aktywność' });
  await dialog.getByRole('button', { name: 'Basen' }).click();
  await dialog.getByRole('button', { name: 'Gotowe' }).click();
  await expect(list.getByRole('listitem')).toHaveText([/^Basen 40 min/, 'Dodaj aktywność']);

  // Nothing to choose from any more: the form at once
  await list.getByRole('button', { name: 'Dodaj aktywność' }).click();
  await expect(page.getByRole('dialog').getByLabel('Nazwa')).toBeVisible();
});

test('the space between the sections, smaller on a low phone; everything starts at the same edges', async ({ page }) => {
  await start(page, { activities: [activity('a', 'Spacer', 30)], settings: [], ...WORKOUT }); // no backup yet
  const card = page.locator('.start-card');
  const backup = page.locator('.backup-line');
  const list = page.locator('.today-list > .list');
  for (const [width, height, gap] of [[390, 844, 24], [375, 667, 16], [320, 568, 16]] as const) {
    await page.setViewportSize({ width, height });
    await page.reload(); // WebKit here does not always check the media queries again after a change of size
    await expect(backup).toBeVisible();
    const [a, b, c] = [await box(card), await box(backup), await box(list)];
    expect(b.y - a.y - a.height).toBeCloseTo(12, 0);
    expect(c.y - b.y - b.height).toBeCloseTo(gap, 0);
    for (const { x, width: w } of [a, b, c]) expect([x, w]).toEqual([16, width - 32]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  }
});

const GOAL = { metricId: 'thigh', start: 60, target: 85, startDate: '2026-07-06', endDate: '2027-03-06' };
const goal = (values: Record<string, number>, over: Row = {}): Record<string, Row[]> => ({
  activities: [activity('a', 'Spacer', 30)],
  settings: [{ key: 'lastExportAt', value: SATURDAY.getTime() }, { key: 'bodyGoal', value: { ...GOAL, ...over } }],
  measurements: Object.entries(values).map(([date, value]) => ({ id: `thigh|${date}`, metricId: 'thigh', date, value })),
});
const note = (page: Page) => page.locator('.goal-note');
const today = async (page: Page, day: number) => {
  await page.clock.setSystemTime(new Date(2027, 2, day, 12));
  await page.reload();
  await page.locator('.today-list').waitFor();
};

test('the goal on its last day, then for 3 days after it; a tap opens „Cel”', async ({ page }) => {
  await start(page, goal({ '2026-07-06': 60, '2027-02-27': 77 }), new Date(2027, 2, 5, 12));
  await expect(page.locator('.tabbar')).toBeVisible();
  await expect(note(page)).toHaveCount(0);
  await today(page, 6);
  await expect(note(page)).toHaveText('Dziś termin celu Udo: brakuje 8\u00a0cm Dodaj dziś pomiar');
  await expect(note(page)).toHaveAttribute('data-level', '3');
  await expect(note(page).locator('.edge')).toHaveCount(0); // no arrow in the target
  // The last thing on the screen
  const [list, card] = [await box(page.locator('.today-list')), await box(note(page))];
  expect(card.y).toBeGreaterThan(list.y + list.height);

  for (const day of [7, 9]) {
    await today(page, day);
    await expect(note(page)).toHaveText('Termin celu minął Udo: zabrakło 8\u00a0cm');
  }
  await note(page).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Postępy');
  await expect(page.getByRole('tab', { name: 'Cel', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('region', { name: 'Termin celu minął: udo' })).toBeVisible();
  // From the bar it opens on „Trening”, as always
  await page.locator('.tabbar').getByRole('button', { name: 'Postępy' }).click();
  await expect(page.getByRole('tab', { name: 'Trening' })).toHaveAttribute('aria-selected', 'true');

  await today(page, 10);
  await expect(page.locator('.week')).toBeVisible();
  await expect(note(page)).toHaveCount(0);
});

test('the goal reached: for 3 days, also after it is ended; gone once the measurement is corrected', async ({ page }) => {
  const values = { '2026-07-06': 60, '2027-02-27': 77, '2027-03-05': 85.5 };
  await start(page, goal(values, { endDate: '2027-07-05' }));
  await expect(note(page)).toHaveText('Cel zrealizowany Udo: 85,5\u00a0cm');
  await expect(note(page)).toHaveAttribute('data-level', '4');
  await expect(note(page).locator('.edge')).toHaveCount(1);

  await note(page).click();
  await expect(page.getByRole('region', { name: 'Cel zrealizowany: udo' })).toBeVisible();

  // Ended a day after it was reached: still counted from the 5th
  await page.locator('.tabbar').getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: 'Cel', exact: true }).click();
  await page.getByRole('button', { name: 'Zakończ cel' }).click();
  await page.getByRole('button', { name: 'Zakończ', exact: true }).click();
  await today(page, 7);
  await expect(note(page)).toHaveText('Cel zrealizowany Udo: 85,5\u00a0cm');
  await today(page, 8);
  await expect(page.locator('.week')).toBeVisible();
  await expect(note(page)).toHaveCount(0);

  await today(page, 7);
  await expect(note(page)).toHaveCount(1);
  await seed(page, { measurements: [{ id: 'thigh|2027-03-05', metricId: 'thigh', date: '2027-03-05', value: 58.5 }] });
  await expect(page.locator('.today-list')).toBeVisible();
  await expect(note(page)).toHaveCount(0);
});

/** A finished workout with one set; `day` and `hour` of January 2027. */
const finished = (id: string, name: string, planId: string, queueWeekday: number, day: number): [Row, Row] => {
  const t = new Date(2027, 0, day, 9).getTime();
  return [
    { id, planId, planName: name, inQueue: true, queueWeekday, status: 'done', startedAt: t, endedAt: t + 50 * 60_000, exercises: [{ exerciseId: 'e', plannedSets: 1, restSec: 120, target: { load: 50, value: 8 }, firstTime: false }] },
    { id: `set ${id}`, sessionId: id, exerciseId: 'e', idx: 0, startedAt: t + 600_000, endedAt: t + 660_000, load: 50, value: 8, restBeforeSec: null },
  ];
};
/** Plans A, B, C on Monday, Wednesday and Friday. */
const THREE = ['A', 'B', 'C'].map((x, i): Row => ({ id: x, name: `Plan ${x}`, weekdays: [2 * i], items: [{ exerciseId: 'e', sets: 3, restSec: 120 }], createdAt: i }));
const WEDNESDAY = new Date(2027, 0, 6, 12); // the week of Mon 4 – Sun 10 January
const strip = (page: Page, name: string | RegExp) => page.getByRole('group', { name: 'Dni tygodnia' }).getByRole('button', { name });

test('a tap on a past day opens its history; its pages lead back to it', async ({ page }) => {
  const [session, set] = finished('s', 'Plan A', 'A', 0, 4);
  await start(
    page,
    { plans: THREE, sessions: [session], sets: [set], activities: [activity('a', 'Spacer', 30)], activityChecks: [{ activityId: 'a', date: '2027-01-04', checkedAt: 1 }] },
    WEDNESDAY,
  );
  await strip(page, 'Poniedziałek, 4 stycznia, trening zrobiony').click();
  const monday = page.getByRole('dialog', { name: 'Poniedziałek, 4 stycznia' });
  await expect(monday.locator('.day-when')).toHaveText('2 dni temu');
  await expect(monday.locator('.day-rows li')).toHaveText(['Plan A50 min · 1 seria', 'Spacer30 min']);

  // In the middle; while editing its top edge stays
  const before = await box(monday);
  expect(before.y + before.height / 2).toBeCloseTo(page.viewportSize()!.height / 2, -0.5);
  await monday.getByRole('button', { name: 'Edytuj dzień' }).click();
  await expect(monday.getByRole('button', { name: 'Gotowe' })).toBeVisible();
  expect((await box(monday)).y).toBe(before.y);
  await monday.getByRole('button', { name: 'Gotowe' }).click();

  await monday.getByRole('button', { name: /Plan A/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Historia treningu');
  await page.getByRole('button', { name: '‹ Dziś' }).click();
  await expect(monday).toBeVisible();
  // The tab leads out of a page
  await monday.getByRole('button', { name: /Plan A/ }).click();
  await page.locator('.tabbar').getByRole('button', { name: 'Dziś' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dziś');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a forgotten workout and activity are added to an empty day of the week strip', async ({ page }) => {
  await start(page, { plans: THREE, activities: [activity('a', 'Spacer', 30)] }, WEDNESDAY);
  await strip(page, 'Wtorek, 5 stycznia').click();
  const tuesday = page.getByRole('dialog', { name: 'Wtorek, 5 stycznia' });
  await expect(tuesday.locator('.day-when')).toHaveText('Wczoraj');
  await tuesday.getByRole('button', { name: 'Dodaj aktywność' }).click();
  await page.getByRole('dialog', { name: 'Dodaj aktywność' }).getByRole('button', { name: /Spacer/ }).click();
  await expect(tuesday.locator('.day-rows li')).toHaveText(['Spacer30 min']);

  await tuesday.getByRole('button', { name: 'Edytuj dzień' }).click();
  await tuesday.getByRole('button', { name: 'Dodaj trening' }).click();
  await page.getByRole('dialog', { name: 'Dodaj trening' }).getByRole('button', { name: /Plan A/ }).click();
  await page.locator('.past-page .day-row').click();
  const sets = page.getByRole('dialog', { name: 'Przysiad' });
  for (let i = 1; i <= 3; i++) {
    const row = sets.getByRole('group', { name: `Seria ${i}` });
    await row.getByLabel('Ciężar (kg)').fill('40');
    await row.getByLabel('Powtórzenia').fill('9');
  }
  await sets.getByRole('button', { name: 'Zapisz' }).click();
  await page.getByRole('button', { name: 'Zapisz trening' }).click();
  await expect(tuesday.locator('.day-rows li')).toHaveText(['Plan A3 serie', 'Spacer30 min']);
  await tuesday.getByRole('button', { name: 'Zamknij' }).click();
  await expect(strip(page, 'Wtorek, 5 stycznia, trening zrobiony')).toBeVisible();
  await expect(page.locator('.start-card h2')).toHaveText('Plan B'); // it was the turn of plan A
});

test('today opens the same view, also before anything is done', async ({ page }) => {
  await start(page, { plans: THREE, activities: [activity('a', 'Spacer', 30)] }, WEDNESDAY);
  await strip(page, 'Środa, 6 stycznia, trening zaplanowany').click();
  const today = page.getByRole('dialog', { name: 'Środa, 6 stycznia' });
  await expect(today.locator('.day-when')).toHaveText('Dziś');
  await expect(today.locator('.add-flat')).toHaveText(['Dodaj trening', 'Dodaj aktywność']);
  await page.keyboard.press('Escape');
  await expect(today).toHaveCount(0);
  await rows(page).first().getByRole('button').click();
  await strip(page, /^Środa/).click();
  await expect(today.locator('.day-rows li')).toHaveText(['Spacer30 min']);
});

test('a day ahead shows the plan from the queue and the activities, only to look at', async ({ page }) => {
  const [session, set] = finished('s', 'Plan A', 'A', 0, 4);
  const activities = [activity('a', 'Spacer', 30, [4]), activity('b', 'Joga', undefined, [4])];
  await start(page, { plans: THREE, sessions: [session], sets: [set], activities }, WEDNESDAY);
  await strip(page, 'Piątek, 8 stycznia, trening zaplanowany').click();
  const friday = page.getByRole('dialog', { name: 'Piątek, 8 stycznia' });
  await expect(friday.locator('.day-when')).toHaveText('Za 2 dni');
  await expect(friday.locator('h3')).toHaveText(['Trening', 'Aktywności']);
  await expect(friday.locator('.day-rows li')).toHaveText([/^Plan C1\sćwiczenie$/, 'Joga', 'Spacer30 min']);
  await expect(friday.getByRole('button')).toHaveCount(1); // only the cross
  await friday.getByRole('button', { name: 'Zamknij' }).click();

  await strip(page, 'Niedziela, 10 stycznia').click();
  const sunday = page.getByRole('dialog', { name: 'Niedziela, 10 stycznia' });
  await expect(sunday).toContainText('Nic w planie.');
  await expect(sunday.locator('section')).toHaveCount(0);
});

test('after a missed workout the days ahead say where their plan was moved from; a long name fits', async ({ page }) => {
  const long = 'Góra: plecy, barki i triceps (wersja domowa)';
  await start(page, { plans: [THREE[0]!, { ...THREE[1]!, name: long }, THREE[2]!] }, WEDNESDAY);
  await expect(page.locator('.start-card h2')).toHaveText('Plan A');
  await strip(page, /^Piątek/).click();
  const friday = page.getByRole('dialog', { name: 'Piątek, 8 stycznia' });
  const moved = friday.locator('.moved-from');
  await expect(moved).toHaveText(/przesunięty ze\sśrody/);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 568 });
    const [row, note] = [await box(friday.locator('.day-row').first()), await box(moved)];
    expect(note.height).toBeLessThan(24); // in one line
    expect(note.x + note.width).toBeLessThanOrEqual(row.x + row.width - 15);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  }
});

test('a day with a lot on it: the window stays on the screen and scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await start(page, { plans: THREE, activities: Array.from({ length: 12 }, (_, i) => activity(`${i}`, `Aktywność ${i + 1}`, 30)) }, WEDNESDAY);
  await strip(page, /^Czwartek/).click();
  const window = page.getByRole('dialog', { name: 'Czwartek, 7 stycznia' });
  await expect(window.locator('.day-when')).toHaveText('Jutro');
  const { y, height } = await box(window);
  expect(y).toBeGreaterThanOrEqual(15);
  expect(y + height).toBeLessThanOrEqual(568 - 15);
  await window.getByText('Aktywność 12').scrollIntoViewIfNeeded();
  await expect(window.getByText('Aktywność 12')).toBeInViewport();
});

/** Measurements of 2 weeks and `late` days ago, photos of 4 weeks and `photosLate` days ago; null = none. */
const due = (late: number | null, photosLate: number | null = null): Record<string, Row[]> => {
  const day = (ago: number) => {
    const d = new Date(2027, 2, 6 - ago);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  };
  return {
    activities: [activity('a', 'Spacer', 30)],
    measurements: late === null ? [] : [{ id: 'm', metricId: 'waist', date: day(14 + late), value: 70 }],
    photos: photosLate === null ? [] : [{ id: 'f', date: day(28 + photosLate), pose: 'front', mime: 'image/jpeg', width: 3, height: 4, data: new Uint8Array([255, 216, 255]) }],
  };
};
const reminders = (page: Page) => page.getByRole('region', { name: 'Przypomnienia' });
const mark = (page: Page) => page.locator('.tabbar .tab-mark');

test('time to measure: over the week, until it is measured', async ({ page }) => {
  await start(page, due(3));
  const card = reminders(page).getByRole('button');
  await expect(card).toHaveText('Pora na pomiary od 3 dni');
  expect((await box(card)).height).toBe(60);
  expect((await box(card)).y).toBeLessThan((await box(page.locator('.week'))).y);

  // A tap opens adding right here; leaving it changes nothing
  await card.click();
  const dialog = page.getByRole('dialog', { name: 'Dodaj pomiary' });
  await dialog.getByRole('button', { name: 'Anuluj' }).click();
  await expect(card).toBeVisible();
  await card.click();
  await expect(mark(page)).toHaveCount(1);
  await dialog.getByLabel('Talia').fill('71');
  await dialog.getByRole('button', { name: 'Zapisz' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(reminders(page)).toHaveCount(0);
  await expect(mark(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible();
});

test('a reminder gets darker every day until the next term, then starts again; also on a phone 320 px wide', async ({ page }) => {
  await start(page, due(0));
  const card = reminders(page).getByRole('button');
  const look = () => card.evaluate((e) => [getComputedStyle(e).backgroundImage, getComputedStyle(e).color]);
  const first = await look();
  const seen = new Set([first[0]]);
  for (const [day, text, late] of [[1, 'od 1 dnia', false], [6, 'od 6 dni', false], [7, 'od 7 dni', true], [13, 'od 13 dni', true]] as const) {
    await page.clock.setSystemTime(new Date(2027, 2, 6 + day, 12));
    await page.reload();
    await expect(card).toHaveText(`Pora na pomiary ${text}`);
    const [fill, ink] = await look();
    expect(ink === first[1]).toBe(!late); // light text on the dark half
    seen.add(fill);
  }
  expect(seen.size).toBe(5);
  await page.setViewportSize({ width: 320, height: 568 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  await page.clock.setSystemTime(new Date(2027, 2, 20, 12));
  await page.reload();
  await expect(card).toHaveText('Pora na pomiary dziś');
  expect(await look()).toEqual(first);

  // The same days everywhere
  await page.clock.setSystemTime(new Date(2027, 2, 21, 12));
  await page.reload();
  await expect(card).toHaveText('Pora na pomiary od 1 dnia');
  const bar = page.locator('.tabbar');
  await bar.getByRole('button', { name: 'Postępy' }).click();
  await page.getByRole('tab', { name: 'Pomiary' }).click();
  await expect(page.getByRole('region', { name: 'Dodawanie pomiarów' })).toContainText('Pora na pomiary od 1 dnia');
  await bar.getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: 'Przypomnienia', exact: true }).click();
  await expect(page.locator('.reminder', { hasText: 'Następny pomiar' }).locator('.next')).toHaveText('teraz1 dzień po terminie');
});

test('measurements and photos at once: measurements first, both lower; the one about photos opens adding photos', async ({ page }) => {
  await start(page, due(13, 2));
  const cards = reminders(page).getByRole('button');
  await expect(cards).toHaveText(['Pora na pomiary od 13 dni', 'Pora na zdjęcia od 2 dni']);
  const [a, b] = [await box(cards.nth(0)), await box(cards.nth(1))];
  // At least: with a wider font (Linux) the days go under the name, and the card grows
  for (const card of await cards.all()) await expect(card).toHaveCSS('min-height', '52px');
  expect(b.y - a.y - a.height).toBeCloseTo(8, 0);
  // The days end at the same edge
  const [x, y] = [await box(cards.nth(0).locator('.reminder-text')), await box(cards.nth(1).locator('.reminder-text'))];
  expect(x.x + x.width).toBeCloseTo(y.x + y.width, 0);
  await cards.nth(1).click();
  const dialog = page.getByRole('dialog', { name: 'Dodaj zdjęcia' });
  await dialog.getByRole('button', { name: 'Anuluj' }).click();
  // The mark at the icon of „Postępy” stays on the other tabs
  const progress = page.locator('.tabbar').getByRole('button', { name: 'Postępy, pora na pomiary i zdjęcia' });
  await expect(progress.locator('.tab-mark')).toBeVisible();
  await page.locator('.tabbar').getByRole('button', { name: 'Plany' }).click();
  await expect(progress.locator('.tab-mark')).toBeVisible();
});

test('no reminder before the term, before the first entry, or turned off', async ({ page }) => {
  await start(page, due(-1));
  await expect(page.locator('.week')).toBeVisible();
  await expect(reminders(page)).toHaveCount(0);
  await expect(mark(page)).toHaveCount(0);
  const off = { key: 'bodyReminders', value: { measurements: null, photos: 4 } };
  await seed(page, { ...due(5), settings: [off] });
  await expect(page.locator('.week')).toBeVisible();
  await expect(reminders(page)).toHaveCount(0);
});

test('on the last day of the goal the reminder stays over the week', async ({ page }) => {
  await start(page, goal({ '2026-07-06': 60, '2027-02-18': 77 }));
  await expect(note(page)).toContainText('Dodaj dziś pomiar');
  await expect(reminders(page).getByRole('button')).toHaveText('Pora na pomiary od 2 dni');
});
