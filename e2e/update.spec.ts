import { expect, test } from '@playwright/test';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

let dir: string;
let server: Server;
let base: string;

test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'gym-update-'));
  cpSync(dist, dir, { recursive: true });
  server = createServer((req, res) => {
    const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0]!)).replace(/^(\.\.[/\\])+/, '');
    const file = join(dir, path.endsWith('/') ? `${path}index.html` : path);
    try {
      const body = readFileSync(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const addr = server.address();
  base = `http://localhost:${typeof addr === 'object' && addr ? addr.port : 0}/`;
});

test.afterAll(() => {
  server?.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

test('"Sprawdź aktualizacje": latest → new version with its changes → update; offline message', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await expect(page.getByText('Zacznij od planu')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  });

  await page.getByRole('button', { name: 'Ustawienia' }).click();
  const card = page.locator('.card', { hasText: 'Aktualizacje' });
  await card.getByRole('button', { name: 'Sprawdź aktualizacje' }).click();
  await expect(card.getByText('Masz najnowszą wersję.')).toBeVisible();

  // Publish a "new version": a changed service worker + version info with a change list.
  const sw = readFileSync(join(dir, 'sw.js'), 'utf8').replace(/const CACHE = 'gym-app-[^']+'/, "const CACHE = 'gym-app-test-new'");
  writeFileSync(join(dir, 'sw.js'), sw);
  const info = JSON.parse(readFileSync(join(dir, 'version.json'), 'utf8'));
  info.changelog.unshift({ version: '9999-01-01.1', date: '9999-01-01', changes: ['Testowa nowa funkcja'] });
  info.version = '9999-01-01.1';
  writeFileSync(join(dir, 'version.json'), JSON.stringify(info));

  await card.getByRole('button', { name: 'Sprawdź aktualizacje' }).click();
  await expect(card.getByText('Dostępna nowa wersja.')).toBeVisible();
  await expect(card.getByText('Testowa nowa funkcja')).toBeVisible();
  await expect(card.getByText('Twoje dane zostają')).toBeVisible();
  // The app reloads on the new version (its new cache exists, the old one is gone).
  await Promise.all([
    page.waitForEvent('load'),
    card.getByRole('button', { name: 'Zaktualizuj teraz' }).click(),
  ]);
  await expect
    .poll(() => page.evaluate(async () => (await caches.keys()).join(',')).catch(() => 'reloading'), { timeout: 15_000 })
    .toBe('gym-app-test-new');
  await expect(page.getByRole('heading', { name: 'Trening' })).toBeVisible();

  // Offline: a clear message, the app keeps working.
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await context.setOffline(true);
  await card.getByRole('button', { name: 'Sprawdź aktualizacje' }).click();
  await expect(card.getByText(/Brak połączenia z internetem/)).toBeVisible();
  await context.setOffline(false);
  expect(errors).toEqual([]);
});
