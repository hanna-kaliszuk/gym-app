import { expect, test, type Page } from '@playwright/test';

/** The left and right edges of the main screens, to the pixel (docs/ui-guidelines.md, „Alignment”). */

const MONDAY = new Date(2027, 2, 1, 12); // the tile of today is at the edge of the week
const PAGE = 16; // from the edge of the screen to a card, a heading, a note
const CARD = PAGE + 16; // to what is in a card
const WINDOW = PAGE + 20; // to what is in a window
const WINDOW_CARD = WINDOW + 16;

type Row = Record<string, unknown>;
const ago = (days: number) => MONDAY.getTime() - days * 86_400_000;
const isoDay = (days: number) => {
  const d = new Date(ago(days));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const exercise = (id: string, name: string, archived = false): Row => ({ id, name, type: 'weight', unilateral: false, lower: 8, upper: 12, increment: 2.5, archived, createdAt: 1, ...(archived && { archivedAt: ago(4) }) });

const DATA: Record<string, Row[]> = {
  exercises: [exercise('a', 'Przysiad'), exercise('b', 'Wykrok'), exercise('z', 'Martwy ciąg', true)],
  plans: [
    { id: 'p', name: 'Góra', weekdays: [0, 3], createdAt: 1, items: ['a', 'b'].map((exerciseId) => ({ exerciseId, sets: 3, restSec: 90 })) },
    { id: 'q', name: 'Dół', weekdays: [], createdAt: 2, items: [{ exerciseId: 'b', sets: 3, restSec: 90 }] },
    { id: 'r', name: 'Stary', weekdays: [], createdAt: 3, items: [{ exerciseId: 'b', sets: 3, restSec: 90 }], archived: true, archivedAt: ago(4) },
  ],
  activities: [{ id: 'y', name: 'Joga', weekdays: [0, 3], durationMin: 30, archived: false }],
  measurements: [[240, 60], [60, 71], [17, 77]].map(([days, value]) => ({ id: `m${days}`, metricId: 'thigh', date: isoDay(days!), value })),
  settings: [
    { key: 'lastExportAt', value: MONDAY.getTime() },
    { key: 'bodyGoal', value: { metricId: 'thigh', start: 60, target: 85, startDate: isoDay(240), endDate: isoDay(0) } },
  ],
};

async function start(page: Page) {
  await page.clock.install({ time: MONDAY });
  await page.goto('/');
  await page.locator('.tabbar').waitFor();
  await page.evaluate(async (all) => {
    const open = indexedDB.open('gym-app');
    const db = await new Promise<IDBDatabase>((r) => (open.onsuccess = () => r(open.result)));
    const tx = db.transaction(Object.keys(all), 'readwrite');
    for (const [store, rows] of Object.entries(all)) for (const row of rows) tx.objectStore(store).put(row);
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  }, DATA);
  await page.reload();
  await page.locator('.tabbar').waitFor();
}

/** Where the letters of a text begin; for what has no text, where its box does. */
const lefts = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((all) =>
    all.map((el) => {
      const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (n) => (n.textContent!.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP));
      const range = document.createRange();
      const first = texts.nextNode();
      if (first) range.selectNodeContents(first);
      return (first ? range : el).getBoundingClientRect().left;
    }),
  );
/** How far the box ends from the right edge of the screen. Boxes, not letters: these do not depend on the font. */
const rights = (page: Page, selector: string) => page.locator(selector).evaluateAll((all) => all.map((el) => document.documentElement.clientWidth - el.getBoundingClientRect().right));
const boxes = (page: Page, selector: string) => page.locator(selector).evaluateAll((all) => all.map((el) => el.getBoundingClientRect().left));

