import { expect, test, type Page } from '@playwright/test';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

/*
 * A real update, end to end: the app is served from its own temporary copy of the build (so the
 * shared test server is never touched), then a "newer version" is published there.
 */
const dist = fileURLToPath(new URL('../dist', import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};

/** A private copy of the build on its own server; `stale` serves a different start page. */
async function publish() {
  const dir = mkdtempSync(join(tmpdir(), 'gym-update-'));
  cpSync(dist, dir, { recursive: true });
  mkdirSync(join(dir, 'other-app'));
  writeFileSync(join(dir, 'other-app', 'sw.js'), '/* another app */');
  const site = { dir, base: '', stale: null as string | null, close: () => {} };
  const server: Server = createServer((req, res) => {
    const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0]!)).replace(/^(\.\.[/\\])+/, '');
    const file = join(dir, path.endsWith('/') ? `${path}index.html` : path);
    try {
      const body = site.stale !== null && file.endsWith('index.html') ? site.stale : readFileSync(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const addr = server.address();
  site.base = `http://localhost:${typeof addr === 'object' && addr ? addr.port : 0}/`;
  site.close = () => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  };
  return site;
}

let site: Awaited<ReturnType<typeof publish>>;
test.beforeEach(async () => {
  site = await publish();
});
test.afterEach(() => site?.close());

async function openInstalled(page: Page) {
  await page.goto(site.base);
  await page.getByRole('button', { name: 'Polski' }).click();
  await expect(page.getByText('Zacznij od planu')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  });
}

/** Publishes a "new version": changed service worker + version info with a change list. */
function publishNewVersion(dir: string) {
  const sw = readFileSync(join(dir, 'sw.js'), 'utf8').replace(/const CACHE = 'gym-app-[^']+'/, "const CACHE = 'gym-app-test-new'");
  writeFileSync(join(dir, 'sw.js'), sw);
  const info = JSON.parse(readFileSync(join(dir, 'version.json'), 'utf8'));
  info.changelog.unshift({ version: '9999-01-01.1', date: '9999-01-01', changes: ['Testowa nowa funkcja'] });
  info.version = '9999-01-01.1';
  writeFileSync(join(dir, 'version.json'), JSON.stringify(info));
}

/** The phone downloads the new version in the background; it is ready and waiting afterwards. */
const downloadUpdate = (page: Page) =>
  page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    await reg.update();
    while (!reg.waiting) await new Promise((r) => setTimeout(r, 50));
  });

const cacheNames = (page: Page) => page.evaluate(async () => (await caches.keys()).join(',')).catch(() => 'reloading');

test('"Sprawdź aktualizacje": latest → new version with its changes → update; offline message', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openInstalled(page);

  await page.getByRole('button', { name: 'Ustawienia' }).click();
  const card = page.locator('.settings');
  await page.getByRole('button', { name: /^Aktualizacje/ }).click();
  await card.getByRole('button', { name: 'Sprawdź aktualizacje' }).click();
  await expect(card.getByText('Aktualna wersja')).toBeVisible();

  publishNewVersion(site.dir);

  await card.getByRole('button', { name: 'Sprawdź aktualizacje' }).click();
  await expect(card.getByText('Dostępna nowa wersja')).toBeVisible();
  await expect(card.getByText('Testowa nowa funkcja')).toBeVisible();
  await expect(card.getByText('Twoje dane zostają')).toBeVisible();
  // The app reloads on the new version (its new cache exists, the old one is gone).
  await Promise.all([
    page.waitForEvent('load'),
    card.getByRole('button', { name: 'Zaktualizuj' }).click(),
  ]);
  await expect
    .poll(() => cacheNames(page), { timeout: 15_000 })
    .toBe('gym-app-test-new');
  await expect(page.getByRole('heading', { name: 'Dziś' })).toBeVisible();

  // Offline: a clear message, the app keeps working.
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: /^Aktualizacje/ }).click();
  await context.setOffline(true);
  await card.getByRole('button', { name: 'Sprawdź aktualizacje' }).click();
  await expect(card.getByText('Brak internetu')).toBeVisible();
  await context.setOffline(false);
  expect(errors).toEqual([]);
});

