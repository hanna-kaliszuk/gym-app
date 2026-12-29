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
  await expect(list.and(page.locator('[aria-checked=true]'))).toHaveCount(0);
  await period.getByRole('radio', { name: '6 mies.' }).click();
  await expect(period.getByRole('radio', { name: '6 mies.' })).toBeChecked();

  // The list goes on on the next cards; a search starts from the first one
  const cards = page.locator('.swipe-cards');
  expect(await cards.locator('ul').count()).toBeGreaterThan(1);
  await cards.evaluate((e) => (e.scrollLeft = e.scrollWidth));
  await expect(page.locator('.dots')).toHaveAccessibleName(/^Karta ([2-9]) z \1$/);

  // Search and the filter of types work together
  await page.getByLabel('Szukaj ćwiczenia').fill('plank');
  await expect(list).toHaveCount(1);
  await page.getByLabel('Typ ćwiczeń').selectOption({ label: 'Ciężar i powtórzenia' });
  await expect(page.getByText('Nie ma takich ćwiczeń.')).toBeVisible();
  await page.getByLabel('Typ ćwiczeń').selectOption('');
  await list.click();
  await expect(list).toBeChecked();
  await page.getByLabel('Szukaj ćwiczenia').fill('');
  await expect(list.first()).toBeChecked(); // the chosen one goes first
  await expect(list.first()).toContainText('Plank');

  await page.getByRole('button', { name: '‹ Ustawienia' }).click();
  await page.reload();
  await tab('Postępy');
  await expect(page.locator('.heat .weekday')).toHaveCount(7); // the last five weeks, as in a calendar
  await expect(page.locator('.heat .square')).toHaveCount(5 * 7);
  await expect(page.locator('.ex-chart')).toContainText('Plank');
  await expect(page.locator('.ex-chart')).toContainText('Wykres pojawi się po dwóch treningach.');
});
