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
