import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

/* „Archiwum” in Ustawienia: tabs, search, and the pages of archived things. */

const fixture = fileURLToPath(new URL('../tests/fixtures/example-plan.md', import.meta.url));

/** Imports the example plan, then archives what is named and adds two workouts and a ticked activity. */
async function openArchive(page: Page, archived: { plans?: string[]; exercises?: string[]; activities?: string[] }) {
  await page.clock.setFixedTime(new Date(2026, 11, 28, 18, 0, 0)); // Monday, a training day: „Dziś” offers a workout
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Zacznij trening' })).toBeVisible(); // saved
  await page.evaluate(async (names) => {
    type Row = { id: string; name: string; items: { exerciseId: string }[] };
    const wait = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))));
    const db = await wait(indexedDB.open('gym-app'));
    const tx = db.transaction(['plans', 'exercises', 'activities', 'sessions', 'sets', 'activityChecks'], 'readwrite');
    const all = (store: string): Promise<Row[]> => wait(tx.objectStore(store).getAll());
    const [plans, exercises, activities] = [await all('plans'), await all('exercises'), await all('activities')];
    for (const p of plans) if (names.plans?.includes(p.name)) tx.objectStore('plans').put({ ...p, archived: true });
    for (const e of exercises) if (names.exercises?.includes(e.name)) tx.objectStore('exercises').put({ ...e, archived: true, ...(e.name === 'Plank' && { archivedAt: new Date(2026, 10, 20).getTime() }) });
    for (const a of activities) if (names.activities?.includes(a.name)) tx.objectStore('activities').put({ ...a, archived: true, inArchive: true });

    const lat = exercises.find((e) => e.name === 'Lat pulldown')!.id;
    const gora = plans.find((p) => p.name === 'Góra')!.id;
    const workout = (id: string, day: number, loads: [number, number][]) => {
      const startedAt = new Date(2026, 10, day, 18).getTime();
      const own = { planId: gora, planName: 'Góra', inQueue: false, queueWeekday: null, status: 'done', exercises: [] };
      tx.objectStore('sessions').put({ id, ...own, startedAt, endedAt: startedAt + 3_600_000 });
      loads.forEach(([load, value], idx) =>
        tx.objectStore('sets').put({ id: `${id}-${idx}`, sessionId: id, exerciseId: lat, idx, startedAt, endedAt: startedAt + idx * 1000, load, value, restBeforeSec: null }),
      );
    };
    workout('w1', 3, [[45, 8]]);
    workout('w2', 10, [[40, 11], [40, 10], [42.5, 8]]); // prettier-ignore
    tx.objectStore('activityChecks').put({ activityId: activities.find((a) => a.name === 'Yoga')!.id, date: '2026-11-07', checkedAt: 0 });
    await new Promise((ok, no) => ((tx.oncomplete = ok), (tx.onerror = no)));
    db.close();
  }, archived);
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: 'Archiwum', exact: true }).click();
}

const chosen = (page: Page) => page.getByRole('tab', { selected: true });
const tab = (page: Page, name: string) => page.getByRole('tab', { name });
const rows = (page: Page) => page.getByRole('tabpanel').getByRole('listitem');
const facts = (page: Page) => page.locator('.facts li');

test('the archive opens on the first tab with something; search and filter work in the open tab', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openArchive(page, { plans: ['Góra', 'Extra'], exercises: ['Lat pulldown', 'Plank', 'Push-up'], activities: ['Yoga'] });
  await expect(chosen(page)).toHaveText('Plany');
  await expect(rows(page)).toHaveText([/^Extra/, /^Góra/]);

  // A plan is found by its exercises, and says which; the text stays when the tab changes
  const search = page.getByRole('searchbox');
  await search.fill('LAT');
  await expect(rows(page)).toHaveText([/^Góra.*ma: Lat pulldown/]);
  await expect(rows(page).locator('b')).toHaveText('Lat');
  await tab(page, 'Ćwiczenia').click();
  await expect(search).toHaveValue('LAT');
  await expect(rows(page)).toHaveText([/^Lat pulldown/]);
  const filter = page.getByLabel('Typ ćwiczeń');
  await filter.selectOption('Czas');
  await expect(page.getByRole('tabpanel')).toHaveText('Nic nie pasuje do „LAT” w typie „Czas”.Spróbuj zmienić filtry.');
  await page.getByRole('button', { name: 'Wyczyść' }).click();
  await expect(search).toBeFocused();
  await expect(rows(page)).toHaveText([/^Plank/]);
  await filter.selectOption('Wspomaganie i powtórzenia');
  await expect(page.getByRole('tabpanel')).toHaveText('Nie ma ćwiczeń w typie „Wspomaganie i powtórzenia”.Spróbuj zmienić filtry.');

  // The type is only for exercises
  await tab(page, 'Aktywności').click();
  await expect(filter).toHaveCount(0);
  await expect(rows(page)).toHaveText([/^Yoga/]);
  await search.fill('zzz');
  await expect(page.getByRole('tabpanel')).toHaveText('Nic nie pasuje do „zzz”.');
  expect(errors).toEqual([]);
});

