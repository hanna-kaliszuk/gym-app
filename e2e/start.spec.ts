import { expect, test, type Locator, type Page } from '@playwright/test';

/* The window for choosing and starting a workout (the round button at the bottom). */

const MONDAY = new Date(2027, 2, 1, 12);
const LONG = 'Plecy i barki z naprawdę bardzo długą nazwą';

type Row = Record<string, unknown>;

/** Puts rows straight into the database; `reload` opens the app again with them. */
async function seed(page: Page, data: Record<string, Row[]>, reload = true) {
  await page.locator('.tabbar').waitFor();
  await page.evaluate(async (all) => {
    const open = indexedDB.open('gym-app');
    const db = await new Promise<IDBDatabase>((r) => (open.onsuccess = () => r(open.result)));
    const tx = db.transaction(Object.keys(all), 'readwrite');
    for (const [store, rows] of Object.entries(all)) for (const row of rows) tx.objectStore(store).put(row);
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  }, data);
  if (reload) await page.reload();
}

const exercises = [{ id: 'e', name: 'Przysiad', type: 'weight', unilateral: false, lower: 8, upper: 12, increment: 2.5, archived: false, createdAt: 1 }];
const plan = (name: string, weekdays: number[] = [], items = 1): Row => ({
  id: name,
  name,
  weekdays,
  items: Array.from({ length: items }, () => ({ exerciseId: 'e', sets: 3, restSec: 120 })),
  createdAt: 1,
});
const SIX = [plan('Ramiona'), plan(LONG), plan('Pośladki', [5]), plan('Góra', [4]), plan('Extra', [2]), plan('Dół', [0])];

/** One finished workout of "Góra", 47 minutes, out of the queue: "Dół" is still the next one. */
const at = new Date(2027, 1, 26, 9).getTime();
const sessions = [{ id: 's', planId: 'Góra', planName: 'Góra', inQueue: false, queueWeekday: null, status: 'done', startedAt: at, endedAt: at + 47 * 60_000, exercises: [] }];

async function openWindow(page: Page, plans: Row[]): Promise<Locator> {
  await page.clock.install({ time: MONDAY });
  await page.goto('/');
  await seed(page, { exercises, plans, sessions, settings: [{ key: 'lastExportAt', value: MONDAY.getTime() }] });
  await page.getByRole('button', { name: 'Wybierz trening' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  return sheet;
}

/** Opened on a screen of this size; the page is loaded anew, as the test browser places fixed things late after a change of size. */
async function reopenAt(page: Page, sheet: Locator, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.reload();
  await page.getByRole('button', { name: 'Wybierz trening' }).click();
  await expect(sheet).toBeVisible();
}

const box = async (l: Locator) => (await l.boundingBox())!;
const main = (sheet: Locator) => sheet.getByRole('button', { name: /^Zacznij trening/ });
const swipe = (sheet: Locator, to: 'next' | 'back') =>
  sheet.locator('.swipe-cards').evaluate((e, next) => (e.scrollLeft = next ? e.scrollWidth : 0), to === 'next');

test('three plans on a card, the next one in the queue first and chosen, times only after a workout', async ({ page }) => {
  const sheet = await openWindow(page, SIX);
  await expect(sheet).toHaveAccessibleName('Jaki trening?');
  const group = sheet.getByRole('radiogroup', { name: 'Plan treningu' });
  await expect(group.getByRole('radio')).toHaveCount(6);
  const cards = sheet.locator('.swipe-cards > ul');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0).getByRole('radio')).toHaveText([/^Plan Dół następny 1\sćwiczenie$/, /^Plan Extra 1\sćwiczenie$/, /^Plan Góra 1\sćwiczenie · ok\.\s45\smin$/]);
  await expect(cards.nth(1).getByRole('radio')).toHaveText([/^Plan Pośladki/, new RegExp(`^Plan ${LONG}`), /^Plan Ramiona/]);
  await expect(group.getByRole('radio', { checked: true })).toHaveText(/^Plan Dół/);
  await expect(main(sheet)).toHaveAccessibleName('Zacznij trening Plan Dół');
  await expect(sheet.getByRole('img', { name: 'Karta 1 z 2' })).toBeVisible();
  for (const row of await cards.nth(0).getByRole('radio').all()) await expect(row).toBeInViewport({ ratio: 1 });
});

test('„Dziś” shows the time of a plan only after its first finished workout', async ({ page }) => {
  await page.clock.install({ time: MONDAY });
  await page.goto('/');
  await seed(page, { exercises, plans: [plan('Dół', [0]), plan('Góra', [4])], sessions });
  const card = page.locator('.start-card');
  await expect(card).toContainText(/Plan Dół1\sćwiczenie/);
  await expect(card).not.toContainText('min');
  await seed(page, { sessions: [{ ...sessions[0]!, id: 'd', planId: 'Dół', planName: 'Dół' }] });
  await expect(card).toContainText(/Plan Dół1\sćwiczenieok\.\s45\smin/);
});

