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
  await expect(page.locator('.heat .weekday')).toHaveCount(7); // the last five weeks, as in a calendar
  await expect(page.locator('.heat .square')).toHaveCount(5 * 7);
  await expect(page.locator('.ex-chart')).toContainText('Plank');
  await expect(page.locator('.ex-chart')).toContainText('Wykres pojawi się po dwóch treningach.');
});
