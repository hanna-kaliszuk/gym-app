import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(new URL('../tests/fixtures/example-plan.md', import.meta.url));

test('Ustawienia › Wykresy: periods and exercise are kept and shown in Postępy', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  const tab = (name: string) => page.locator('.tabbar').getByRole('button', { name }).click();
  await tab('Postępy');
  await expect(page.locator('.heat')).toBeVisible();
  await expect(page.locator('.ex-chart')).toHaveCount(0); // nothing done, nothing chosen

  await tab('Ustawienia');
  await page.getByRole('button', { name: 'Wykresy', exact: true }).click(); // only the name, as at „Ćwiczenia”
  const list = page.getByRole('radiogroup', { name: 'Ćwiczenie' }).getByRole('radio');
  const calendar = page.getByRole('radiogroup', { name: 'Okres kalendarza' });
  const period = page.getByRole('radiogroup', { name: 'Okres wykresu' });
  await expect(calendar.getByRole('radio', { name: '3 mies.' })).toBeChecked();
  await calendar.getByRole('radio', { name: 'Miesiąc' }).click();
  await expect(period.getByRole('radio', { name: '3 mies.' })).toBeChecked();
  await period.getByRole('radio', { name: '6 mies.' }).click();
  await expect(period.getByRole('radio', { name: '6 mies.' })).toBeChecked();

  // The exercise is chosen in a window: the list goes on on the next cards, a search starts from the first one
  const chosen = page.locator('.setting-row button');
  await expect(chosen).toHaveText('nie wybrano');
  await page.locator('.setting-row .caps').click(); // only the value and its arrow open the list
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await chosen.click();
  const cards = page.locator('.swipe-cards');
  await expect(cards.locator('ul').first().locator('li')).toHaveCount(5);
  await expect(list.first()).toContainText('jeszcze bez treningów');
  await cards.evaluate((e) => (e.scrollLeft = e.scrollWidth));
  await expect(page.locator('.dots')).toHaveAccessibleName(/^Karta ([2-9]) z \1$/);
  await page.getByLabel('Szukaj ćwiczenia').fill('zzz');
  await expect(page.getByText('Nie ma takich ćwiczeń.')).toBeVisible();
  await page.getByLabel('Szukaj ćwiczenia').fill('plank');
  await expect(list).toHaveCount(1);
  await list.click();
  await expect(page.getByRole('dialog')).toHaveCount(0); // chosen and closed
  await expect(chosen).toHaveText('Plank');
  await chosen.click();
  await expect(list.and(page.locator('[aria-checked=true]'))).toContainText('Plank');
  await expect(list.and(page.locator('[aria-checked=true]'))).toBeInViewport(); // opens on its card
  await page.getByRole('button', { name: 'Zamknij' }).click();

  await page.getByRole('button', { name: '‹ Ustawienia' }).click();
  await page.reload();
  await tab('Postępy');
  await expect(page.locator('.heat .weekday')).toHaveCount(7); // laid out as in a calendar
  const now = new Date();
  await expect(page.locator('.heat .square')).toHaveCount(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate());
  await expect(page.locator('.ex-chart')).toContainText('Plank');
  await expect(page.locator('.ex-chart')).toContainText('Wykres pojawi się po dwóch treningach.');
});

test('the month in „Treningi” has the shape of the month, and nothing under it moves', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 4, 18));
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Zacznij trening' })).toBeVisible(); // saved
  await page.evaluate(async () => {
    const wait = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))));
    const db = await wait(indexedDB.open('gym-app'));
    const tx = db.transaction(['exercises', 'sessions', 'sets', 'settings'], 'readwrite');
    const lat = ((await wait(tx.objectStore('exercises').getAll())) as { id: string; name: string }[]).find((e) => e.name === 'Lat pulldown')!.id;
    // Every Friday from 4 December to 14 May
    for (let i = 0; i < 24; i++) {
      const at = new Date(2026, 11, 4 + 7 * i, 18).getTime();
      tx.objectStore('sessions').put({ id: `w${i}`, planId: null, planName: 'Góra', inQueue: false, queueWeekday: null, status: 'done', exercises: [], startedAt: at, endedAt: at + 3_600_000 });
      tx.objectStore('sets').put({ id: `s${i}`, sessionId: `w${i}`, exerciseId: lat, idx: 0, startedAt: at, endedAt: at, load: 40 + i, value: 8, restBeforeSec: null });
    }
    await new Promise((ok, no) => ((tx.oncomplete = ok), (tx.onerror = no)));
    db.close();
  });
  const tab = (name: string) => page.locator('.tabbar').getByRole('button', { name }).click();
  await tab('Ustawienia');
  await page.getByRole('button', { name: 'Wykresy', exact: true }).click();
  const month = page.getByRole('radiogroup', { name: 'Okres kalendarza' }).getByRole('radio', { name: 'Miesiąc' });
  await month.click();
  await expect(month).toBeChecked();

  for (const size of [{ width: 390, height: 844 }, { width: 390, height: 750 }, { width: 375, height: 667 }]) {
    await page.setViewportSize(size);
    const tops: number[] = [];
    for (const { now, name, days, done, blank, weeks } of [
      { now: new Date(2027, 0, 20, 18), name: 'styczeń', days: 31, done: 3, blank: 4, weeks: 5 }, // from a Friday
      { now: new Date(2027, 1, 1, 18), name: 'luty', days: 28, done: 0, blank: 0, weeks: 4 }, // from a Monday
      { now: new Date(2027, 4, 20, 18), name: 'maj', days: 31, done: 2, blank: 5, weeks: 6 }, // from a Saturday
    ]) {
      await page.clock.setFixedTime(now);
      await page.reload();
      await tab('Postępy');
      const card = page.getByRole('button', { name: `Treningi, ${name}: otwórz kalendarz` });
      await expect(card.locator('.when')).toHaveText(name);
      await expect(card.locator('.square')).toHaveCount(days);
      await expect(card.locator('.square.ahead')).toHaveCount(days - now.getDate());
      await expect(card.locator('.square.cal-workout')).toHaveCount(done);
      // The 1st is under its weekday, and the last day is in the last week
      const first = (await card.locator('.square').first().boundingBox())!;
      const under = (await card.locator('.weekday').nth(blank).boundingBox())!;
      expect(Math.abs(first.x - under.x)).toBeLessThan(1);
      const last = (await card.locator('.square').last().boundingBox())!;
      expect(Math.round((last.y - first.y) / (first.height + 4))).toBe(weeks - 1);
      await expect(page.locator('.ex-chart .small-chart svg')).toBeVisible();
      tops.push((await page.locator('.goal-tiles').boundingBox())!.y);
      expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);
    }
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(1);
  }
});
