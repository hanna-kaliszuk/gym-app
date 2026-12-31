import { expect, test, type Page } from '@playwright/test';

/* The summary of a workout just finished. */

const NOW = new Date(2027, 2, 1, 18, 47).getTime(); // a Monday
const START = NOW - 47 * 60_000;
const DAY = 86_400_000;
const LONG = 'Podciąganie na drążku ze wspomaganiem gumą, szeroki nachwyt, jednostronnie';

/** `sets` and `before` (its best set of an earlier workout): [repetitions or seconds, load]. */
interface Ex {
  name: string;
  type?: 'weight' | 'assisted' | 'bodyweight' | 'time';
  planned?: number;
  sets: [number, number][];
  before?: [number, number];
}

const LAT: Ex = { name: 'Lat pulldown', sets: [[11, 40], [10, 40], [9, 40]], before: [10, 40] };
const DIP: Ex = { name: 'Assisted dip', type: 'assisted', sets: [[9, 25], [8, 25], [7, 25]] };
const PUSH: Ex = { name: 'Push-up', type: 'bodyweight', sets: [[13, 0], [12, 0]] };
const PLANK: Ex = { name: 'Plank', type: 'time', sets: [[52, 5], [45, 5]] };
const LUNGE: Ex = { name: 'Walking lunge', sets: [[13, 12], [12, 12], [11, 12], [11, 12]] };
const PRESS: Ex = { name: 'Wyciskanie hantli na ławce skośnej', sets: [[8, 14], [8, 14], [8, 14]], before: [8, 12] };
const SIX = [LAT, DIP, PUSH, PLANK, LUNGE, PRESS];
const noRecord = ({ before: _before, ...ex }: Ex): Ex => ex;
const withRecord = (ex: Ex): Ex => ({ ...ex, before: ex.type === 'assisted' ? [1, 40] : [1, ex.sets[0]![1]] });

/** A workout with these sets already saved, ended on its screen. A high phone has the edges of one with a notch. */
async function finish(page: Page, exercises: Ex[], { width = 390, height = 844, planName = 'Góra' } = {}) {
  await page.setViewportSize({ width, height });
  if (height > 800)
    await page.addInitScript(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('.app { padding-top: 59px !important } .summary-end { padding-bottom: 34px !important }');
      document.adoptedStyleSheets = [sheet];
    });
  await page.clock.install({ time: NOW });
  await page.goto('/');
  await page.locator('.tabbar').waitFor();
  const ids = exercises.map((_, i) => `e${i}`);
  const data = {
    exercises: exercises.map(({ name, type = 'weight' }, i) => ({ id: ids[i], name, type, unilateral: false, lower: 8, upper: 12, increment: 2.5, archived: false, createdAt: 1 })),
    plans: [{ id: 'p', name: planName, weekdays: [0], createdAt: 1, items: exercises.map((e, i) => ({ exerciseId: ids[i], sets: e.planned ?? e.sets.length, restSec: 90 })) }],
    sets: [
      ...exercises.flatMap(({ before }, i) =>
        before ? [{ id: `b${i}`, sessionId: 'old', exerciseId: ids[i], idx: 0, startedAt: START - 7 * DAY + i * 60_000, endedAt: START - 7 * DAY + i * 60_000 + 1, value: before[0], load: before[1], restBeforeSec: null }] : [],
      ),
      ...exercises.flatMap(({ sets }, i) =>
        sets.map(([value, load], idx) => {
          const at = START + (i * 6 + idx) * 60_000;
          return { id: `s${i}-${idx}`, sessionId: 'now', exerciseId: ids[i], idx, startedAt: at, endedAt: at + 38_000, value, load, restBeforeSec: idx ? 22 : null };
        }),
      ),
    ],
    sessions: [
      { id: 'old', planId: 'x', planName: 'X', inQueue: false, queueWeekday: null, status: 'done', startedAt: START - 7 * DAY, endedAt: START - 7 * DAY + 3_600_000, exercises: ids.map((exerciseId) => ({ exerciseId, plannedSets: 1, restSec: 90, target: { load: 10, value: 8 }, firstTime: false })) },
      {
        id: 'now', planId: 'p', planName, inQueue: true, queueWeekday: 0, status: 'active', startedAt: START, warmupStartedAt: START, warmupEndedAt: START, pauses: [],
        exercises: exercises.map((e, i) => ({ exerciseId: ids[i], plannedSets: e.planned ?? e.sets.length, restSec: 90, target: { load: 10, value: 8 }, firstTime: false })),
        live: { exIdx: 0, phase: 'rest', since: NOW - 1000, restSec: 90 },
      },
    ],
    settings: [{ key: 'lastExportAt', value: NOW }],
  };
  await page.evaluate(async (all) => {
    const open = indexedDB.open('gym-app');
    const db = await new Promise<IDBDatabase>((r) => (open.onsuccess = () => r(open.result)));
    const tx = db.transaction(Object.keys(all), 'readwrite');
    for (const [store, rows] of Object.entries(all)) for (const row of rows) tx.objectStore(store).put(row);
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  }, data);
  await page.reload();
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Zakończ trening' }).click();
  await page.getByRole('button', { name: 'Zakończ', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Trening zapisany' })).toBeVisible();
}

const records = (page: Page) => page.getByRole('region', { name: /^Now[ye] rekord/ });
const list = (page: Page) => page.getByRole('region', { name: 'Ćwiczenia' });
const cards = (page: Page) => list(page).locator('.swipe-cards > ul');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const downScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);

