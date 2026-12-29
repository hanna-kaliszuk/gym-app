import { expect, test, type Page } from '@playwright/test';

const tab = (page: Page, name: string) => page.locator('.tabbar').getByRole('button', { name }).click();

async function start(page: Page, day = new Date(2026, 11, 29, 12)) {
  await page.clock.install({ time: day });
  await page.goto('/');
}

/** Written down in „Postępy” › „Ciało”. */
async function measure(page: Page, date: string, values: Record<string, string>) {
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Ciało' }).click();
  const form = page.locator('.card', { hasText: 'Dodaj pomiary' });
  await form.locator('input[type=date]').fill(date);
  for (const [name, value] of Object.entries(values)) await form.getByLabel(name).fill(value);
  await form.getByRole('button', { name: 'Zapisz pomiary' }).click();
  await expect(form.getByText('Zapisano')).toBeVisible();
}

async function openPage(page: Page, part?: 'Przypomnienia') {
  await tab(page, 'Ustawienia');
  await page.getByRole('button', { name: 'Cel i przypomnienia', exact: true }).click();
  if (part) await page.getByRole('tab', { name: part }).click();
}

test('reminders: the next day counts from the last measurement, how often is kept', async ({ page }) => {
  await start(page);
  await openPage(page, 'Przypomnienia');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cel i przypomnienia');
  const measurements = page.locator('.reminder', { hasText: 'Następny pomiar' });
  const photos = page.locator('.reminder', { hasText: 'Następne zdjęcia' });
  await expect(measurements).toContainText('jeszcze bez pomiarów');
  await expect(photos).toContainText('jeszcze bez zdjęć');
  await expect(photos.getByRole('radio', { name: 'Co 4 tyg.' })).toBeChecked();

  await measure(page, '2026-12-21', { Udo: '68' });
  await openPage(page, 'Przypomnienia');
  await expect(measurements.getByRole('radio', { name: 'Co 2 tyg.' })).toBeChecked();
  await expect(measurements.locator('.next')).toHaveText('4 styczniaza 6 dni');
  await measurements.getByRole('radio', { name: 'Co tydz.' }).click();
  await expect(measurements.locator('.next')).toHaveText('teraz1 dzień po terminie');
  await photos.getByRole('radio', { name: 'Nigdy' }).click();
  await expect(photos.locator('.next')).toHaveText('bez przypomnień');

  await page.reload();
  await openPage(page, 'Przypomnienia');
  await expect(measurements.getByRole('radio', { name: 'Co tydz.' })).toBeChecked();
  await expect(photos.getByRole('radio', { name: 'Nigdy' })).toBeChecked();
});