test('an archived exercise shows its record and last sets, and comes back only to the list', async ({ page }) => {
  await openArchive(page, { exercises: ['Lat pulldown', 'Plank'] });
  await expect(chosen(page)).toHaveText('Ćwiczenia');
  await expect(page.getByRole('searchbox')).toBeVisible();
  await expect(page.getByLabel('Typ ćwiczeń')).toHaveCount(1);
  await tab(page, 'Plany').click();
  await expect(page.getByRole('tabpanel')).toHaveText('Brak planów w archiwum.');
  await expect(page.getByRole('searchbox')).toHaveCount(0); // nothing to search
  await tab(page, 'Ćwiczenia').click();

  await rows(page).filter({ hasText: 'Plank' }).getByRole('button').click();
  await expect(facts(page)).toHaveText(['Liczba treningów 0', 'Typ Czas', 'Limity 40–60 s · skok 2,5 kg']);
  await page.getByRole('button', { name: '‹ Archiwum' }).click();

  await rows(page).filter({ hasText: 'Lat pulldown' }).getByRole('button').click();
  await expect(page.locator('.topbar h1')).toHaveText('Lat pulldown');
  await expect(page.locator('.record-card')).toHaveText('Rekord8 × 45 kg3 lis 2026');
  await expect(facts(page)).toHaveText([
    'Ostatni trening 10 lis 2026',
    'Ostatnie serie 11, 10 × 40 kg · 8 × 42,5 kg',
    'Liczba treningów 2',
    'Typ Ciężar i powtórzenia',
    'Limity 8–12 powt. · skok 2,5 kg',
  ]);

  const question = page.getByRole('alertdialog');
  await page.getByRole('button', { name: 'Przywróć' }).click();
  await expect(question).toContainText('Lat pulldown wróci jedynie do listy ćwiczeń. Jeżeli chcesz dodać je do jakiegoś planu, musisz zrobić to ręcznie.');
  await question.getByRole('button', { name: 'Anuluj' }).click();
  await expect(facts(page)).toHaveCount(5);
  await page.getByRole('button', { name: 'Przywróć' }).click();
  await question.getByRole('button', { name: 'Przywróć' }).click();
  await expect(chosen(page)).toHaveText('Ćwiczenia');
  await expect(rows(page)).toHaveText([/^Plank/]);
});

test('every tab has its own order, kept after closing the app', async ({ page }) => {
  await openArchive(page, { plans: ['Góra', 'Dół', 'Extra'], exercises: ['Lat pulldown', 'Plank'], activities: ['Yoga', 'Bieganie'] });
  const sort = page.getByLabel(/^Kolejność w zakładce/);
  await expect(rows(page)).toHaveText([/^Dół/, /^Extra/, /^Góra/]);
  await sort.selectOption({ label: 'Dni: od poniedziałku' });
  await expect(rows(page)).toHaveText([/^GóraPn/, /^DółPt/, /^Extrabez\sdnia/]);
  await sort.selectOption({ label: 'Czas: od najdłuższego' });
  await expect(rows(page)).toHaveText([/^Góraok\.\s60\smin/, /^Dółbrak\sczasu/, /^Extrabrak\sczasu/]);

  await tab(page, 'Ćwiczenia').click();
  await expect(sort.locator('option')).toHaveText(['Nazwa: od A do Z', 'Nazwa: od Z do A', 'Ostatnio robione', 'Ostatnio zarchiwizowane']); // no days, no time
  await sort.selectOption({ label: 'Ostatnio robione' });
  await expect(rows(page)).toHaveText([/^Lat pulldownostatnio 10 lis 2026/, /^Plankjeszcze ani razu/]);
  await sort.selectOption({ label: 'Ostatnio zarchiwizowane' });
  await expect(rows(page)).toHaveText([/^Plankw archiwum od 20 lis 2026/, /^Lat pulldownbrak daty/]);
  await sort.selectOption({ label: 'Nazwa: od Z do A' });
  await expect(rows(page)).toHaveText([/^Plank/, /^Lat pulldown/]);
  await tab(page, 'Aktywności').click();
  await expect(rows(page)).toHaveText([/^Bieganie/, /^Yoga/]);
  await sort.selectOption({ label: 'Ostatnio robione' });
  await expect(rows(page)).toHaveText([/^Yogaostatnio 7 lis 2026/, /^Bieganiejeszcze ani razu/]);
  await sort.selectOption({ label: 'Czas: od najkrótszego' });
  await expect(rows(page)).toHaveText([/^Yoga30\smin/, /^Bieganiebrak\sczasu/]);

  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: 'Archiwum', exact: true }).click();
  await expect(rows(page)).toHaveText([/^Góra/, /^Dół/, /^Extra/]);
  await tab(page, 'Ćwiczenia').click();
  await expect(rows(page)).toHaveText([/^Plank/, /^Lat pulldown/]);
});