/** Nothing sticks out sideways; the buttons are in view and lie on nothing, once scrolled to the end. */
async function expectFits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const [content, end] = [(await page.locator('.summary-content').boundingBox())!, (await page.locator('.summary-end').boundingBox())!];
  expect(content.y + content.height).toBeLessThanOrEqual(end.y);
  for (const name of ['Gotowe', 'Usuń trening']) await expect(button(page, name)).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => window.scrollTo(0, 0));
}

test('time, sets, one best record of an exercise and the exercises; no bottom bar', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Two records in one exercise: only the better one
  await finish(page, [{ ...LAT, sets: [[11, 40], [8, 42.5], [7, 42.5]] }, DIP, PUSH, PLANK, LUNGE, PRESS]);
  const top = page.locator('.summary-card');
  await expect(top).toContainText('Góra');
  await expect(top).not.toContainText('Zakończony wcześniej');
  await expect(top.getByRole('listitem')).toHaveText(['47 minCzas', '17Serie']);
  await expect(records(page).getByRole('heading')).toHaveText('Nowe rekordy');
  await expect(records(page).getByRole('listitem')).toHaveText(['Lat pulldown8 × 42,5 kg', 'Wyciskanie hantli na ławce skośnej8 × 14 kg']);
  await expect(records(page).getByRole('button')).toHaveCount(0);
  await expect(list(page).getByRole('listitem').first()).toHaveText('Lat pulldown11 × 40 kg · 8, 7 × 42,5 kg');
  await expect(list(page).locator('.record')).toHaveCount(0);
  await expect(page.locator('.tabbar')).toHaveCount(0);

  const [done, remove] = [(await button(page, 'Gotowe').boundingBox())!, (await button(page, 'Usuń trening').boundingBox())!];
  expect([done.height, remove.height, remove.y - done.y - done.height].map(Math.round)).toEqual([60, 48, 20]);

  // More exercises than fit: swiped sideways, nothing scrolls down
  await expect(cards(page)).toHaveCount(2);
  await expect(cards(page).first().getByRole('listitem')).toHaveCount(3);
  expect(await downScroll(page)).toBeLessThanOrEqual(0);
  await list(page).locator('.swipe-cards').evaluate((e) => (e.scrollLeft = e.scrollWidth));
  await expect(list(page).getByRole('img', { name: 'Karta 2 z 2' })).toBeVisible();

  await button(page, 'Gotowe').click();
  await expect(page.locator('.start-card')).toContainText('Trening zrobiony');
  await expect(page.locator('.tabbar')).toBeVisible();
  expect(errors).toEqual([]);
});

test('without records there is no card of them; all six exercises on one card', async ({ page }) => {
  await finish(page, SIX.map(noRecord));
  await expect(records(page)).toHaveCount(0);
  await expect(page.getByText(/rekord/i)).toHaveCount(0);
  await expect(cards(page)).toHaveCount(1);
  await expect(list(page).getByRole('img')).toHaveCount(0);
  expect(await downScroll(page)).toBeLessThanOrEqual(0);
});

