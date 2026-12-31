import { expect, test, type Locator, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(new URL('../tests/fixtures/example-plan.md', import.meta.url));

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const title = (page: Page) => page.locator('.topbar h1');
const items = (page: Page) => page.locator('.plan-page li:has(.item-no)');

/** The pencil next to the title. */
async function rename(page: Page, name: string) {
  await page.getByRole('button', { name: 'Zmień nazwę' }).click();
  await page.getByRole('dialog').getByLabel('Nazwa').fill(name);
  await page.getByRole('dialog').getByLabel('Nazwa').press('Enter');
}

const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name });

/** From the week through the page of its day. */
async function openPlan(page: Page, name: string) {
  await page.locator('.plan-week').getByRole('button', { name }).click();
  await page.locator('.day-plans').getByRole('button', { name }).click();
}

async function newExercise(page: Page, o: { name: string; type?: string; lower: string; upper: string; inc?: string }) {
  await page.getByRole('button', { name: 'Nowe ćwiczenie' }).click();
  await page.getByLabel('Nazwa').fill(o.name);
  if (o.type) await page.getByRole('radio', { name: o.type, exact: true }).click();
  await page.getByLabel(/Dolny limit/).fill(o.lower);
  await page.getByLabel(/Górny limit/).fill(o.upper);
  if (o.inc) await page.getByLabel('Skok (kg)').fill(o.inc);
  await page.getByRole('button', { name: 'Dodaj ćwiczenie' }).click();
}

/** From the window with its name and days to „Zapisz plan”, with one exercise: a new one, or `known`. */
async function finishPlan(page: Page, exercise: string, known = false) {
  await page.getByRole('dialog').getByRole('button', { name: 'Dalej' }).click();
  await expect(title(page)).toHaveText('Ćwiczenia');
  if (known) await page.locator('.pick-list').getByRole('button', { name: exercise }).click();
  else await newExercise(page, { name: exercise, lower: '8', upper: '12' });
  await page.getByRole('button', { name: 'Dalej: 1 ćwiczenie' }).click();
  await page.getByRole('button', { name: 'Zapisz plan' }).click();
  await expect(page.getByText('Plan zapisany')).toBeVisible();
}

