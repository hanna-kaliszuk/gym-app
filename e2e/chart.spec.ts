import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(new URL('../tests/fixtures/example-plan.md', import.meta.url));

test('Ustawienia › Wykres ćwiczenia: period and exercise are kept and shown in Postępy', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  const tab = (name: string) => page.locator('.tabbar').getByRole('button', { name }).click();
  await tab('Postępy');
  await expect(page.locator('.heat')).toBeVisible();
  await expect(page.locator('.ex-chart')).toHaveCount(0); // nothing done, nothing chosen

  await tab('Ustawienia');
  await expect(page.getByRole('button', { name: /Wykres ćwiczenia/ })).toContainText('nie wybrano ćwiczenia');
  await page.getByRole('button', { name: /Wykres ćwiczenia/ }).click();
  const list = page.getByRole('radiogroup', { name: 'Ćwiczenie' }).getByRole('radio');
  await expect(page.getByRole('radio', { name: '3 mies.' })).toBeChecked();
  await expect(list.and(page.locator('[aria-checked=true]'))).toHaveCount(0);
  await page.getByRole('radio', { name: '6 mies.' }).click();
  await expect(page.getByRole('radio', { name: '6 mies.' })).toBeChecked();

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
  await expect(page.getByRole('button', { name: /Wykres ćwiczenia/ })).toContainText('Plank, 6 mies.');
  await page.reload();
  await tab('Postępy');
  await expect(page.locator('.ex-chart')).toContainText('Plank');
  await expect(page.locator('.ex-chart')).toContainText('Wykres pojawi się po dwóch treningach.');
});
