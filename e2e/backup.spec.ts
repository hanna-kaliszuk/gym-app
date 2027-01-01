import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(new URL('../tests/fixtures/example-plan.md', import.meta.url));

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const tab = (page: Page, name: string) => page.locator('.tabbar').getByRole('button', { name }).click();

/** Use the download path (the iPhone share sheet can't be driven in a test browser). */
const noShareSheet = (page: Page) =>
  page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }));

async function makeJpeg(page: Page, color: string): Promise<Buffer> {
  const b64 = await page.evaluate((color) => {
    const c = document.createElement('canvas');
    c.width = 300;
    c.height = 400;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 300, 400);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  }, color);
  return Buffer.from(b64, 'base64');
}

test('export → wiped app → import restores workouts, measurements and photos (spec §13)', async ({ page, browser }) => {
  const errors = watchErrors(page);
  await noShareSheet(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) });
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();

  // A workout with one set
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await page.getByRole('button', { name: 'Koniec rozgrzewki' }).click();
  await page.getByRole('button', { name: 'Start serii' }).click();
  await page.getByRole('button', { name: 'Koniec serii' }).click();
  await page.locator('dialog .load-box input').fill('40');
  await page.getByRole('button', { name: 'Zapisz serię' }).click();
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Zakończ trening' }).click();
  await page.getByRole('button', { name: 'Zakończ', exact: true }).click();
  await page.getByRole('button', { name: 'Gotowe' }).click();

  // A measurement and a photo
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Pomiary' }).click();
  await page.getByRole('button', { name: 'Dodaj pierwszy pomiar' }).click();
  await page.getByLabel('Waga ciała (kg)').fill('62,4');
  await page.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Zdjęcia' }).click();
  await page.getByRole('button', { name: /^Dodaj (pierwsze )?zdjęcia$/ }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Przód: dodaj zdjęcie' }).click()]);
  await chooser.setFiles({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: await makeJpeg(page, '#a55') });
  await page.getByRole('button', { name: 'Gotowe' }).click();
  await page.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Dark theme is part of the backup too
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: 'Włącz ciemny motyw' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  // Export
  await page.getByRole('button', { name: /^Kopia zapasowa/ }).click();
  const backup = page.locator('.settings');
  await expect(backup).toContainText('Nie masz jeszcze kopii');
  const [download] = await Promise.all([page.waitForEvent('download'), backup.getByRole('button', { name: 'Eksportuj kopię' }).click()]);
  expect(download.suggestedFilename()).toBe('trening-kopia-2027-01-04.zip');
  const file = await download.path();
  // The card with the new date says that it is done.
  await expect(backup.getByRole('heading', { name: 'Ostatnia kopia' })).toBeVisible();
  await expect(backup).toContainText('4 stycznia 2027');

  // "Wiped" app: a completely new browser profile with empty storage
  const fresh = await browser.newContext();
  const p2 = await fresh.newPage();
  const errors2 = watchErrors(p2);
  await p2.clock.install({ time: new Date(2027, 0, 4, 19, 0, 0) });
  await p2.goto('/');
  await expect(p2.getByText('Zacznij od planu')).toBeVisible();
  await p2.getByRole('button', { name: 'Ustawienia' }).click();
  await p2.getByRole('button', { name: /^Kopia zapasowa/ }).click();
  const backup2 = p2.locator('.settings');

  // A wrong file is refused and nothing changes
  await backup2.locator('input[type=file]').setInputFiles({ name: 'x.zip', mimeType: 'application/zip', buffer: Buffer.from('nope') });
  await expect(backup2.getByText(/nie jest plik kopii/)).toBeVisible();

  await backup2.locator('input[type=file]').setInputFiles({ name: 'kopia.zip', mimeType: 'application/zip', buffer: readFileSync(file) });
  const confirm = p2.getByRole('alertdialog', { name: 'Potwierdź przywrócenie' });
  await expect(confirm).toContainText('1 trening, 1 seria, 3 plany, 7 ćwiczeń, 1 pomiar, 1 zdjęcie');
  await expect(confirm).toContainText('zostaną zastąpione');
  // "Anuluj" closes the window and changes nothing
  await confirm.getByRole('button', { name: 'Anuluj' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(p2.locator('html')).not.toHaveAttribute('data-theme', 'dark');
  await expect(backup2).toContainText('Nie masz jeszcze kopii');
  await backup2.locator('input[type=file]').setInputFiles({ name: 'kopia.zip', mimeType: 'application/zip', buffer: readFileSync(file) });
  await expect(confirm).toContainText('Tej operacji nie da się cofnąć!');
  await confirm.getByRole('button', { name: 'Zastąp moje dane' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(backup2.getByText('Przywrócono dane z kopii.')).toBeVisible();
  await expect(p2.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(p2.getByRole('button', { name: 'Włącz jasny motyw' })).toBeVisible();

  // Everything is back: workout, record history, measurement, photo
  await tab(p2, 'Dziś');
  await expect(p2.locator('.goal-head')).toContainText('1 z 2');
  await tab(p2, 'Postępy');
  await p2.getByRole('button', { name: 'Treningi: otwórz kalendarz' }).click();
  await p2.locator('.month-day.cal-workout').click();
  await expect(p2.locator('.day-rows li', { hasText: 'Góra' })).toContainText('1 seria'); // workout history
  await p2.getByRole('button', { name: 'Zamknij' }).click();
  await expect(p2.getByRole('button', { name: 'Lat pulldown: ostatnio 40 kg' })).toBeVisible();
  await p2.getByRole('tab', { name: 'Pomiary' }).click();
  await expect(p2.locator('.measure-rows b')).toHaveText('62,4kg');
  await p2.getByRole('tab', { name: 'Zdjęcia' }).click();
  const thumb = p2.locator('.photo-frame img');
  await expect(thumb).toHaveCount(1);
  await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);

  expect(errors).toEqual([]);
  expect(errors2).toEqual([]);
  await fresh.close();
});

test('all data can be deleted, only after typing the phrase', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Włącz ciemny motyw' }).click();

  const open = async () => {
    await page.getByRole('button', { name: 'Ustawienia', exact: true }).click();
    await page.getByRole('button', { name: 'Wyzeruj dane' }).click();
  };
  const field = page.getByLabel('Potwierdzenie');
  const confirm = page.getByRole('button', { name: 'Wyzeruj dane' });

  // Nothing, a part of it, or something else is not enough; a paste does nothing
  await open();
  await expect(page.locator('.topbar h1')).toHaveText('Wyzeruj dane');
  await expect(page.locator('.reset-card')).toContainText('Tej operacji nie da się cofnąć!');
  await expect(confirm).toBeDisabled();
  await field.fill('chcewyzerowac');
  await expect(confirm).toBeDisabled();
  await field.fill('ChceWyzerowacWszystkieDane');
  await expect(confirm).toBeDisabled();
  const hint = page.getByText('Tekst się nie zgadza.');
  await expect(hint).toBeVisible();
  await field.fill('chcewyzerowac');
  await expect(hint).toHaveCount(0); // not finished yet is not a mistake
  await expect(page.locator('.reset-card')).toContainText('Nie masz jeszcze kopii.');
  for (const other of ['chce wyzerowac wszystkie dane', 'chcewyzerowacwszystkiedane ']) {
    await field.fill(other);
    await expect(confirm).toBeDisabled();
  }
  await field.fill('');
  const pasteAllowed = await field.evaluate((e) => e.dispatchEvent(new Event('paste', { bubbles: true, cancelable: true })));
  expect(pasteAllowed).toBe(false);

  // With the keyboard open, the field and the button are above it, one over the other
  const keyboardTop = 330;
  await field.focus();
  await page.evaluate((top) => {
    Object.defineProperty(visualViewport!, 'height', { get: () => top, configurable: true });
    visualViewport!.dispatchEvent(new Event('resize'));
  }, keyboardTop);
  await expect(page.locator('.tabbar')).toBeHidden();
  await expect
    .poll(async () => {
      const [f, h, b] = [await field.boundingBox(), await page.locator('.reset-hint').boundingBox(), await confirm.boundingBox()];
      return f!.y >= 0 && h!.y + h!.height <= b!.y && b!.y + b!.height <= keyboardTop;
    })
    .toBe(true);
  await page.evaluate(() => {
    delete (visualViewport as { height?: number }).height;
    visualViewport!.dispatchEvent(new Event('resize'));
  });
  await expect(page.locator('.tabbar')).toBeVisible();

  // The advice to make a backup leads there
  await page.locator('.reset-card').getByRole('button', { name: 'Kopia zapasowa' }).click();
  await expect(page.locator('.topbar h1')).toHaveText('Kopia zapasowa');
  await page.getByRole('button', { name: '‹ Ustawienia' }).click();
  await open();

  // Left without confirming: the data stays, and the phrase has to be typed again
  await field.pressSequentially('chcewyzerowacwszystkiedane');
  await expect(confirm).toBeEnabled();
  await page.getByRole('button', { name: '‹ Ustawienia' }).click();
  await page.getByRole('button', { name: 'Ćwiczenia', exact: true }).click();
  await expect(page.locator('.swipe-row')).toHaveCount(7);
  await open();
  await expect(field).toHaveValue('');

  // Confirmed: the app is as on the first launch, also after opening it again
  await field.pressSequentially('chcewyzerowacwszystkiedane');
  await confirm.click();
  const info = page.getByRole('dialog', { name: 'Dane zostały usunięte pomyślnie' });
  await expect(info).toBeVisible();
  await info.getByRole('button', { name: 'Zamknij' }).click();
  await expect(info).toHaveCount(0);
  await expect(page.getByText('Zacznij od planu')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.getByText('Zacznij od planu')).toBeVisible();
  await expect(info).toHaveCount(0);
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: 'Ćwiczenia', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Brak ćwiczeń' })).toBeVisible();
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Pomiary' }).click();
  await page.getByRole('button', { name: 'Dodaj pierwszy pomiar' }).click();
  await expect(page.getByLabel('Waga ciała (kg)')).toBeVisible(); // built in, not user data

  expect(errors).toEqual([]);
});

test('backup reminder after 30 days without an export', async ({ page }) => {
  await noShareSheet(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) });
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await page.getByRole('button', { name: /Zacznij trening/ }).click();
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Zakończ trening' }).click();
  await page.getByRole('button', { name: 'Zakończ', exact: true }).click();
  await page.getByRole('button', { name: 'Gotowe' }).click();
  await expect(page.getByText(/Nie masz jeszcze kopii zapasowej/)).toHaveCount(0); // data is new

  // Set the date directly: fastForward() beyond 2^31 ms (~24.8 days) overflows Playwright's
  // fake timers and stalls the page — a test-tool limit, not an app issue.
  await page.clock.setSystemTime(new Date(2027, 1, 9, 18, 0, 0)); // Tuesday: there is an activity too
  await page.reload();
  await expect(page.getByText(/Nie masz jeszcze kopii zapasowej/)).toBeVisible();
  // Even with the reminder and an activity everything fits without scrolling (iPhone 13 without
  // the status bar and the home indicator).
  await page.setViewportSize({ width: 390, height: 763 });
  await expect(page.getByRole('button', { name: /Yoga/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: /Nie masz jeszcze kopii zapasowej/ }).click();
  await expect(page.getByRole('heading', { name: 'Kopia zapasowa' })).toBeVisible(); // straight to it

  // A backup, and again more than 30 days
  await expect(page.getByRole('heading', { name: 'Nie masz jeszcze kopii' })).toBeVisible();
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Eksportuj kopię' }).click()]);
  await expect(page.getByRole('heading', { name: 'Ostatnia kopia' })).toBeVisible();
  await page.clock.setSystemTime(new Date(2027, 2, 20, 18, 0, 0));
  await page.reload();
  await tab(page, 'Ustawienia');
  await page.getByRole('button', { name: /^Kopia zapasowa/ }).click();
  await expect(page.getByRole('heading', { name: 'Kopia starsza niż 30 dni' })).toBeVisible();
  await expect(page.locator('.settings')).toContainText('Ostatnia kopia: 9 lutego 2027');
});

test('closing the share sheet does not count as a backup', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', { value: () => Promise.reject(new DOMException('', 'AbortError')), configurable: true });
  });
  await page.goto('/');
  await tab(page, 'Ustawienia');
  await page.getByRole('button', { name: /^Kopia zapasowa/ }).click();
  await page.getByRole('button', { name: 'Eksportuj kopię' }).click();
  await expect(page.getByText('Anulowano. Kopia nie została zapisana.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Nie masz jeszcze kopii' })).toBeVisible();
});

