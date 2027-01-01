import { expect, test, type Locator, type Page } from '@playwright/test';

/* „Wyzeruj kolejkę” in Ustawienia. */

const WEDNESDAY = new Date(2027, 0, 6, 12); // the week of Mon 4 – Sun 10 January

type Row = Record<string, unknown>;

/** Puts rows straight into the database and opens the app again with them. */
async function start(page: Page, data: Record<string, Row[]>) {
  await page.clock.install({ time: WEDNESDAY });
  await page.goto('/');
  await page.locator('.tabbar').waitFor();
  await page.evaluate(async (all) => {
    const open = indexedDB.open('gym-app');
    const db = await new Promise<IDBDatabase>((r) => (open.onsuccess = () => r(open.result)));
    const tx = db.transaction(Object.keys(all), 'readwrite');
    for (const [store, rows] of Object.entries(all)) for (const row of rows) tx.objectStore(store).put(row);
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  }, { exercises, settings: [{ key: 'lastExportAt', value: WEDNESDAY.getTime() }], ...data });
  await page.reload();
}

const exercises = [{ id: 'e', name: 'Przysiad', type: 'weight', unilateral: false, lower: 8, upper: 12, increment: 2.5, archived: false, createdAt: 1 }];
const plan = (id: string, weekdays: number[], name = `Plan ${id}`): Row => ({ id, name, weekdays, items: [{ exerciseId: 'e', sets: 3, restSec: 120 }], createdAt: 1 });
const ABC = [plan('A', [1]), plan('B', [3]), plan('C', [6])]; // Tuesday, Thursday, Sunday
/** The last one in the queue, on Sunday: A was missed on Tuesday. */
const at = new Date(2027, 0, 3, 9).getTime();
const sunday: Row = { id: 's', planId: 'C', planName: 'Plan C', inQueue: true, queueWeekday: 6, status: 'done', startedAt: at, endedAt: at + 3_000_000, exercises: [] };

const tab = (page: Page, name: string) => page.locator('.tabbar').getByRole('button', { name }).click();
const row = (page: Page) => page.getByRole('button', { name: /^Wyzeruj kolejkę/ });
const box = async (l: Locator) => (await l.boundingBox())!;

test('the queue is put in line with the calendar, on every screen', async ({ page }) => {
  await start(page, { plans: ABC, sessions: [sunday] });
  await expect(page.locator('.start-card')).toContainText('Następny: Plan A, jutro');
  await tab(page, 'Ustawienia');
  await expect(row(page)).toHaveText(/^Wyzeruj kolejkęnastępny: Plan A/);

  // The question names the next workout; „Anuluj” changes nothing
  await row(page).click();
  const question = page.getByRole('alertdialog', { name: 'Wyzerować kolejkę?' });
  await expect(question.locator('.queue-turns > div')).toHaveText([/^Teraz następny z\swtorkuPlan A$/, /^Po wyzerowaniu jutroPlan B$/]);
  await expect(question).toContainText('Tej operacji nie da się cofnąć!');
  // In the dark theme „Anuluj” is as light as the other texts
  await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  const color = (l: Locator) => l.evaluate((e) => getComputedStyle(e).color);
  expect(await color(question.getByRole('button', { name: 'Anuluj' }))).toBe(await color(question.locator('h2')));
  await question.getByRole('button', { name: 'Anuluj' }).click();
  await expect(question).toHaveCount(0);
  await expect(row(page)).toContainText('następny: Plan A');

  await row(page).click();
  await question.getByRole('button', { name: 'Wyzeruj' }).click();
  await expect(question).toHaveCount(0);
  await expect(page.locator('.note')).toHaveText('Kolejka wyzerowana');
  await expect(row(page)).toContainText('następny: Plan B');

  // Now it agrees: nothing to reset
  await row(page).click();
  const agrees = page.getByRole('dialog', { name: /Kolejka zgadza\ssię z\skalendarzem/ });
  await expect(agrees).toContainText('Następny: Plan B, jutro');
  await agrees.getByRole('button', { name: 'Zamknij' }).click();

  // „Dziś”, the days ahead and the window for starting, also after the app is opened again
  await page.reload();
  await expect(page.locator('.start-card')).toContainText('Następny: Plan B, jutro');
  await page.getByRole('group', { name: 'Dni tygodnia' }).getByRole('button', { name: /^Czwartek/ }).click();
  const thursday = page.getByRole('dialog');
  await expect(thursday).toContainText('Plan B');
  await expect(thursday.locator('.moved-from')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Wybierz trening' }).click();
  await expect(page.getByRole('radio')).toHaveText([/^Plan B następny/, /^Plan C/, /^Plan A/]);
});

test('without training days there is only information', async ({ page }) => {
  await start(page, { plans: [plan('A', [])] });
  await tab(page, 'Ustawienia');
  await expect(row(page)).toContainText('żaden plan nie ma dnia');
  await row(page).click();
  const none = page.getByRole('dialog', { name: 'Nie ma jeszcze kolejki' });
  await expect(none).toContainText(/Dni ustawisz w\szakładce Plany\./);
  await none.getByRole('button', { name: 'Zamknij' }).click();
});

test('not during a workout, e.g. one started in another window', async ({ page }) => {
  await start(page, { plans: ABC, sessions: [sunday] });
  await tab(page, 'Ustawienia');
  await expect(row(page)).toContainText('następny: Plan A');
  const other = await page.context().newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'Wybierz trening' }).click();
  await other.getByRole('button', { name: /^Zacznij trening/ }).click();
  await expect(other.getByRole('button', { name: 'Koniec rozgrzewki' })).toBeVisible();
  await row(page).click();
  const busy = page.getByRole('dialog', { name: 'Najpierw zakończ trening' });
  await expect(busy).toContainText(/Trwa Plan A\. Kolejkę wyzerujesz po\snim\./);
});

test('long names fit, also on a small phone', async ({ page }) => {
  const long = 'Góra siłowo: klatka, plecy i barki z naprawdę długą rozgrzewką na początku oraz rozciąganiem';
  await start(page, { plans: [plan('A', [0], long), plan('B', [3], `${long} 2`), plan('C', [6])], sessions: [sunday] });
  for (const [width, height] of [[390, 844], [375, 667], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    await page.reload();
    await tab(page, 'Ustawienia');
    const name = row(page).locator('.one-line');
    expect((await box(name)).height).toBeLessThan(26);
    await row(page).click();
    const question = page.getByRole('alertdialog');
    for (const button of ['Anuluj', 'Wyzeruj']) await expect(question.getByRole('button', { name: button })).toBeInViewport({ ratio: 1 });
    for (const dd of await question.locator('dd').all()) expect((await box(dd)).height).toBe(48);
    // Neither the label nor the day is broken; where both do not fit in one line, the day goes under the label
    for (const dt of await question.locator('dt').all()) {
      const [line, label, when] = [await box(dt), await box(dt.locator('span').first()), await box(dt.locator('span').last())];
      expect([label.height, when.height]).toEqual([18, 18]);
      if (when.y === label.y) expect(label.x + label.width + 12).toBeLessThanOrEqual(when.x + 0.5);
      for (const part of [label, when]) expect(part.x + part.width).toBeLessThanOrEqual(line.x + line.width + 0.5);
    }
    // One left edge: the heading, the card and the text under it
    const left = await Promise.all([question.locator('h2'), question.locator('dl'), question.locator('.queue-text')].map(async (l) => (await box(l)).x));
    expect(new Set(left).size).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }
});