type Edges = { texts?: Record<string, number>; starts?: Record<string, number>; ends?: Record<string, number> };
async function expectEdges(page: Page, { texts = {}, starts = {}, ends = {} }: Edges) {
  for (const [measure, edges] of [[lefts, texts], [boxes, starts], [rights, ends]] as const)
    for (const [selector, at] of Object.entries(edges)) {
      await expect(page.locator(selector).first(), selector).toBeVisible();
      for (const found of await measure(page, selector)) expect(Math.abs(found - at), `${selector}: ${found}, not ${at}`).toBeLessThan(1);
    }
  // The page never moves sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}

const tab = (page: Page, name: string) => page.locator('.tabbar').getByRole('button', { name }).click();
const WIDTHS = [390, 320];

for (const width of WIDTHS)
  test(`„Dziś”, ${width} px: cards, texts and buttons end in one line`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await start(page);
    const cards = { '.reminders > button': PAGE, '.start-card': PAGE, '.today-list > .list': PAGE, '.goal-note': PAGE, '.tabbar': PAGE };
    await expectEdges(page, {
      texts: { '.topbar h1': PAGE, '.start-card': CARD, '.today-list .activity-name': CARD },
      starts: { ...cards, '.strip-day.today': PAGE },
      ends: { ...cards, '.start-card .btn': CARD },
    });
  });

for (const width of WIDTHS)
  test(`„Plany”, ${width} px: the week, a day, a plan and the window of an exercise`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await start(page);
    await tab(page, 'Plany');
    await expectEdges(page, {
      texts: { '.plan-week button': 40, '.all-plans .activity-name': 40 }, // further in: room for the dot of today
      starts: { '.plan-week': PAGE, '.all-plans': PAGE },
      ends: { '.plan-week': PAGE, '.all-plans': PAGE, '.plan-week .chevron': CARD, '.all-plans .chevron': CARD },
    });

    await page.locator('.plan-week button').nth(3).click();
    await expectEdges(page, { texts: { '.start-card': CARD, '.day-page .surface-list .activity-name': CARD }, ends: { '.start-card .chevron': CARD, '.day-page .surface-list .chevron': CARD } });

    await tab(page, 'Plany');
    await page.locator('.all-plans button').filter({ hasText: 'Góra' }).click();
    await expectEdges(page, {
      texts: { '.plan-time': CARD, '.plan-page h2': PAGE },
      ends: { '.plan-time .activity-time': CARD, '.plan-page .chevron': CARD },
    });
    await page.getByRole('button', { name: /Przysiad/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
    await expectEdges(page, {
      texts: { '.window h2': WINDOW, '.window .set-rows > *': WINDOW_CARD, '.window p': WINDOW },
      starts: { '.window .set-rows': WINDOW },
      ends: { '.window .set-rows': WINDOW, '.window .set-rows .chevron': WINDOW_CARD },
    });
  });

for (const width of WIDTHS)
  test(`„Ustawienia”, ${width} px: notes and errors start where the cards do`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await start(page);
    await tab(page, 'Ustawienia');
    await expectEdges(page, { texts: { '.link-list .activity-name': CARD }, ends: { '.link-list .chevron': CARD } });

    await page.getByRole('button', { name: /^Kopia zapasowa/ }).click();
    await page.locator('input[type=file]').first().setInputFiles({ name: 'kopia.zip', mimeType: 'application/zip', buffer: Buffer.from('x') });
    await expectEdges(page, { texts: { '.page-message': PAGE, '.page-note': PAGE, '.start-card': CARD }, starts: { '.start-card': PAGE }, ends: { '.start-card': PAGE } });

    await tab(page, 'Ustawienia');
    await page.getByRole('button', { name: /^Archiwum/ }).first().click();
    await page.getByRole('tab', { name: 'Ćwiczenia' }).click();
    // Next to the filter the icon of the order keeps its place, and does not go under it.
    const [order, filter] = [(await page.locator('.archive .sort').boundingBox())!, (await page.locator('.archive .round-add').boundingBox())!];
    expect(order.x + order.width).toBeLessThanOrEqual(filter.x);
    await expectEdges(page, { ends: { '.archive .round-add': PAGE } });
    await page.getByRole('button', { name: /^Martwy ciąg/ }).click();
    await expectEdges(page, { texts: { '.facts li': CARD }, starts: { '.facts': PAGE }, ends: { '.facts': PAGE } });
  });

for (const width of WIDTHS)
  test(`„Postępy”, ${width} px: nothing sticks out on any tab`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await start(page);
    await tab(page, 'Postępy');
    for (const name of ['Trening', 'Cel', 'Pomiary', 'Zdjęcia']) {
      await page.getByRole('tab', { name }).click();
      await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
      await expectEdges(page, { starts: { '.kinds': PAGE }, ends: { '.kinds': PAGE } });
    }
  });