test('importing a plan again warns that its exercise list is replaced', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await expect(page.getByText(/Zastąpi ćwiczenia w planach/)).toHaveCount(0); // only new plans
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await expect(page.locator('.start-card')).toBeVisible();
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await expect(page.getByRole('button', { name: 'Archiwum', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Plan z pliku/ })).toHaveCount(0);
  // In Plany, under the plus; the window closes and the phone asks for a file
  await page.getByRole('button', { name: 'Plany' }).click();
  await page.getByRole('button', { name: 'Dodaj plan', exact: true }).click();
  const asked = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Z pliku .md' }).click();
  await asked;
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const preview = page.getByRole('dialog', { name: 'Podgląd importu' });
  const md = (name: string, text: string) => ({ name, mimeType: 'text/markdown', buffer: Buffer.from(text) });

  // A file with errors: they are listed with their lines, nothing can be imported
  await page.locator('input[type=file]').setInputFiles(md('zly.md', 'To nie jest plan'));
  const errors = page.getByRole('alertdialog', { name: 'Błędy w pliku' });
  await expect(errors).toContainText('Wiersz 1');
  await expect(errors).toContainText('Nie znaleziono tabeli planów ani aktywności');
  await expect(page.getByRole('button', { name: 'Importuj', exact: true })).toHaveCount(0);
  await errors.getByRole('button', { name: 'Zamknij' }).click();
  await expect(errors).toHaveCount(0);

  await page.locator('input[type=file]').setInputFiles(fixture);
  await expect(preview).toContainText('Zastąpi ćwiczenia w planach: Góra, Dół, Extra.');
  await expect(preview).toContainText('Ręczne zmiany w nich przepadną.');
  // "Anuluj" changes nothing
  await preview.getByRole('button', { name: 'Anuluj' }).click();
  await expect(preview).toHaveCount(0);
  await expect(page.getByText('Zaimportowano.')).toHaveCount(0);
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await expect(page.getByText('Zaimportowano.')).toBeVisible();
});

test('works offline after the first visit (airplane mode)', async ({ page, context }) => {
  const errors = watchErrors(page);
  await page.clock.setFixedTime(new Date(2026, 11, 28, 18, 0, 0)); // Monday, a training day: „Dziś” offers a workout
  await page.goto('/');
  await expect(page.getByText('Zacznij od planu')).toBeVisible();
  // The service worker has cached the app and controls the page.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  });
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  // Import saved. The card without any plan is a .start-card too: waiting for that one is not enough.
  await expect(page.getByRole('button', { name: 'Zacznij trening' })).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Zacznij trening' })).toBeVisible();
  await page.getByRole('button', { name: 'Wybierz trening' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Zacznij trening' }).click();
  await expect(page.locator('.ex-name')).toHaveText('Rozgrzewka');

  // The icons and manifest are available offline too.
  const ok = await page.evaluate(async () =>
    Promise.all(['./manifest.webmanifest', './icon-180.png'].map((u) => fetch(u).then((r) => r.ok))),
  );
  expect(ok).toEqual([true, true]);
  await context.setOffline(false);
  expect(errors).toEqual([]);
});