test('an update downloaded in the background is offered at once, also offline', async ({ page, context }) => {
  await openInstalled(page);
  publishNewVersion(site.dir);
  await downloadUpdate(page);

  // „Później” leaves a mark at Ustawienia.
  const question = page.getByRole('alertdialog', { name: 'Dostępna nowa wersja aplikacji' });
  await question.getByRole('button', { name: 'Później' }).click();
  await expect(question).toHaveCount(0);
  await page.getByRole('button', { name: 'Ustawienia, dostępna nowa wersja' }).click();
  await expect(question).toHaveCount(0);
  const row = page.getByRole('button', { name: /^Aktualizacje/ });
  await expect(row).toContainText('dostępna nowa wersja');
  await expect(row.locator('.update-mark')).toBeVisible(); // the same mark as in the bottom bar
  await row.click();
  const card = page.locator('.settings');
  await expect(card.getByRole('button', { name: 'Zaktualizuj' })).toBeEnabled();
  await expect(card.getByText('Testowa nowa funkcja')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Sprawdź aktualizacje' })).toHaveCount(0);

  await page.getByRole('button', { name: '‹ Ustawienia' }).click();
  await context.setOffline(true);
  await row.click();
  await expect(card.getByRole('button', { name: 'Zaktualizuj' })).toBeEnabled();
  await expect(card.getByText('Brak internetu')).toHaveCount(0);
  await context.setOffline(false);
});

test('the window about a new version waits for other windows and for the end of a workout, then updates', async ({ page }) => {
  await openInstalled(page);
  await page.locator('input[type=file]').setInputFiles(fileURLToPath(new URL('../tests/fixtures/example-plan.md', import.meta.url)));
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  const question = page.getByRole('alertdialog', { name: 'Dostępna nowa wersja aplikacji' });

  await page.getByRole('button', { name: 'Wybierz trening' }).click();
  publishNewVersion(site.dir);
  await downloadUpdate(page);
  await page.waitForTimeout(500);
  await expect(question).toHaveCount(0);

  await page.getByRole('radio', { name: 'Góra' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Zacznij trening' }).click();
  await expect(page.locator('.ex-name')).toHaveText('Rozgrzewka');
  await page.waitForTimeout(500);
  await expect(question).toHaveCount(0);
  await page.reload(); // an unfinished workout is opened again, still without the window
  await expect(page.locator('.ex-name')).toHaveText('Rozgrzewka');
  await page.waitForTimeout(500);
  await expect(question).toHaveCount(0);

  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Odrzuć trening' }).click();
  await page.getByRole('button', { name: 'Odrzuć', exact: true }).click();
  await expect(question.getByRole('heading')).toHaveText('Dostępna nowa wersja aplikacji!');
  await Promise.all([page.waitForEvent('load'), question.getByRole('button', { name: 'Zaktualizuj' }).click()]);
  await expect.poll(() => cacheNames(page), { timeout: 15_000 }).toBe('gym-app-test-new');
  await expect(page.getByRole('heading', { name: 'Dziś', exact: true })).toBeVisible();
  await expect(question).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ustawienia', exact: true })).toBeVisible();
});

test('a half-published update (old start page) is refused — the app keeps working, then updates', async ({ page }) => {
  await openInstalled(page);
  const before = await cacheNames(page);
  const oldStart = readFileSync(join(site.dir, 'index.html'), 'utf8');

  // New version on the server, but the start page served is still the old one — whose script
  // is not part of the new version (as when a phone or the server still has the old page).
  publishNewVersion(site.dir);
  const entry = oldStart.match(/assets\/(index-[^"]+\.js)/)![1]!;
  const sw = readFileSync(join(site.dir, 'sw.js'), 'utf8').replace(`"./assets/${entry}"`, '"./assets/index-next.js"');
  writeFileSync(join(site.dir, 'sw.js'), sw);
  cpSync(join(site.dir, 'assets', entry), join(site.dir, 'assets', 'index-next.js'));
  site.stale = oldStart;

  await page.getByRole('button', { name: 'Ustawienia' }).click();
  const card = page.locator('.settings');
  await page.getByRole('button', { name: /^Aktualizacje/ }).click();
  await card.getByRole('button', { name: 'Sprawdź aktualizacje' }).click();
  await expect(card.getByText(/Nowa wersja jest właśnie publikowana/)).toBeVisible();
  expect(await cacheNames(page)).toBe(before); // nothing replaced
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dziś' })).toBeVisible(); // still works

  // Publishing finishes (the new start page) → the update goes through.
  site.stale = oldStart.replace(`assets/${entry}`, 'assets/index-next.js');
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: /^Aktualizacje/ }).click();
  // After the reload the browser also looks for a new version by itself. When it is first, the
  // page already offers it and this button is gone.
  await card.getByRole('button', { name: 'Sprawdź aktualizacje' }).click({ timeout: 5000 }).catch(() => {});
  await expect(card.getByText('Dostępna nowa wersja')).toBeVisible();
  await Promise.all([page.waitForEvent('load'), card.getByRole('button', { name: 'Zaktualizuj' }).click()]);
  await expect.poll(() => cacheNames(page), { timeout: 15_000 }).toBe('gym-app-test-new');
  await expect(page.getByRole('heading', { name: 'Dziś' })).toBeVisible();
});

test('repair: a phone left blank by the old update bug fixes itself on opening, data kept', async ({ page }) => {
  await openInstalled(page);
  await page.evaluate(
    () =>
      new Promise<void>((ok) => {
        const r = indexedDB.open('gym-app');
        r.onsuccess = () => {
          const tx = r.result.transaction('settings', 'readwrite');
          tx.objectStore('settings').put({ key: 'test-marker', value: 42 });
          tx.oncomplete = () => (r.result.close(), ok());
        };
      }),
  );
  // Another app on the same address (as on GitHub Pages) must be left alone.
  await page.evaluate(() => navigator.serviceWorker.register('./other-app/sw.js', { scope: './other-app/' }));
  // The broken state: the offline copy's start page asks for an earlier version's script.
  await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys())[0]!);
    const page = new URL('./index.html', location.href).href;
    const html = (await (await cache.match(page))!.text()).replace(/assets\/index-[^"]+\.js/, 'assets/index-DauCr6ql.js');
    await cache.put(page, new Response(html, { headers: { 'Content-Type': 'text/html' } }));
  });

  await page.goto(site.base);
  await expect(page.getByRole('heading', { name: 'Dziś' })).toBeVisible({ timeout: 15_000 });
  expect(page.url()).toContain('odswiezone=');
  const marker = await page.evaluate(
    () =>
      new Promise((ok) => {
        const r = indexedDB.open('gym-app');
        r.onsuccess = () => {
          const g = r.result.transaction('settings').objectStore('settings').get('test-marker');
          g.onsuccess = () => ok(g.result?.value);
        };
      }),
  );
  expect(marker).toBe(42);
  const scopes = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => r.scope));
  expect(scopes).toContain(new URL('other-app/', site.base).href);
  // A fresh, working offline copy again
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => cacheNames(page), { timeout: 15_000 }).toMatch(/^gym-app-[0-9a-f]{12}$/);
});