test('a plan from the second card: swiped to, chosen, named on the button and started', async ({ page }) => {
  const sheet = await openWindow(page, SIX);
  await swipe(sheet, 'next');
  await expect(sheet.getByRole('img', { name: 'Karta 2 z 2' })).toBeVisible();
  await expect(main(sheet)).toHaveAccessibleName('Zacznij trening Plan Dół'); // a swipe alone chooses nothing
  const picked = sheet.getByRole('radio', { name: 'Plan Ramiona' });
  await expect(picked).toBeInViewport({ ratio: 1 });
  await picked.click();
  await expect(picked).toBeChecked();
  await expect(sheet.getByRole('radio', { checked: true })).toHaveCount(1);
  // Still the chosen one when its card is out of view
  await swipe(sheet, 'back');
  await expect(sheet.getByRole('img', { name: 'Karta 1 z 2' })).toBeVisible();
  await expect(main(sheet)).toHaveAccessibleName('Zacznij trening Plan Ramiona');
  await main(sheet).click();
  await expect(page.locator('.ex-name')).toHaveText('Rozgrzewka');
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Zakończ trening' }).click();
  await page.getByRole('button', { name: 'Zakończ', exact: true }).click();
  await expect(page.locator('.app')).toContainText('Ramiona');
});

test('the buttons keep their place on every card, on every phone, and everything fits', async ({ page }) => {
  // The last card has one plan; the long name is on the first one.
  const sheet = await openWindow(page, [plan('Dół', [0]), plan(LONG, [2]), plan('Góra', [4]), plan('Pośladki', [5])]);
  for (const [width, height] of [[390, 844], [375, 667], [320, 568]] as const) {
    await reopenAt(page, sheet, width, height);
    await expect(sheet.getByRole('img', { name: 'Karta 1 z 2' })).toBeVisible();
    const buttons = [sheet.getByRole('button', { name: 'Anuluj' }), main(sheet)] as const;
    const before = [await box(buttons[0]), await box(buttons[1]), await box(sheet)];
    await swipe(sheet, 'next');
    await expect(sheet.getByRole('img', { name: 'Karta 2 z 2' })).toBeVisible();
    await expect(sheet.locator('.swipe-cards > ul').nth(1).getByRole('radio')).toHaveCount(1);
    expect([await box(buttons[0]), await box(buttons[1]), await box(sheet)]).toEqual(before);
    // Nor does a long name on the button move them
    await sheet.getByRole('radio', { name: LONG }).click();
    expect([await box(buttons[0]), await box(buttons[1]), await box(sheet)]).toEqual(before);

    const [cancel, start, whole] = before as [typeof before[0], typeof before[0], typeof before[0]];
    expect(cancel.y).toBe(start.y);
    expect([cancel.height, start.height]).toEqual([60, 60]);
    expect(cancel.x).toBe(16);
    expect(start.x + start.width).toBeCloseTo(width - 16, 0);
    expect(whole.y).toBeGreaterThan(0);
    expect(whole.y + whole.height).toBeCloseTo(height, 0); // at the bottom of the screen
    expect(await sheet.evaluate((e) => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth])).toEqual([0, 0]);
    for (const row of await sheet.getByRole('radio').all()) expect((await box(row)).height).toBe(68);
    // The words on the button and "następny" are not cut
    for (const text of [main(sheet).locator('span').first(), sheet.locator('.start-next')])
      expect(await text.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test('three plans: one card, no dots; "Anuluj" and a tap outside close the window', async ({ page }) => {
  const sheet = await openWindow(page, SIX.slice(3));
  await expect(sheet.getByRole('radio')).toHaveCount(3);
  await expect(sheet.locator('.dots')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Anuluj' }).click();
  await expect(sheet).toHaveCount(0);
  await page.getByRole('button', { name: 'Wybierz trening' }).click();
  await expect(sheet).toBeVisible();
  await page.mouse.click(100, 100);
  await expect(sheet).toHaveCount(0);
});

test('a workout that cannot start says why, and the buttons stay in their place', async ({ page }) => {
  const sheet = await openWindow(page, SIX);
  const before = await box(main(sheet));
  await seed(page, { sessions: [{ ...sessions[0], id: 'other', status: 'active', endedAt: undefined }] }, false); // e.g. in another tab
  await main(sheet).click();
  await expect(sheet.getByRole('alert')).toHaveText('Trening jest już w toku');
  await expect.poll(() => box(main(sheet))).toEqual(before);
});

test('nothing to start yet: the way to the plans', async ({ page }) => {
  const sheet = await openWindow(page, [plan('Pusty', [0], 0)]); // without exercises
  await expect(sheet).toHaveAccessibleName('Nie ma jeszcze czego zacząć');
  await expect(sheet.getByRole('radio')).toHaveCount(0);
  const go = sheet.getByRole('button', { name: 'Przejdź do planów' });
  for (const width of [390, 320]) {
    await reopenAt(page, sheet, width, 568);
    expect(await go.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  }
  await go.click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('.topbar h1')).toHaveText('Plany');
});
