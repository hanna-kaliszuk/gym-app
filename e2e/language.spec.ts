import { expect, test, type Page } from '@playwright/test';

/* The language: the question of the first launch, and „Ustawienia” › „Wersja językowa”. */

const question = (page: Page) => page.getByRole('heading', { name: 'Choose your language' });

test.describe('first launch', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.describe('on an English phone', () => {
    test.use({ locale: 'en-US' });
    test('English is the first answer, and the app is in English from then on', async ({ page }) => {
      await page.goto('/');
      await expect(question(page)).toBeVisible();
      await expect(page.getByRole('button')).toHaveText(['English', 'Polski']);
      await page.getByRole('button', { name: 'English' }).click();
      await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
      await expect(question(page)).toHaveCount(0);
    });
  });

  test.describe('on a Polish phone', () => {
    test.use({ locale: 'pl-PL' });
    test('Polish is the first answer', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('button')).toHaveText(['Polski', 'English']);
      await page.getByRole('button', { name: 'Polski' }).click();
      await expect(page.getByRole('heading', { name: 'Dziś' })).toBeVisible();
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Dziś' })).toBeVisible();
    });
  });

  test('an app already in use does not ask, and stays in Polish', async ({ page }) => {
    await page.goto('/');
    await expect(question(page)).toBeVisible();
    await page.evaluate(async () => {
      const open = indexedDB.open('gym-app');
      const db = await new Promise<IDBDatabase>((r) => (open.onsuccess = () => r(open.result)));
      const tx = db.transaction('plans', 'readwrite');
      tx.objectStore('plans').put({ id: 'p', name: 'Góra', weekdays: [], items: [], createdAt: 1 });
      await new Promise((r) => (tx.oncomplete = r));
      db.close();
    });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Dziś' })).toBeVisible();
    await expect(question(page)).toHaveCount(0);
  });
});

test('the language is changed in Ustawienia, there and back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: 'Wersja językowa Polski' }).click();
  const window = page.getByRole('dialog', { name: 'Wersja językowa' });
  await expect(window.getByRole('radio', { checked: true })).toHaveText('Polski');
  await window.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Language English' }).click();
  await page.getByRole('dialog', { name: 'Language' }).getByRole('radio', { name: 'Polski' }).click();
  await expect(page.getByRole('heading', { name: 'Dziś' })).toBeVisible();
});