test('the first plan can be made from „Dziś”, and the way back is there', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');

  // The card is in the middle between the title and the bar
  const [head, card, bar] = await Promise.all(
    ['.topbar', '.first-plan', '.tabbar'].map(async (s) => {
      const b = (await page.locator(s).boundingBox())!;
      return { top: b.y, bottom: b.y + b.height };
    }),
  );
  expect(Math.abs(card!.top - head!.bottom - (bar!.top - card!.bottom))).toBeLessThan(30);

  await page.getByRole('button', { name: 'Stwórz własny plan' }).click();
  await page.getByRole('button', { name: 'Anuluj' }).click();
  await expect(page.getByText('Zacznij od planu')).toBeVisible();
  await page.getByRole('button', { name: 'Stwórz własny plan' }).click();
  await page.getByLabel('Nazwa').fill('Góra');
  await page.getByRole('button', { name: 'poniedziałek' }).click();
  await finishPlan(page, 'Push-up');
  await expect(title(page)).toHaveText('Dziś');
  await expect(page.getByText('Zacznij od planu')).toHaveCount(0);
  await expect(page.getByText('Plan zapisany')).toHaveCount(0, { timeout: 6000 }); // goes away by itself
  await tab(page, 'Plany').click();
  await expect(page.getByRole('button', { name: /Poniedziałek.*Góra/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('build a plan by hand, reorder, workout follows the order and locks it', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) }); // Monday
  await page.goto('/');

  // New plan
  await tab(page, 'Plany').click();
  await page.getByRole('button', { name: 'Dodaj plan', exact: true }).click();
  await page.getByRole('button', { name: 'Nowy plan' }).click();
  await page.getByLabel('Nazwa').fill('Push');
  await page.getByRole('button', { name: 'Dalej' }).click();

  // No exercises at all: the only way is a new one, which is chosen at once
  const nav = page.getByRole('navigation');
  const main = page.locator('.summary-end button');
  await expect(nav).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Nie masz jeszcze ćwiczeń' })).toBeVisible();
  await expect(main).toBeDisabled();
  await newExercise(page, { name: 'Cable fly', lower: '8', upper: '12', inc: '2,5' });
  await expect(page.getByRole('button', { name: 'Cable fly, 1. w planie' })).toBeVisible();
  await newExercise(page, { name: 'Plank', type: 'Czas', lower: '30', upper: '45', inc: '2' });
  await expect(main).toHaveText('Dalej: 2 ćwiczenia');

  // Validation: duplicate name and bad limits
  await page.getByRole('button', { name: 'Nowe ćwiczenie' }).click();
  await page.getByLabel('Nazwa').fill('cable FLY');
  await page.getByLabel(/Dolny limit/).fill('12');
  await page.getByLabel(/Górny limit/).fill('8');
  await page.getByRole('button', { name: 'Dodaj ćwiczenie' }).click();
  await expect(page.getByText('Ćwiczenie o tej nazwie już istnieje')).toBeVisible();
  await expect(page.getByText('Górny limit nie może być mniejszy od dolnego')).toBeVisible();
  await page.getByRole('button', { name: '‹ Ćwiczenia' }).click();
  await main.click();
  await expect(items(page)).toHaveText([/^1Cable fly3 × 8–12 · przerwa 1:30/, /^2Plank3 × 30–45\ss · przerwa 1:30/]);
  await main.click();
  await expect(title(page)).toHaveText('Plany');
  await expect(page.locator('.all-plans li')).toHaveText([/^Pushbez\sdnia/]);
  await page.locator('.all-plans').getByRole('button', { name: /Push/ }).click();

  // The page of the plan: name and days, saved together. A name already used is said in the window
  const save = page.getByRole('button', { name: 'Zapisz zmiany' });
  await expect(save).toHaveCount(0);
  await page.getByRole('button', { name: /^Dni treningowe/ }).click();
  await page.getByRole('button', { name: 'poniedziałek' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByRole('button', { name: /^Dni treningowe/ })).toContainText('Pn');
  await rename(page, 'Push day');
  await expect(title(page)).toHaveText('Plan Push day');
  await save.click();
  await expect(page.getByText('Zmiany zapisane')).toBeVisible();
  await expect(save).toHaveCount(0);
  await page.getByRole('button', { name: '‹ Plany' }).click();
  await expect(page.getByRole('button', { name: /Push day/ })).toHaveCount(2);
  await openPlan(page, 'Push day');
  await rename(page, 'Push');
  await expect(title(page)).toHaveText('Plan Push');

  // Reorder: with the arrow keys on a grip, then by dragging it; no other buttons meanwhile
  const dialog = page.getByRole('dialog');
  const names = items(page).locator('.activity-name');
  await page.getByRole('button', { name: 'Zmień kolejność' }).click();
  await expect(page.getByRole('button', { name: 'Usuń plan' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Dodaj ćwiczenie' })).toHaveCount(0);
  await page.getByRole('slider', { name: 'Plank: kolejność' }).press('ArrowUp');
  await expect(names).toHaveText([/^Plank/, /^Cable fly/]);
  const drag = async (name: string, by: number) => {
    const box = (await page.getByRole('slider', { name: `${name}: kolejność` }).boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + by, { steps: 6 });
    await page.mouse.up();
  };
  await drag('Plank', 20); // not past the middle of the next one
  await expect(names).toHaveText([/^Plank/, /^Cable fly/]);
  await drag('Plank', 60);
  await expect(names).toHaveText([/^Cable fly/, /^Plank/]);
  await drag('Plank', -60);
  await expect(names).toHaveText([/^Plank/, /^Cable fly/]);
  await page.getByRole('button', { name: 'Gotowe' }).click();
  await expect(page.getByRole('slider')).toHaveCount(0);
  await expect(names).toHaveText([/^Plank/, /^Cable fly/]);

  // Sets and rest, in the window of the exercise; „Anuluj” changes nothing
  const plank = page.getByRole('button', { name: /Plank/ });
  await plank.click();
  await dialog.getByRole('button', { name: 'Serie: więcej' }).click();
  await dialog.getByRole('button', { name: 'Anuluj' }).click();
  await expect(plank).toContainText('3 × 30–45');
  await plank.click();
  await expect(dialog).toContainText(/Limity30–45\ss · skok\s2\skg/);
  await expect(dialog).toContainText(/Następny cel: 30\ss\./);
  await dialog.getByRole('button', { name: 'Serie: mniej' }).click(); // 3 → 2
  // Two quick taps must both count: 90 → 75 → 60
  await dialog.getByRole('button', { name: 'Przerwa: mniej' }).click();
  await dialog.getByRole('button', { name: 'Przerwa: mniej' }).click();
  // The limits belong to the exercise: its page. What was set in the window is still there after it
  await dialog.getByRole('button', { name: /^Limity/ }).click();
  await expect(page.locator('.exercise-facts li').nth(2)).toHaveText(/^Zakres czasu30–45\ss$/);
  await page.getByRole('button', { name: '‹ Wróć' }).click();
  await expect(plank).toContainText(/2 × 30–45\ss · przerwa 1:00/);
  await save.click();
  await expect(save).toHaveCount(0);
  await page.reload(); // saved, not just shown (the app reopens on Trening)
  await tab(page, 'Plany').click();
  await openPlan(page, 'Push');
  await expect(plank).toContainText(/2 × 30–45\ss · przerwa 1:00/);

  // The week shows the plan at its day; back goes through the page of the day
  await page.getByRole('button', { name: '‹ Poniedziałek' }).click();
  await page.getByRole('button', { name: '‹ Tydzień' }).click();
  await expect(page.getByRole('button', { name: 'Poniedziałek, dziś: Push', exact: true })).toBeVisible();

  // Workout follows the new order; the plan can't be reordered meanwhile
  // (a workout has no way to the plans, so they are open in another tab of the browser)
  const other = await page.context().newPage();
  await other.goto('/');
  await tab(other, 'Plany').click();
  await openPlan(other, 'Push');
  await expect(other.getByRole('button', { name: 'Zmień kolejność' })).toBeEnabled();
  await tab(page, 'Dziś').click();
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await page.getByRole('button', { name: 'Koniec rozgrzewki' }).click();
  await expect(page.locator('.ex-name')).toHaveText('Plank');
  await expect(page.locator('.timer-label')).toHaveText('Przerwa · seria 1/2');

  await expect(other.getByText(/Kolejność zmienisz po jego zakończeniu/)).toBeVisible();
  await expect(other.getByRole('button', { name: 'Zmień kolejność' })).toBeDisabled();
  await expect(other.getByRole('button', { name: 'Usuń plan' })).toHaveCount(0);
  // From there the round button, or the start screen, leads to the workout
  await tab(other, 'Dziś').click();
  await expect(other.locator('.start-card')).toContainText('Trening w toku');
  await tab(other, 'Wróć do treningu').click();
  await expect(other.locator('.ex-name')).toHaveText('Plank');
  await other.close();

  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Odrzuć trening' }).click();
  await page.getByRole('button', { name: 'Odrzuć', exact: true }).click();

  // The library is in Ustawienia, not here. Archived there, an exercise leaves the plan
  await tab(page, 'Plany').click();
  await openPlan(page, 'Push');
  await expect(items(page)).toHaveCount(2);
  await expect(page.getByRole('tab')).toHaveCount(0);
  await tab(page, 'Ustawienia').click();
  await page.getByRole('button', { name: 'Ćwiczenia', exact: true }).click();
  await page.getByRole('button', { name: /^Cable fly/ }).click();
  await expect(page.locator('.exercise-facts li').last()).toHaveText('W planachPush');
  await page.getByRole('button', { name: 'Archiwizuj' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Cable fly zniknie z listy i z planów: Push.');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Archiwizuj' }).click();
  await expect(page.getByRole('button', { name: /^Plank/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Cable fly/ })).toHaveCount(0);
  await tab(page, 'Plany').click();
  await openPlan(page, 'Push');
  await expect(items(page)).toHaveCount(1);

  expect(errors).toEqual([]);
});

test('a new plan: several exercises in the order of tapping, sets, another order; nothing before „Zapisz plan”', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await tab(page, 'Plany').click();
  const dialog = page.getByRole('dialog');
  const question = page.getByRole('alertdialog');
  const main = page.locator('.summary-end button');
  const search = page.getByLabel('Szukaj ćwiczenia');
  const list = page.locator('.pick-list');
  const cross = page.getByRole('button', { name: 'Zamknij' });
  const start = async () => {
    await page.getByRole('button', { name: 'Dodaj plan', exact: true }).click();
    await dialog.getByRole('button', { name: 'Nowy plan' }).click();
  };
  const pick = async (name: string) => {
    await search.fill(name);
    await list.getByRole('button', { name }).click();
  };

  // Closed with nothing typed in, it does not ask
  await start();
  await dialog.getByRole('button', { name: 'Anuluj' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(question).toHaveCount(0);

  await start();
  await dialog.getByLabel('Nazwa').fill('Całe ciało');
  await dialog.getByRole('button', { name: 'Dalej' }).click();
  await expect(main).toBeDisabled();
  // Chosen ones stay while searching and filtering; one taken off, the next ones move up
  await pick('Plank');
  await pick('Lat pulldown');
  await pick('Push-up');
  await search.fill('');
  await expect(main).toHaveText('Dalej: 3 ćwiczenia');
  await page.getByRole('combobox', { name: 'Typ ćwiczeń' }).selectOption('Czas');
  await list.getByRole('button', { name: 'Plank, 1. w planie' }).click();
  await expect(main).toHaveText('Dalej: 2 ćwiczenia');
  await list.getByRole('button', { name: 'Plank' }).click();
  await expect(list.getByRole('button', { name: 'Plank, 3. w planie' })).toBeVisible();

  // Not found: the name goes to the form of a new one, and that one is chosen
  await page.getByRole('combobox', { name: 'Typ ćwiczeń' }).selectOption('Wszystkie typy');
  await search.fill('Face pull');
  await expect(page.getByRole('heading', { name: 'Nie ma „Face pull”' })).toBeVisible();
  await page.locator('.pick-nothing').getByRole('button', { name: 'Nowe ćwiczenie' }).click();
  await expect(page.getByLabel('Nazwa')).toHaveValue('Face pull');
  await expect(page.getByRole('heading', { name: 'Dodaj do planów' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Dodaj ćwiczenie' }).click();
  await expect(main).toHaveText('Dalej: 4 ćwiczenia');
  await main.click();

  // Sets and rest; the order, as on the page of a plan
  const names = items(page).locator('.activity-name');
  await expect(names).toHaveText([/^Lat pulldown/, /^Push-up/, /^Plank/, /^Face pull/]);
  await items(page).first().getByRole('button').click();
  await expect(dialog.getByRole('button', { name: /^Limity/ })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Serie: więcej' }).click();
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(names.first()).toContainText('4 × 8–12 · przerwa 1:30');
  await page.getByRole('button', { name: 'Zmień kolejność' }).click();
  await page.getByRole('slider', { name: 'Face pull: kolejność' }).press('ArrowUp');
  await page.getByRole('button', { name: 'Gotowe' }).click();
  await expect(names).toHaveText([/^Lat pulldown/, /^Push-up/, /^Face pull/, /^Plank/]);

  // Back and again: everything is still there. The cross asks
  await page.getByRole('button', { name: '‹ Ćwiczenia' }).click();
  await page.getByRole('button', { name: '‹ Nazwa i dni' }).click();
  await expect(dialog.getByLabel('Nazwa')).toHaveValue('Całe ciało');
  await dialog.getByRole('button', { name: 'Dalej' }).click();
  await main.click();
  await expect(names).toHaveText([/^Lat pulldown4 ×/, /^Push-up/, /^Face pull/, /^Plank/]);
  await cross.click();
  await expect(question).toContainText('Plan „Całe ciało” i\u00a0wybrane ćwiczenia przepadną.');
  await question.getByRole('button', { name: 'Zostań' }).click();
  await main.click();
  await expect(page.getByText('Plan zapisany')).toBeVisible();
  await page.reload(); // saved, not just shown
  await tab(page, 'Plany').click();
  await page.locator('.all-plans').getByRole('button', { name: /Całe ciało/ }).click();
  await expect(names).toHaveText([/^Lat pulldown4 ×/, /^Push-up/, /^Face pull/, /^Plank/]);

  // Left for good: no such plan
  await page.getByRole('button', { name: '‹ Plany' }).click();
  await start();
  await dialog.getByLabel('Nazwa').fill('Inny');
  await dialog.getByRole('button', { name: 'Dalej' }).click();
  await cross.click();
  await question.getByRole('button', { name: 'Wyjdź' }).click();
  await expect(title(page)).toHaveText('Plany');
  await expect(page.getByRole('button', { name: /Inny/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the week in Plany: a new plan, a plan on another day, two plans on one day', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) }); // Monday
  await page.goto('/');
  await tab(page, 'Plany').click();
  const dialog = page.getByRole('dialog');
  const day = (name: string) => page.getByRole('button', { name, exact: true });
  const plus = page.getByRole('button', { name: 'Dodaj plan', exact: true });
  const week = page.getByRole('button', { name: '‹ Tydzień' });
  const create = dialog.getByRole('button', { name: 'Dalej' });
  const chosen = dialog.locator('.chip[aria-pressed="true"]');
  const hint = dialog.getByText('Bez dnia będzie tylko na liście planów.');

  // Nothing yet: seven quiet days
  await expect(page.locator('.plan-week li')).toHaveCount(7);
  await expect(page.locator('.plan-week .free')).toHaveCount(7);
  await expect(day('Poniedziałek, dziś: bez planu')).toBeVisible();
  await expect(page.locator('.add-flat')).toHaveText('Dodaj plan');
  await expect(page.locator('.all-head button')).toHaveCount(0);

  // From the row under the heading: no day is chosen, and nothing can be created without a name
  await plus.click();
  await dialog.getByRole('button', { name: 'Anuluj' }).click();
  await expect(dialog).toHaveCount(0);
  await plus.click();
  await dialog.getByRole('button', { name: 'Nowy plan' }).click();
  await expect(chosen).toHaveCount(0);
  await expect(hint).toBeVisible();
  await expect(create).toBeDisabled();
  await dialog.getByLabel('Nazwa').fill('  ');
  await expect(create).toBeDisabled();
  await dialog.getByLabel('Nazwa').fill('Extra');
  await finishPlan(page, 'Plank');
  await expect(title(page)).toHaveText('Plany');
  await expect(page.locator('.all-plans li')).toHaveText([/^Extrabez\sdnia/]);
  await expect(page.locator('.add-flat')).toHaveCount(0); // now a plus at the heading

  // From a day: that day is chosen; the window does not change its height with the hint
  await day('Wtorek: bez planu').click();
  await plus.click(); // on the page of the day
  await expect(dialog.getByRole('heading', { name: 'Dodaj plan' })).toBeVisible();
  await expect(dialog.locator('.tap-row')).toHaveText(['Extrabez dnia']);
  await dialog.getByRole('button', { name: 'Nowy plan' }).click();
  await expect(chosen).toHaveText(['Wt']);
  await expect(hint).toBeHidden();
  const height = (await dialog.boundingBox())!.height;
  await dialog.getByRole('button', { name: 'wtorek' }).click();
  await expect(hint).toBeVisible();
  expect((await dialog.boundingBox())!.height).toBe(height);
  await dialog.getByRole('button', { name: 'wtorek' }).click();

  // A name already used: said in the window, nothing is lost
  await dialog.getByLabel('Nazwa').fill('extra');
  await create.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(chosen).toHaveText(['Wt']);
  await dialog.getByLabel('Nazwa').fill('Góra');
  await dialog.getByLabel('Nazwa').press('Enter');
  await page.locator('.pick-list').getByRole('button', { name: 'Plank' }).click();
  await page.getByRole('button', { name: 'Dalej: 1 ćwiczenie' }).click();
  await page.getByRole('button', { name: 'Zapisz plan' }).click();
  await expect(title(page)).toHaveText('Wtorek'); // where it was started
  await expect(page.locator('.day-plans li')).toHaveText([/^Plan Góra1\sćwiczenie›?$/]); // no time before the first workout
  await week.click();

  // The same plan also on Friday: it keeps Tuesday
  await day('Piątek: bez planu').click();
  await plus.click();
  await dialog.getByRole('button', { name: 'Zamknij' }).click();
  await expect(dialog).toHaveCount(0);
  await plus.click();
  await expect(dialog.locator('.tap-row').first()).toHaveText('GóraWt');
  await dialog.getByRole('button', { name: /^Góra/ }).click();
  await expect(dialog).toHaveCount(0);
  await week.click();
  await expect(day('Piątek: Góra')).toBeVisible();
  await expect(day('Wtorek: Góra')).toBeVisible();

  // Two plans on one day: one row, both on the page of the day
  await day('Dodaj plan').click();
  await dialog.getByRole('button', { name: 'Nowy plan' }).click();
  await dialog.getByLabel('Nazwa').fill('Brzuch');
  await dialog.getByRole('button', { name: 'piątek' }).click();
  await finishPlan(page, 'Plank', true);
  await expect(day('Piątek: Góra, Brzuch').locator('.day-plan > span')).toHaveText(['Góra +', 'Brzuch']);
  await day('Piątek: Góra, Brzuch').click();
  await expect(page.locator('.topbar h1')).toHaveText('Piątek');
  await expect(page.getByRole('heading', { name: 'Treningi' })).toBeVisible();
  await page.getByRole('button', { name: /^Plan Brzuch/ }).click();
  await expect(title(page)).toHaveText('Plan Brzuch');
  await page.getByRole('button', { name: '‹ Piątek' }).click();
  await week.click();
  await expect(page.locator('.topbar h1')).toHaveText('Plany');
  expect(errors).toEqual([]);
});

test('a tap on „Plany” goes back to the week from any page inside', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Stwórz własny plan' }).click();
  await page.getByLabel('Nazwa').fill('Góra');
  await page.getByRole('button', { name: 'poniedziałek' }).click();
  await finishPlan(page, 'Plank');

  const week = page.locator('.plan-week');
  const backToWeek = async () => {
    await tab(page, 'Plany').click();
    await expect(week).toBeVisible();
    await expect(title(page)).toHaveText('Plany');
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  };
  await backToWeek();

  // The page of a day
  await week.getByRole('button', { name: 'Góra' }).click();
  await expect(title(page)).toHaveText('Poniedziałek');
  await backToWeek();

  // A plan, then the list of exercises to add
  await openPlan(page, 'Góra');
  await expect(title(page)).toHaveText('Plan Góra');
  await backToWeek();
  await openPlan(page, 'Góra');
  await page.getByRole('button', { name: 'Dodaj ćwiczenie' }).click();
  await expect(title(page)).toHaveText('Dodaj ćwiczenia');
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await page.getByRole('button', { name: '‹ Plan Góra' }).click();
  await backToWeek();

  // On the week itself nothing changes
  await backToWeek();
  expect(errors).toEqual([]);
});

test('the page of a plan: an exercise taken off, the plan archived, restored and deleted', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) }); // Monday
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await tab(page, 'Plany').click();
  const question = page.getByRole('alertdialog');
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
  const inAll = page.locator('.all-plans li', { hasText: 'Góra' });
  await inAll.click();
  await expect(title(page)).toHaveText('Plan Góra');
  const count = await items(page).count();
  const row = items(page).filter({ hasText: 'Lat pulldown' });

  // The two buttons are at the bottom of the page, above the bar
  await expect(page.locator('.plan-end button')).toHaveText(['Usuń plan', 'Archiwizuj']);

  // Swiped to the left: only „Usuń”; it does not ask, as nothing is gone before „Zapisz zmiany”
  const box = (await row.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 250, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, y, { steps: 8 });
  await page.mouse.up();
  await row.getByRole('button', { name: 'Usuń', exact: true }).click();
  await expect(row).toHaveCount(0);
  await expect(question).toHaveCount(0);
  await expect(page.locator('.plan-end button')).toHaveText(['Zapisz zmiany']);

  // Leaving asks, also by a tab and by the round button; left, it is as it was
  const leaving = async () => {
    await expect(question).toContainText('Wyjść bez zapisywania?');
    await expect(question).toContainText('Zmiany w\u00a0planie „Góra” przepadną.');
  };
  await button('‹ Plany').click();
  await leaving();
  await question.getByRole('button', { name: 'Zostań' }).click();
  await tab(page, 'Dziś').click();
  await leaving();
  await question.getByRole('button', { name: 'Zostań' }).click();
  await expect(items(page)).toHaveCount(count - 1);
  await tab(page, 'Wybierz trening').click();
  await leaving();
  await question.getByRole('button', { name: 'Wyjdź' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Anuluj' }).click();
  await expect(title(page)).toHaveText('Plany');
  await inAll.click();
  await expect(items(page)).toHaveCount(count);

  // The same from its window, and saved
  await row.getByRole('button').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Usuń z planu' }).click();
  await expect(row).toHaveCount(0);
  await button('Zapisz zmiany').click();
  await expect(page.locator('.plan-end button')).toHaveText(['Usuń plan', 'Archiwizuj']);
  await expect(items(page)).toHaveCount(count - 1);

  // Several exercises added at once: at the end, in the order of tapping, waiting to be saved
  const main = page.locator('.summary-end button');
  const list = page.locator('.pick-list');
  await button('Dodaj ćwiczenie').click();
  await expect(list.getByRole('button', { name: 'Assisted dip w planie' })).toBeDisabled();
  await expect(main).toBeDisabled();
  await list.getByRole('button', { name: 'Plank' }).click();
  await expect(list.getByRole('button', { name: `Plank, ${count}. w planie` })).toBeVisible();
  await button(/^‹ Plan Góra/).click(); // back without adding: still chosen, the plan is as it was
  await expect(button('Zapisz zmiany')).toHaveCount(0);
  await button('Dodaj ćwiczenie').click();
  await page.getByLabel('Szukaj ćwiczenia').fill('Face pull');
  await page.locator('.pick-nothing').getByRole('button', { name: 'Nowe ćwiczenie' }).click();
  await expect(page.getByLabel('Nazwa')).toHaveValue('Face pull');
  await button('Dodaj ćwiczenie').click();
  await expect(main).toHaveText('Dodaj 2 ćwiczenia');
  await main.click();
  await expect(items(page)).toHaveCount(count + 1);
  await expect(items(page).nth(count - 1)).toHaveText(/Plank3 × /);
  await expect(items(page).last()).toHaveText(/Face pull3 × /);
  await button('Zapisz zmiany').click();
  await expect(button('Zapisz zmiany')).toHaveCount(0);
  await button('Usuń plan').waitFor();
  await button('Dodaj ćwiczenie').click();
  await expect(main).toHaveText('Dodaj');
  await expect(list.getByRole('button', { name: 'Face pull w planie' })).toBeDisabled();
  await button(/^‹ Plan Góra/).click();
  for (const name of ['Plank', 'Face pull']) {
    await items(page).filter({ hasText: name }).getByRole('button').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Usuń z planu' }).click();
    await expect(items(page).filter({ hasText: name })).toHaveCount(0);
  }
  await button('Zapisz zmiany').click();
  await expect(items(page)).toHaveCount(count - 1);

  // Archived: off the week, all plans and „Dziś”; its name stays taken
  await button('Archiwizuj').click();
  await expect(question).toContainText('Zarchiwizować plan Góra?');
  await question.getByRole('button', { name: 'Anuluj' }).click();
  await button('Archiwizuj').click();
  await question.getByRole('button', { name: 'Archiwizuj' }).click();
  await expect(title(page)).toHaveText('Plany');
  await expect(page.getByRole('button', { name: /Góra/ })).toHaveCount(0);
  await button('Dodaj plan').click();
  await button('Nowy plan').click();
  await page.getByLabel('Nazwa').fill('góra');
  await button('Dalej').click();
  await expect(page.getByRole('alert')).toHaveText('Plan o tej nazwie jest w Archiwum');
  await button('Anuluj').click(); // something is typed in, so it asks
  await question.getByRole('button', { name: 'Wyjdź' }).click();
  await tab(page, 'Dziś').click();
  await expect(page.locator('.strip-day').first()).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Góra');

  // Back from the archive with its days and exercises
  const archive = async () => {
    await tab(page, 'Ustawienia').click();
    await button('Archiwum').click();
    await page.getByRole('button', { name: /^Góra/ }).click();
  };
  await archive();
  await button('Przywróć').click();
  await expect(question).toContainText('Góra wróci na listę planów i\u00a0na swoje dni:');
  await question.getByRole('button', { name: 'Przywróć' }).click();
  await expect(page.getByRole('heading', { name: 'Archiwum jest puste' })).toBeVisible();
  await tab(page, 'Plany').click();
  await inAll.click();
  await expect(items(page)).toHaveCount(count - 1);

  // Deleted from its page: gone for good, its exercises stay
  await button('Usuń plan').click();
  await expect(question).toContainText('Spowoduje to jego usunięcie na zawsze. Ćwiczenia i historia treningów nie zmienią się.Tej operacji nie da się cofnąć!');
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(title(page)).toHaveText('Plany');
  await expect(inAll).toHaveCount(0);
  await tab(page, 'Ustawienia').click();
  await button('Archiwum').click();
  await expect(page.getByRole('heading', { name: 'Archiwum jest puste' })).toBeVisible();
  await tab(page, 'Ustawienia').click();
  await button('Ćwiczenia').click();
  await expect(page.locator('li', { hasText: 'Lat pulldown' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('all plans: the order, kept after closing the app; today has a dot', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) }); // Monday
  await page.goto('/');
  await tab(page, 'Plany').click();
  const names = page.locator('.all-plans .activity-name');
  const notes = page.locator('.all-plans .activity-time');
  const sort = page.getByLabel('Kolejność planów');
  const add = async (name: string, days: string[], known = true) => {
    await page.getByRole('button', { name: 'Dodaj plan', exact: true }).click();
    await page.getByRole('button', { name: 'Nowy plan' }).click();
    await page.getByLabel('Nazwa').fill(name);
    for (const d of days) await page.getByRole('dialog').getByRole('button', { name: d }).click();
    await finishPlan(page, 'Plank', known);
  };
  const back = page.getByRole('button', { name: '‹ Plany' });

  // Two plans: nothing to sort yet
  await add('Góra', ['poniedziałek', 'piątek'], false);
  await add('Dół', ['czwartek']);
  await expect(names).toHaveText(['Góra', 'Dół']);
  await expect(sort).toHaveCount(0);
  await add('Extra', []);
  await expect(names).toHaveText(['Góra', 'Dół', 'Extra']);
  await expect(notes).toHaveText(['Pn, Pt', 'Cz', /^bez\sdnia$/]);

  // What does not fit on the screen is on the next card, swiped sideways; another order starts from the first one
  const cards = page.locator('.swipe-cards');
  const dots = page.locator('.dots');
  await expect(cards.locator('ul')).toHaveCount(2);
  await cards.evaluate((e) => (e.scrollLeft = e.scrollWidth));
  await expect(dots).toHaveAccessibleName('Karta 2 z 2');
  await names.filter({ hasText: 'Extra' }).click();
  await back.click();
  await expect(dots).toHaveAccessibleName('Karta 2 z 2');
  await expect(names.filter({ hasText: 'Extra' })).toBeInViewport();

  await sort.selectOption({ label: 'Nazwa: od Z do A' });
  await expect(dots).toHaveAccessibleName('Karta 1 z 2');
  await expect(names).toHaveText(['Góra', 'Extra', 'Dół']);
  await page.reload();
  await tab(page, 'Plany').click();
  await expect(names).toHaveText(['Góra', 'Extra', 'Dół']);
  await expect(sort).toHaveValue('name-desc');
  await sort.selectOption({ label: 'Czas: od najkrótszego' });
  await expect(notes).toHaveText([/^brak\sczasu$/, /^brak\sczasu$/, /^brak\sczasu$/]);

  // A row opens the plan
  await names.filter({ hasText: 'Dół' }).click();
  await expect(title(page)).toHaveText('Plan Dół');
  await back.click();

  // Today: a dot, orange until there is a workout; at midnight it goes to the next day
  const today = page.locator('.plan-week .now');
  const dot = () => today.evaluate((el) => getComputedStyle(el.querySelector('button')!, '::before').backgroundColor);
  await expect(today).toHaveText(/^Poniedziałek/);
  const orange = await dot();
  await page.evaluate(async () => {
    const open = indexedDB.open('gym-app');
    const db: IDBDatabase = await new Promise((r) => (open.onsuccess = () => r(open.result)));
    const tx = db.transaction(['plans', 'sessions'], 'readwrite');
    const plans: { id: string; name: string }[] = await new Promise((r) => {
      const req = tx.objectStore('plans').getAll();
      req.onsuccess = () => r(req.result);
    });
    const plan = plans.find((p) => p.name === 'Extra')!;
    tx.objectStore('sessions').add({
      id: 's1', planId: plan.id, planName: plan.name, inQueue: false, queueWeekday: null, status: 'done', endedEarly: false,
      startedAt: Date.now() - 40 * 60_000, endedAt: Date.now(), exercises: [],
    });
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
  await page.reload();
  await tab(page, 'Plany').click();
  await expect(page.getByRole('button', { name: 'Poniedziałek, dziś, trening zrobiony: Góra', exact: true })).toBeVisible();
  expect(await dot()).not.toBe(orange);
  await expect(names.first()).toHaveText('Extra');
  await expect(notes.first()).toHaveText(/^ok\.\s40\smin$/);
  await names.first().click();
  await expect(page.locator('.plan-time')).toHaveText(/^Czas treninguz\sostatniego treninguok\.\s40\smin$/);
  await back.click();
  await page.clock.runFor(6 * 60 * 60_000 + 60_000);
  await expect(today).toHaveText(/^Wtorek/);
  expect(await dot()).toBe(orange);
  expect(errors).toEqual([]);
});

test('the page of a day: add and delete, only on this day', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) }); // Monday
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture); // Yoga: Tuesday, Saturday
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await tab(page, 'Plany').click();
  const dialog = page.getByRole('dialog');
  const question = page.getByRole('alertdialog');
  const plans = page.locator('.day-plans li');
  const activities = page.locator('.day-page .surface-list li');
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
  const back = button('‹ Tydzień');
  const swipe = async (row: Locator) => {
    const box = (await row.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 250, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 100, y, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByRole('alertdialog')).toHaveCount(0); // nothing happens yet
    await expect(row.getByRole('button', { name: 'Archiwizuj' })).toHaveCount(0);
    await row.getByRole('button', { name: 'Usuń', exact: true }).click();
  };

  // An extra plan put on Tuesday, next to nothing; the day has Yoga
  await button('Dodaj plan').click();
  await dialog.getByRole('button', { name: 'Nowy plan' }).click();
  await dialog.getByLabel('Nazwa').fill('Brzuch');
  await dialog.getByRole('button', { name: 'wtorek' }).click();
  await dialog.getByRole('button', { name: 'niedziela' }).click();
  await finishPlan(page, 'Plank', true);
  await page.getByRole('button', { name: /^Wtorek: .*Brzuch/ }).click();
  await expect(page.locator('.topbar h1')).toHaveText('Wtorek');
  await expect(activities).toHaveText([/^Yoga 30 min/]);

  // An activity of other days, then a new one with this day chosen
  await button('Dodaj aktywność').click();
  await expect(dialog.getByRole('button', { name: /^Yoga/ })).toHaveCount(0); // already here
  await dialog.getByRole('button', { name: 'Zamknij' }).click();
  await button('Dodaj aktywność').click();
  await dialog.getByRole('button', { name: /^Bieganie/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(activities).toHaveText([/^Bieganie/, /^Yoga/]);
  await button('Dodaj aktywność').click(); // nothing left to choose from: a new one at once
  await expect(dialog.locator('.chip[aria-pressed="true"]')).toHaveText(['Wt']);
  await dialog.getByLabel('Nazwa').fill('Basen');
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(activities).toHaveText([/^Basen/, /^Bieganie/, /^Yoga/]);

  // A plan off this day: it stays on the other one
  const brzuch = plans.filter({ hasText: 'Brzuch' });
  await swipe(brzuch);
  await expect(question).toContainText('Usunąć plan Brzuch z\u00a0wtorku?');
  await expect(question).toContainText('Niedziela i\u00a0historia treningów zostają bez zmian.');
  await question.getByRole('button', { name: 'Anuluj' }).click();
  await expect(brzuch).toHaveCount(1);
  await swipe(brzuch);
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(brzuch).toHaveCount(0);

  // Activities: one with other days, one with only this day
  await swipe(activities.filter({ hasText: 'Yoga' }));
  await expect(question).toContainText('Zostaje: sobota.');
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(activities).toHaveText([/^Basen/, /^Bieganie/]);
  await swipe(activities.filter({ hasText: 'Basen' }));
  await expect(question).toContainText('To jej jedyny dzień, więc aktywność zniknie całkiem.');
  await expect(question).toContainText('Tej operacji nie da się cofnąć!');
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(activities).toHaveText([/^Bieganie/]);

  // The window of an activity: also a visible button; „Anuluj” goes back to what was typed
  await activities.getByRole('button', { name: /^Bieganie/ }).click();
  await expect(dialog).toContainText('są wspólne dla wszystkich dni');
  await dialog.getByLabel('Czas (min)').fill('40');
  await dialog.getByRole('button', { name: 'Usuń z\u00a0wtorku' }).click();
  await expect(question).toContainText('Zostaje: środa.');
  await question.getByRole('button', { name: 'Anuluj' }).click();
  await dialog.getByRole('button', { name: 'Zapisz' }).click();
  await expect(activities).toHaveText([/^Bieganie 40 min/]);
  await activities.getByRole('button', { name: /^Bieganie/ }).click();
  await dialog.getByRole('button', { name: 'Usuń z\u00a0wtorku' }).click();
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(activities).toHaveCount(0);
  await back.click();
  await page.getByRole('button', { name: /^Środa/ }).click();
  await activities.getByRole('button', { name: /^Bieganie/ }).click();
  await expect(dialog).not.toContainText('są wspólne'); // only one day now
  await dialog.getByRole('button', { name: 'Anuluj' }).click();

  // Off its only day a plan is still among all plans; an empty section is one row that adds
  await back.click();
  await page.getByRole('button', { name: 'Niedziela: Brzuch' }).click();
  await expect(page.getByRole('heading', { name: 'Trening', exact: true })).toBeVisible();
  await swipe(brzuch);
  await expect(question).toContainText('Znajdziesz go dalej we\u00a0„Wszystkich planach”.');
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(plans).toHaveCount(0);
  await expect(page.locator('.day-page .icon-btn')).toHaveCount(0);
  await button('Dodaj plan').click();
  await expect(dialog.getByRole('heading', { name: 'Dodaj plan' })).toBeVisible();
  await dialog.getByRole('button', { name: /^Brzuch/ }).click();
  await expect(plans).toHaveText([/^Plan Brzuch/]);
  await swipe(brzuch);
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(plans).toHaveCount(0);
  await back.click();
  await expect(page.locator('.all-plans li', { hasText: 'Brzuch' })).toContainText(/bez\sdnia/);

  // Yoga is still on its other day
  await tab(page, 'Ustawienia').click();
  await page.getByRole('button', { name: /^Aktywności/ }).click();
  await expect(page.locator('li', { hasText: 'Yoga' })).toContainText('So');
  await expect(page.locator('li', { hasText: 'Basen' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('activities in settings, days of a plan in the plan', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 5, 9, 0, 0) }); // Tuesday
  await page.goto('/');
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: /^Aktywności/ }).click();

  await page.getByRole('button', { name: '+ Dodaj aktywność' }).click();
  await page.getByLabel('Nazwa').fill('Yoga');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(page.getByText('Wybierz co najmniej jeden dzień')).toBeVisible();
  await page.getByRole('button', { name: 'wtorek' }).click();
  await page.getByRole('button', { name: 'sobota' }).click();
  await page.getByLabel('Czas (min)').fill('30');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(page.locator('li', { hasText: 'Yoga' })).toContainText('Wt, So');

  // A plan and its days → queue
  await tab(page, 'Plany').click();
  await page.getByRole('button', { name: 'Dodaj plan', exact: true }).click();
  await page.getByRole('button', { name: 'Nowy plan' }).click();
  await page.getByLabel('Nazwa').fill('Legs');
  await finishPlan(page, 'Goblet squat');
  await page.locator('.all-plans').getByRole('button', { name: /Legs/ }).click();
  const days = page.getByRole('button', { name: /^Dni treningowe/ });
  await expect(days).toContainText('bez dnia');
  await expect(page.locator('.plan-time')).toHaveText('Czas treningupo pierwszym treningu'); // nothing made up
  // In line with the row over it, its value at the right edge
  const left = async (l: Locator) => (await l.boundingBox())!.x;
  expect(await left(page.locator('.plan-time .activity-name'))).toBeCloseTo(await left(days.locator('.activity-name')), 0);
  const [row, value] = [(await page.locator('.plan-time').boundingBox())!, (await page.locator('.plan-time .activity-time').boundingBox())!];
  expect(row.x + row.width - value.x - value.width).toBeCloseTo(16, 0);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 568 });
  expect((await page.locator('.plan-time .activity-name').boundingBox())!.height).toBeLessThan(30); // one line
  await page.setViewportSize(size);
  await days.click();
  await expect(page.getByRole('dialog')).not.toContainText('Czas');
  await page.getByRole('button', { name: 'niedziela' }).click();
  await page.getByRole('button', { name: 'czwartek' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(days).toContainText('Cz, Nd');
  await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(page.getByRole('button', { name: 'Zapisz zmiany' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await expect(page.getByRole('button', { name: /^Dni treningowe/ })).toHaveCount(0);

  await tab(page, 'Dziś').click();
  await expect(page.getByText('Następny: Plan Legs, czwartek')).toBeVisible();
  await expect(page.locator('.strip-day.ahead')).toHaveText(['Cz7', 'Nd10']);
  const yoga = page.getByRole('button', { name: /Yoga 30 min/ });
  await yoga.click();
  await expect(yoga).toHaveAttribute('aria-pressed', 'true');
  await page.reload(); // saved, not just shown
  await expect(yoga).toHaveAttribute('aria-pressed', 'true');
  await yoga.click();
  await expect(yoga).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: /^Aktywności/ }).click();
  await expect(page.locator('.topbar h1')).toHaveText('Aktywności');

  // Deleting the activity keeps today's check-off in history
  await page.getByRole('button', { name: /^Yoga/ }).click();
  await page.getByRole('button', { name: 'Usuń aktywność' }).click();
  await page.getByRole('button', { name: 'Usuń', exact: true }).click();
  await expect(page.locator('li', { hasText: 'Yoga' })).toHaveCount(0);

  // Without any activity the page says what to do
  await expect(page.getByRole('heading', { name: 'Brak aktywności' })).toBeVisible();
  await page.getByRole('button', { name: '+ Dodaj aktywność' }).click();
  await page.getByLabel('Nazwa').fill('Basen');
  await page.getByRole('button', { name: 'środa' }).click();
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(page.locator('.surface-list li')).toHaveText([/^Basen/]);
  await expect(page.getByRole('heading', { name: 'Brak aktywności' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('an activity can be ticked off on a day it is not scheduled', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 375, height: 667 });
  await page.clock.install({ time: new Date(2027, 0, 5, 9, 0, 0) }); // Tuesday: Yoga (30 min)
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();

  const rows = page.locator('.today-list > .list > .swipe-row');
  const other = page.getByRole('button', { name: 'Dodaj aktywność' });
  await expect(rows).toHaveText([/^Yoga/]);
  await other.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Gotowe' }).click();
  await expect(rows).toHaveCount(1);
  await other.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Bieganie' }).click();
  // The window stays open, for more than one
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Bieganie' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('dialog').getByRole('button', { name: 'Gotowe' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(rows).toHaveText([/^Yoga/, /^Bieganie/]);
  await expect(rows.getByRole('button', { name: 'Bieganie' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(rows).toHaveCount(2);

  // A tap takes it off the list again; the scheduled days did not change
  await rows.getByRole('button', { name: 'Bieganie' }).click();
  await expect(rows).toHaveText([/^Yoga/]);
  await expect(other).toBeVisible();
  await page.clock.setSystemTime(new Date(2027, 0, 6, 9, 0, 0)); // Wednesday
  await page.reload();
  await expect(rows).toHaveText([/^Bieganie/]);
  await expect(rows.getByRole('button')).toHaveAttribute('aria-pressed', 'false');

  // A new one only for today
  const dialog = page.getByRole('dialog');
  const add = async (kind: string) => {
    await other.click();
    await dialog.getByRole('button', { name: 'Nowa aktywność' }).click();
    await dialog.getByRole('radio', { name: kind }).click();
  };
  await add('Tylko dziś');
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Podaj nazwę aktywności');
  await dialog.getByLabel('Nazwa').fill('Kajaki');
  await dialog.getByLabel('Czas (min)').fill('45');
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(rows).toHaveText([/^Bieganie/, /^Kajaki 45 min/]);
  await expect(rows.getByRole('button', { name: 'Kajaki' })).toHaveAttribute('aria-pressed', 'true');

  // A regular one: the same window as in settings
  await add('W wybrane dni');
  await expect(dialog.getByRole('heading', { name: 'Nowa aktywność' })).toBeVisible();
  await dialog.getByLabel('Nazwa').fill('Basen');
  await dialog.getByRole('button', { name: 'środa' }).click();
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(rows).toHaveCount(3);
  await expect(rows.getByRole('button', { name: 'Basen' })).toHaveAttribute('aria-pressed', 'false');

  // The one-off one is not in settings, nor on the list a week later
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: /^Aktywności/ }).click();
  await expect(page.locator('li', { hasText: 'Basen' })).toBeVisible();
  await expect(page.locator('li', { hasText: 'Kajaki' })).toHaveCount(0);
  await tab(page, 'Dziś').click();
  await page.clock.setSystemTime(new Date(2027, 0, 13, 9, 0, 0));
  await page.reload();
  await expect(rows).toHaveCount(2);
  await other.click();
  await expect(dialog.getByRole('button', { name: 'Yoga' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Kajaki' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('exercises in settings: find, add, edit, archive with a swipe, restore, delete', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  const title = page.locator('.topbar h1');
  const row = (name: string) => page.locator('li', { hasText: name });
  const openPage = async (name: string) => {
    await tab(page, 'Ustawienia').click();
    await page.getByRole('button', { name, exact: true }).click();
    await expect(title).toHaveText(name);
  };

  // Nothing yet
  await openPage('Archiwum');
  await expect(page.getByRole('heading', { name: 'Archiwum jest puste' })).toBeVisible();
  await openPage('Ćwiczenia');
  await expect(page.getByRole('heading', { name: 'Brak ćwiczeń' })).toBeVisible();

  // A new one; limits that were not changed follow the type
  await page.getByRole('button', { name: 'Nowe ćwiczenie' }).click();
  await expect(title).toHaveText('Nowe ćwiczenie');
  await page.getByLabel('Nazwa').fill('Hollow hold');
  await expect(page.getByLabel('Dolny limit (powt.)')).toHaveValue('8');
  await page.getByRole('radio', { name: 'Czas' }).click();
  await expect(page.getByLabel('Dolny limit (s)')).toHaveValue('30');
  await expect(page.getByLabel('Górny limit (s)')).toHaveValue('45');
  await page.getByRole('radio', { name: 'Jednostronne' }).click();
  await expect(page.getByText('Każda seria to jedna strona.')).toBeVisible();
  await page.getByRole('button', { name: 'Dodaj ćwiczenie' }).click();
  await expect(row('Hollow hold')).toContainText('Czas');

  // Exercises of a plan; the list has only names and types, the page of one has its plans
  await tab(page, 'Dziś').click();
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await openPage('Ćwiczenia');
  await expect(row('Lat pulldown')).toHaveText('Lat pulldownCiężar i powtórzenia›');
  // Only one type, also together with the search; the choice is still there after coming back
  const type = page.getByRole('combobox', { name: 'Typ ćwiczeń' });
  const names = page.locator('.activity-name');
  await expect(type.locator('option')).toHaveText(['Wszystkie typy', 'Ciężar i powtórzenia', 'Wspomaganie i powtórzenia', 'Powtórzenia', 'Czas']);
  await expect(page.locator('.type-filter')).not.toHaveClass(/\bon\b/);
  await type.selectOption('Czas');
  await expect(page.locator('.type-filter')).toHaveClass(/\bon\b/);
  await expect(names).toHaveText(['Farmer walkCzas', 'Hollow holdCzas', 'PlankCzas']);
  await page.getByLabel('Szukaj ćwiczenia').fill('pl');
  await expect(names).toHaveText(['PlankCzas']);
  await page.getByRole('button', { name: /^Plank/ }).click();
  await page.getByRole('button', { name: '‹ Ćwiczenia' }).click();
  await expect(type).toHaveValue('time');
  await expect(names).toHaveText(['PlankCzas']);
  await type.selectOption('Wszystkie typy');
  await page.getByLabel('Szukaj ćwiczenia').fill('PULL');
  await expect(page.locator('.swipe-row')).toHaveCount(1);
  await page.getByRole('button', { name: /^Lat pulldown/ }).click();
  await expect(title).toHaveText('Lat pulldown');
  const facts = page.locator('.exercise-facts li');
  await expect(facts).toHaveText([
    'TypCiężar i powtórzenia',
    'StronyObustronne',
    'Zakres powtórzeń8–12',
    /^Skok[\d,]+ kg$/,
    /^Ciężar startowy/,
    'W planachDół, Góra',
  ]);

  // Each row opens a window that saves by itself
  const edit = page.getByRole('dialog');
  await facts.nth(2).getByRole('button').click();
  await edit.getByLabel('Górny limit (powt.)').fill('7');
  await edit.getByRole('button', { name: 'Zapisz' }).click();
  await expect(edit.getByRole('alert')).toHaveText('Górny limit nie może być mniejszy od dolnego');
  await edit.getByLabel('Górny limit (powt.)').fill('15');
  await edit.getByRole('button', { name: 'Zapisz' }).click();
  await expect(edit).toHaveCount(0);
  await expect(facts.nth(2)).toHaveText('Zakres powtórzeń8–15');
  await facts.nth(4).getByRole('button').click();
  await edit.getByLabel('Ciężar startowy (kg)').fill('42,5');
  await edit.getByRole('button', { name: 'Zapisz' }).click();
  await expect(facts.nth(4)).toHaveText('Ciężar startowy42,5 kg');
  await facts.nth(4).getByRole('button').click();
  await edit.getByLabel('Ciężar startowy (kg)').fill('');
  await edit.getByRole('button', { name: 'Zapisz' }).click();
  await expect(facts.nth(4)).toHaveText('Ciężar startowybrak');
  await facts.nth(1).getByRole('button').click();
  await edit.getByRole('radio', { name: 'Jednostronne' }).click();
  await edit.getByRole('button', { name: 'Anuluj' }).click();
  await expect(facts.nth(1)).toHaveText('StronyObustronne');

  // The name: a pencil at the title, on both tabs; one already taken is refused
  await page.getByRole('tab', { name: 'Wyniki' }).click();
  await expect(page.getByRole('heading', { name: 'Jeszcze bez wyników' })).toBeVisible();
  await page.getByRole('button', { name: 'Zmień nazwę' }).click();
  await edit.getByLabel('Nazwa').fill('plank');
  await edit.getByRole('button', { name: 'Zapisz' }).click();
  await expect(edit.getByRole('alert')).toHaveText('Ćwiczenie o tej nazwie już istnieje');
  await edit.getByLabel('Nazwa').fill('Lat pulldown 2');
  await edit.getByRole('button', { name: 'Zapisz' }).click();
  await expect(title).toHaveText('Lat pulldown 2');
  await page.getByRole('button', { name: 'Zmień nazwę' }).click();
  await edit.getByLabel('Nazwa').fill('Lat pulldown');
  await edit.getByRole('button', { name: 'Zapisz' }).click();
  await expect(title).toHaveText('Lat pulldown');

  // The search is still there after coming back
  await page.getByRole('button', { name: '‹ Ćwiczenia' }).click();
  await expect(page.getByLabel('Szukaj ćwiczenia')).toHaveValue('PULL');
  await page.getByRole('button', { name: /^Lat pulldown/ }).click();
  await expect(facts.nth(2)).toHaveText('Zakres powtórzeń8–15');
  await page.getByRole('button', { name: '‹ Ćwiczenia' }).click();
  await page.getByLabel('Szukaj ćwiczenia').fill('nic takiego');
  await expect(page.getByText('Nie ma takich ćwiczeń.')).toBeVisible();
  await page.getByLabel('Szukaj ćwiczenia').fill('');

  // Swiped to the left: two buttons, and only a tap on one of them asks
  const swipe = async (name: string, tap?: 'Usuń' | 'Archiwizuj') => {
    const box = (await row(name).boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 250, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 100, y, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator('.swipe-under.ready')).toHaveCount(1); // stays open, only this one
    await expect(question).toHaveCount(0);
    if (tap) await row(name).getByRole('button', { name: tap, exact: true }).click();
  };
  const question = page.getByRole('alertdialog');
  const under = page.locator('.swipe-under');
  await swipe('Lat pulldown');
  await expect(row('Lat pulldown').getByRole('button', { name: 'Archiwizuj' })).toBeVisible();
  await swipe('Hollow hold'); // the other one closes
  await expect(under).toHaveCount(1);
  await row('Hollow hold').getByText('Hollow hold').click(); // only closes, does not open the exercise
  await expect(under).toHaveCount(0);
  await expect(title).toHaveText('Ćwiczenia');
  await swipe('Lat pulldown');
  await title.click(); // a tap elsewhere
  await expect(under).toHaveCount(0);

  await swipe('Lat pulldown', 'Archiwizuj');
  await expect(question).toContainText('Lat pulldown zniknie z listy i z planów: Dół, Góra. Historia i rekordy zostaną');
  await question.getByRole('button', { name: 'Anuluj' }).click();
  await expect(under).toHaveCount(0);
  await expect(row('Lat pulldown')).toBeVisible();
  await swipe('Lat pulldown', 'Archiwizuj');
  await question.getByRole('button', { name: 'Archiwizuj' }).click();
  await expect(row('Lat pulldown')).toHaveCount(0);
  await swipe('Hollow hold', 'Archiwizuj');
  await expect(question).toContainText('Hollow hold zniknie z listy. Historia');
  await question.getByRole('button', { name: 'Archiwizuj' }).click();
  await expect(row('Hollow hold')).toHaveCount(0);

  // Deleted at once, never done: no word about its data
  await swipe('Push-up', 'Usuń');
  await expect(question.getByRole('heading', { name: 'Usunąć ćwiczenie?' })).toBeVisible();
  await expect(question).toContainText('Tej operacji nie da się cofnąć!');
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(row('Push-up')).toHaveCount(0);

  // The archive: one comes back (not to the plans), one is deleted for good, after a second question
  await openPage('Archiwum');
  await page.getByRole('button', { name: /^Lat pulldown/ }).click();
  await page.getByRole('button', { name: 'Przywróć' }).click();
  await question.getByRole('button', { name: 'Przywróć' }).click();
  await expect(row('Lat pulldown')).toHaveCount(0);
  await page.getByRole('button', { name: /^Hollow hold/ }).click();
  await page.getByRole('button', { name: 'Usuń' }).click();
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(page.getByRole('heading', { name: 'Archiwum jest puste' })).toBeVisible();
  await openPage('Ćwiczenia');
  await expect(row('Hollow hold')).toHaveCount(0);
  await page.getByRole('button', { name: /^Lat pulldown/ }).click();
  await expect(page.locator('.exercise-facts li').last()).toHaveText('W planachw żadnym');

  expect(errors).toEqual([]);
});

test('an activity is deleted by swiping it to the left, after a question', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 5, 9, 0, 0) }); // Tuesday: Yoga (30 min)
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();

  const dialog = page.getByRole('dialog').or(page.getByRole('alertdialog'));
  const rows = page.locator('.today-list > .list > .swipe-row');
  const swipe = async (row: Locator, by: number) => {
    const box = (await row.boundingBox())!;
    const [x, y] = [box.x + box.width - 60, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - by / 2, y);
    await page.mouse.move(x - by, y);
    await page.mouse.up();
  };

  const tapDelete = (row: Locator) => row.getByRole('button', { name: 'Usuń', exact: true }).click();

  // A light touch does not move the row at all
  const box = (await rows.first().boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + 28);
  await page.mouse.down();
  await page.mouse.move(box.x + 176, box.y + 28);
  await expect(page.locator('.swipe-under')).toHaveCount(0);
  await page.mouse.move(box.x + 160, box.y + 28);
  await expect(page.locator('.swipe-under')).toHaveCount(1);
  await page.mouse.move(box.x + 200, box.y + 28);
  await page.mouse.up();
  await expect(page.locator('.swipe-under')).toHaveCount(0);

  // Too short: it slides back, and it was not a tap either
  const yoga = rows.filter({ hasText: 'Yoga' });
  await swipe(yoga, 40);
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.swipe-under')).toHaveCount(0);
  await expect(yoga.getByRole('button')).toHaveAttribute('aria-pressed', 'false');

  await swipe(yoga, 140);
  await expect(dialog).toHaveCount(0); // stays open and waits
  await tapDelete(yoga);
  await expect(dialog.getByRole('heading', { name: 'Usunąć aktywność?' })).toBeVisible();
  await expect(dialog).toContainText('Yoga zniknie ze wszystkich dni');
  await expect(dialog).toContainText('Tej operacji nie da się cofnąć!');
  const [question, screen] = [(await dialog.boundingBox())!, page.viewportSize()!];
  expect(Math.abs(question.y + question.height / 2 - screen.height / 2)).toBeLessThan(2); // in the middle
  await dialog.getByRole('button', { name: 'Anuluj' }).click();
  await expect(page.locator('.swipe-under')).toHaveCount(0);
  await expect(yoga.getByRole('button')).toHaveAttribute('aria-pressed', 'false');

  // One-off: gone from today
  await page.getByRole('button', { name: 'Dodaj aktywność' }).click();
  await dialog.getByRole('button', { name: 'Nowa aktywność' }).click();
  await dialog.getByLabel('Nazwa').fill('Kajaki');
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await swipe(rows.filter({ hasText: 'Kajaki' }), 140);
  await tapDelete(rows.filter({ hasText: 'Kajaki' }));
  await expect(dialog).toContainText('Kajaki zniknie z dzisiejszej listy');
  await expect(dialog).toContainText('Tej operacji nie da się cofnąć!');
  await dialog.getByRole('button', { name: 'Usuń' }).click();
  await expect(rows).toHaveText([/^Yoga/]);

  // From the window „Dodaj kolejną aktywność”, which stays open
  await page.getByRole('button', { name: 'Dodaj aktywność' }).click();
  await expect(dialog.getByRole('button', { name: 'Kajaki' })).toHaveCount(0);
  await swipe(dialog.locator('li', { hasText: 'Bieganie' }), 140);
  await tapDelete(dialog.locator('li', { hasText: 'Bieganie' }));
  await dialog.getByRole('button', { name: 'Usuń' }).click();
  await expect(dialog.getByRole('heading', { name: 'Dodaj kolejną aktywność' })).toBeVisible();
  await expect(dialog.locator('li', { hasText: 'Bieganie' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Gotowe' }).click();

  // In settings; it is gone from „Dziś” too
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: /^Aktywności/ }).click();
  await expect(page.locator('li', { hasText: 'Bieganie' })).toHaveCount(0);
  const yogaRow = page.locator('li', { hasText: 'Yoga' });
  await swipe(yogaRow, 200);
  await yogaRow.getByRole('button', { name: 'Archiwizuj' }).click();
  await expect(dialog).toContainText('Przywrócisz ją z\u00a0Archiwum.');
  await dialog.getByRole('button', { name: 'Archiwizuj' }).click();
  await expect(yogaRow).toHaveCount(0);
  await page.getByRole('button', { name: '‹ Ustawienia' }).click();
  await page.getByRole('button', { name: 'Archiwum', exact: true }).click();
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Aktywności'); // nothing else is there
  await yogaRow.getByRole('button').click();
  await page.getByRole('button', { name: 'Przywróć' }).click();
  await expect(dialog).toContainText('Yoga wróci na swoje dni: Wt, So.');
  await dialog.getByRole('button', { name: 'Przywróć' }).click();
  await expect(page.getByRole('heading', { name: 'Archiwum jest puste' })).toBeVisible();
  await page.getByRole('button', { name: '‹ Ustawienia' }).click();
  await page.getByRole('button', { name: /^Aktywności/ }).click();
  await swipe(yogaRow, 200);
  await tapDelete(yogaRow);
  await dialog.getByRole('button', { name: 'Usuń' }).click();
  await expect(yogaRow).toHaveCount(0);
  await tab(page, 'Dziś').click();
  await expect(page.locator('.today-list > .list > li')).toHaveText(['Dodaj aktywność']);
  expect(errors).toEqual([]);
});