test('ended early: a line of its own, sets out of those planned; a left out exercise can get its sets', async ({ page }) => {
  await finish(page, [LAT, { ...DIP, planned: 3, sets: [[9, 25]] }, { ...PUSH, planned: 11, sets: [] }]);
  await expect(page.locator('.summary-early')).toHaveText('Zakończony wcześniej');
  await expect(page.locator('.summary-facts li').last()).toHaveText('4 z 17Serie');
  await expect(records(page).getByRole('heading')).toHaveText('Nowy rekord');
  await list(page).getByRole('button', { name: 'Push-up, pominięte: dodaj serie' }).click();
  const window = page.getByRole('dialog', { name: 'Push-up' });
  while ((await window.getByRole('button', { name: /^Usuń serię/ }).count()) > 1) await window.getByRole('button', { name: /^Usuń serię/ }).last().click();
  await window.getByLabel('Powtórzenia').fill('12');
  await window.getByRole('button', { name: 'Zapisz' }).click();
  await window.getByRole('button', { name: 'Zamknij' }).click();
  await expect(page.locator('.summary-facts li').last()).toHaveText('5 z 17Serie');
  await expect(list(page).getByRole('listitem').last()).toHaveText('Push-up12 powt.');
});

test('the window of an exercise is that of „Historia treningu”, without „?”; a correction changes results and records at once', async ({ page }) => {
  await finish(page, SIX);
  await list(page).getByRole('button', { name: /^Lat pulldown/ }).click();
  const window = page.getByRole('dialog', { name: 'Lat pulldown' });
  await expect(window.getByRole('listitem').first()).toHaveText('111 × 40 kgrekordseria 0:38');
  await expect(window.getByRole('button', { name: 'Szczegóły ćwiczenia' })).toHaveCount(0);
  await window.getByRole('button', { name: 'Edytuj' }).click();
  const first = window.getByRole('group', { name: 'Seria 1' });
  await first.getByLabel('Powtórzenia').fill('8');
  await window.getByRole('button', { name: 'Zapisz' }).click();
  await window.getByRole('button', { name: 'Zamknij' }).click();
  await expect(records(page).getByRole('listitem')).toHaveText(['Wyciskanie hantli na ławce skośnej8 × 14 kg']);
  await expect(list(page).getByRole('listitem').first()).toHaveText('Lat pulldown8, 10, 9 × 40 kg');
  await expect(cards(page).first().getByRole('listitem')).toHaveCount(4); // more room without that record
});

test('„Usuń trening” asks as in „Historia treningu”, then goes back to „Dziś”', async ({ page }) => {
  await finish(page, SIX);
  await button(page, 'Usuń trening').click();
  const question = page.getByRole('alertdialog', { name: 'Usunąć trening „Góra”?' });
  await expect(question).toContainText(/Trening z\s1 marca zniknie razem z\swynikami \(17\sserii\)\./);
  await expect(question.locator('strong')).toHaveText('Tej operacji nie da się cofnąć!');
  await question.getByRole('button', { name: 'Anuluj' }).click();
  await expect(question).toHaveCount(0);
  await button(page, 'Usuń trening').click();
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(page.locator('.start-card')).toContainText('Plan Góra');
  await expect(page.locator('.tabbar')).toBeVisible();
});

test('many records: four in view, more are swiped; fewer exercises on a card, and nothing scrolls down', async ({ page }) => {
  // The fullest there can be: seven records with long names, ended early
  const many = [...SIX, { ...LAT, name: LONG }].map((e, i) => withRecord({ ...e, name: i % 2 ? e.name : LONG }));
  await finish(page, [...many, { ...PUSH, name: 'Rozciąganie', planned: 3, sets: [] }], { planName: 'Plecy i barki z naprawdę bardzo długą nazwą' });
  const rows = records(page).locator('.swipe-cards > ul');
  await expect(rows).toHaveCount(2);
  await expect(rows.first().getByRole('listitem')).toHaveCount(4);
  await expect(records(page).getByRole('img', { name: 'Karta 1 z 2' })).toBeVisible();
  await expect(cards(page).first().getByRole('listitem')).toHaveCount(2);
  expect(await downScroll(page)).toBeLessThanOrEqual(0);
  await expectFits(page);
});

test('four records are all in view, without dots', async ({ page }) => {
  await finish(page, SIX.map((e, i) => (i < 4 ? withRecord(e) : noRecord(e))));
  await expect(records(page).getByRole('listitem')).toHaveCount(4);
  await expect(records(page).getByRole('img')).toHaveCount(0);
  expect(await downScroll(page)).toBeLessThanOrEqual(0);
  await expectFits(page);
});

for (const [width, height] of [[375, 667], [320, 568]] as const)
  test(`${width}×${height}: long names are not cut off sideways, at least two exercises, the buttons in view`, async ({ page }) => {
    await finish(page, SIX.map((e, i) => withRecord({ ...e, name: i % 2 ? e.name : LONG })), { width, height });
    await expect(cards(page).first().getByRole('listitem')).toHaveCount(2);
    await expectFits(page);
  });