test('a row swiped to the left can be restored, after the same question', async ({ page }) => {
  await openArchive(page, { plans: ['Góra'], exercises: ['Lat pulldown', 'Plank'], activities: ['Yoga'] });
  const question = page.getByRole('alertdialog');
  const swipe = async (name: string) => {
    const box = (await rows(page).filter({ hasText: name }).boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 250, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 100, y, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator('.swipe-under.ready')).toHaveText('Przywróć'); // the only button
    await expect(question).toHaveCount(0);
    await page.locator('.swipe-act').click();
  };

  await tab(page, 'Ćwiczenia').click();
  await swipe('Lat pulldown');
  await expect(question).toContainText('Lat pulldown wróci jedynie do listy ćwiczeń.');
  await question.getByRole('button', { name: 'Anuluj' }).click();
  await expect(page.locator('.swipe-under')).toHaveCount(0);
  await swipe('Lat pulldown');
  await question.getByRole('button', { name: 'Przywróć' }).click();
  await expect(rows(page)).toHaveText([/^Plank/]);

  await tab(page, 'Plany').click();
  await swipe('Góra');
  await expect(question).toContainText('Góra wróci na listę planów i na swoje dni: Pn.');
  await question.getByRole('button', { name: 'Przywróć' }).click();
  await expect(page.getByRole('tabpanel')).toHaveText('Brak planów w archiwum.');
  await tab(page, 'Aktywności').click();
  await swipe('Yoga');
  await expect(question).toContainText('Yoga wróci na swoje dni: Wt, So.');
  await question.getByRole('button', { name: 'Przywróć' }).click();
  await expect(page.getByRole('tabpanel')).toHaveText('Brak aktywności w archiwum.');
});

test('archived plans and activities have their pages too; the empty archive is on the middle tab', async ({ page }) => {
  await openArchive(page, { plans: ['Góra'], activities: ['Yoga'] });
  const question = page.getByRole('alertdialog');
  await rows(page).getByRole('button').click();
  await expect(page.locator('.topbar h1')).toHaveText('Plan Góra');
  await expect(facts(page)).toHaveText(['Dni Pn', 'Ostatni trening 10 lis 2026', 'Liczba treningów 2']);
  await expect(page.locator('.still li')).toHaveText([/^Lat pulldown3 × 8–12 · przerwa 1:30/, /^Assisted dip/, /^Push-up/]);
  await page.getByRole('button', { name: 'Przywróć' }).click();
  await expect(question).toContainText('Góra wróci na listę planów i na swoje dni: Pn.');
  await question.getByRole('button', { name: 'Przywróć' }).click();
  await expect(chosen(page)).toHaveText('Plany');
  await expect(page.getByRole('tabpanel')).toHaveText('Brak planów w archiwum.');

  await tab(page, 'Aktywności').click();
  await rows(page).getByRole('button').click();
  await expect(facts(page)).toHaveText(['Dni Wt, So', 'Czas 30 min', 'Ostatnio zrobiona 7 lis 2026', 'Zrobiona 1 raz']);
  await page.getByRole('button', { name: 'Usuń' }).click();
  await expect(question).toContainText('Yoga zniknie na zawsze');
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(page.getByRole('heading', { name: 'Archiwum jest puste' })).toBeVisible();
  await expect(chosen(page)).toHaveText('Ćwiczenia');
});
