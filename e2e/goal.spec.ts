import { expect, test, type Page } from '@playwright/test';

const tab = (page: Page, name: string) => page.locator('.tabbar').getByRole('button', { name }).click();

async function start(page: Page, day = new Date(2026, 11, 29, 12)) {
  await page.clock.install({ time: day });
  await page.goto('/');
}

/** Written down in „Postępy” › „Pomiary”. */
async function measure(page: Page, date: string, values: Record<string, string>) {
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Pomiary' }).click();
  await page.getByRole('button', { name: /^Dodaj (pomiary|pierwszy pomiar)$/ }).click();
  const form = page.getByRole('dialog', { name: 'Dodaj pomiary' });
  await form.locator('input[type=date]').fill(date);
  for (const [name, value] of Object.entries(values)) await form.getByLabel(name).fill(value);
  await expect(form.locator('input[type=date]')).toHaveValue(date);
  await form.getByRole('button', { name: 'Zapisz' }).click();
  await expect(form).toHaveCount(0);
}

/** Ustawienia, the group „Progres”. */
async function openPage(page: Page, name: 'Cel' | 'Przypomnienia' = 'Cel') {
  await tab(page, 'Ustawienia');
  await page.locator('section', { has: page.getByRole('heading', { name: 'Progres' }) }).getByRole('button', { name, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

test('reminders: the next day counts from the last measurement, how often is kept', async ({ page }) => {
  await start(page);
  await openPage(page, 'Przypomnienia');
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

/** The value next to a name on the page. */
const row = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}: `) });
const chooseMetric = async (page: Page, name: string) => {
  await row(page, 'Pomiar').click();
  await page.getByRole('radiogroup', { name: 'Pomiar' }).getByRole('radio', { name }).click();
};
const save = (page: Page) => page.getByRole('button', { name: 'Zapisz', exact: true }).click();

test('a goal: measurement, start and target; another measurement asks first', async ({ page }) => {
  await start(page);
  await measure(page, '2026-12-21', { Udo: '68' });
  await openPage(page);
  await expect(page.getByText('Zacznij od wybrania pomiaru.')).toBeVisible();
  await expect(page.locator('.goal-rows button')).toHaveCount(1); // the rest cannot be set yet
  await chooseMetric(page, 'Udo');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Teraz wpisz cel.')).toBeVisible();
  await expect(row(page, 'Start')).toHaveText('68 cm');

  // A wrong value: said under the field, and the buttons stay where they were
  await row(page, 'Cel').click();
  const dialog = page.getByRole('dialog', { name: 'Cel: udo' });
  const field = dialog.getByLabel('Wpisz docelowy obwód (cm)');
  await expect(dialog).toContainText('Start 68 cm, teraz 68 cm');
  const top = async () => (await dialog.getByRole('button', { name: 'Zapisz' }).boundingBox())!.y;
  const before = await top();
  await field.fill('68');
  await save(page);
  await expect(dialog.getByRole('alert')).toHaveText('Wartość docelowa musi różnić się od początkowej');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toBeFocused();
  expect(await top()).toBe(before);
  await field.fill('85,5');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  // „Anuluj” asks only when something was changed
  await dialog.getByRole('button', { name: 'Anuluj' }).click();
  await page.getByRole('button', { name: 'Zostań' }).click();
  await save(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row(page, 'Cel')).toHaveText('85,5 cm');
  await expect(page.getByText('Teraz wpisz cel.')).toHaveCount(0);

  await row(page, 'Start').click();
  await page.getByLabel('Wpisz początkowy obwód (cm)').fill('60');
  await save(page);
  await expect(row(page, 'Start')).toHaveText('60 cm');
  await row(page, 'Start').click();
  await page.getByRole('button', { name: 'Anuluj' }).click(); // nothing changed
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The same measurement changes nothing, another one begins a new goal
  await chooseMetric(page, 'Udo');
  await expect(row(page, 'Start')).toHaveText('60 cm');
  await chooseMetric(page, 'Biceps');
  const question = page.getByRole('alertdialog', { name: 'Zmienić pomiar?' });
  await question.getByRole('button', { name: 'Anuluj' }).click();
  await expect(row(page, 'Pomiar')).toHaveText('Udo');
  await chooseMetric(page, 'Biceps');
  await question.getByRole('button', { name: 'Zmień' }).click();
  await expect(row(page, 'Pomiar')).toHaveText('Biceps');
  await expect(row(page, 'Start')).toHaveText('pierwszy pomiar');
  await expect(row(page, 'Cel')).toHaveText('wpisz');
  await chooseMetric(page, 'Waga ciała'); // nothing to lose yet
  await row(page, 'Cel').click();
  await expect(page.getByLabel('Wpisz docelową wagę (kg)')).toBeVisible();
  await page.getByRole('button', { name: 'Anuluj' }).click();
  await page.reload();
  await openPage(page);
  await expect(row(page, 'Pomiar')).toHaveText('Waga ciała');
});

test('dates of a goal: errors, the start proposed from that day, „Bez daty”, an end date that has passed', async ({ page }) => {
  await start(page);
  await measure(page, '2026-07-04', { Udo: '60' });
  await measure(page, '2026-12-21', { Udo: '68' });
  await openPage(page);
  await chooseMetric(page, 'Udo');
  await row(page, 'Cel').click();
  await page.getByLabel('Wpisz docelowy obwód (cm)').fill('85');
  await save(page);
  await expect(row(page, 'Data startu')).toHaveText('bez daty');

  await row(page, 'Data startu').click();
  const starts = page.getByRole('dialog', { name: 'Data startu' });
  await expect(starts).toContainText('Zmiana i wykres: z ostatnich 3 miesięcy.');
  await expect(starts.getByRole('button', { name: 'Bez daty' })).toHaveCount(0);
  await starts.getByLabel('Dzień').fill('2026-07-06');
  await expect(starts).toContainText('Od tego dnia liczy się zmiana i wykres.');
  await save(page);
  // 68 cm was measured later: the value from that day is ready to be saved
  const proposed = page.getByRole('dialog', { name: 'Start: udo' });
  await expect(proposed).toContainText('Pomiar z 4 lip 2026, teraz 68 cm');
  await expect(proposed.getByLabel('Wpisz początkowy obwód (cm)')).toHaveValue('60');
  await save(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row(page, 'Start')).toHaveText('60 cm');
  await expect(row(page, 'Data startu')).toHaveText('6 lip 2026');

  await row(page, 'Data celu').click();
  const ends = page.getByRole('dialog', { name: 'Data celu' });
  await ends.getByLabel('Dzień').fill('2026-12-29');
  await save(page);
  await expect(ends.getByRole('alert')).toHaveText('Data realizacji celu musi dotyczyć przyszłości');
  await ends.getByLabel('Dzień').fill('2027-01-05');
  await save(page);
  await expect(row(page, 'Data celu')).toHaveText('5 sty 2027');

  await row(page, 'Data startu').click();
  await starts.getByRole('button', { name: 'Bez daty' }).click();
  await starts.getByRole('button', { name: 'Anuluj' }).click(); // not saved yet
  await page.getByRole('button', { name: 'Zostań' }).click();
  await save(page);
  await expect(row(page, 'Data startu')).toHaveText('bez daty');

  await page.clock.setFixedTime(new Date(2027, 0, 6, 12));
  await page.reload();
  await openPage(page);
  await expect(row(page, 'Data celu')).toHaveText('minęła 5 sty 2027');
});

test('a goal can be ended or deleted, both ask first', async ({ page }) => {
  await start(page);
  await measure(page, '2026-12-21', { Udo: '68' });
  await openPage(page);
  const set = async () => {
    await chooseMetric(page, 'Udo');
    await expect(page.getByRole('button', { name: 'Usuń cel' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Zakończ cel' })).toHaveCount(0); // no target yet
    await row(page, 'Cel').click();
    await page.getByLabel('Wpisz docelowy obwód (cm)').fill('85');
    await save(page);
  };
  await set();
  await page.getByRole('button', { name: 'Zakończ cel' }).click();
  const end = page.getByRole('alertdialog', { name: 'Zakończyć cel?' });
  await expect(end).toContainText('Udo: 68 cm, cel 85 cm. To 0% drogi.');
  await expect(end).toContainText('Wykres zostanie w „Postępy” › „Cel” do następnego celu.');
  await end.getByRole('button', { name: 'Anuluj' }).click();
  await expect(row(page, 'Cel')).toHaveText('85 cm');
  await page.getByRole('button', { name: 'Zakończ cel' }).click();
  await end.getByRole('button', { name: 'Zakończ' }).click();
  await expect(page.getByText('Zacznij od wybrania pomiaru.')).toBeVisible();

  await set();
  await page.getByRole('button', { name: 'Usuń cel' }).click();
  const remove = page.getByRole('alertdialog', { name: 'Usunąć cel?' });
  await expect(remove).toContainText('Pomiary zostaną.');
  await remove.getByRole('button', { name: 'Usuń' }).click();
  await expect(page.getByText('Zacznij od wybrania pomiaru.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Usuń cel' })).toHaveCount(0);
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Pomiary' }).click();
  await expect(page.locator('.measure-rows b')).toHaveText('68cm'); // the measurements stay
});

test('the period of the chart: without a start date only, as a card or, on a low screen, as a row', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  await measure(page, '2026-12-21', { Udo: '68' });
  await openPage(page);
  /** Nothing is hidden and the page does not scroll. */
  const oneScreen = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
  const period = page.getByRole('radiogroup', { name: 'Wyświetlanie pomiarów' });
  await expect(period.getByRole('radio', { name: '3 mies.' })).toBeChecked(); // also without a goal
  await period.getByRole('radio', { name: '6 mies.' }).click();
  await expect(period.getByRole('radio', { name: '6 mies.' })).toBeChecked();
  await oneScreen();
  await chooseMetric(page, 'Udo');
  await expect(page.getByRole('button', { name: 'Usuń cel' })).toBeVisible();
  await oneScreen();

  await page.setViewportSize({ width: 390, height: 664 });
  await expect(period).toHaveCount(0);
  await oneScreen();
  const list = page.getByRole('combobox', { name: 'Wyświetlanie pomiarów' });
  await expect(list).toHaveValue('6');
  await list.selectOption({ label: 'Rok' });
  await expect(page.locator('.setting-row', { hasText: 'Wyświetlanie pomiarów' }).locator('b')).toHaveText('Rok');

  await row(page, 'Data startu').click();
  await page.getByLabel('Dzień').fill('2026-12-21');
  await save(page);
  await expect(list).toHaveCount(0); // counted from the start date
  await oneScreen();
  await page.reload();
  await openPage(page);
  await expect(row(page, 'Data startu')).toHaveText('21 gru 2026');
  await row(page, 'Data startu').click();
  await page.getByRole('button', { name: 'Bez daty', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Zmiana i wykres: z ostatniego roku.');
});

test('a wide font of the phone: the title stays on one line, so the page still fits', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await start(page);
  await page.addStyleTag({ content: '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });
  await openPage(page);
  await chooseMetric(page, 'Udo');
  await expect(page.getByRole('button', { name: 'Usuń cel' })).toBeVisible();
  const title = page.getByRole('heading', { level: 1 });
  expect((await title.boundingBox())!.height).toBeLessThan(45);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
});

/** Puts a goal and its measurements straight into the database. */
async function seed(page: Page, goal: object, values: Record<string, number>) {
  await page.locator('.tabbar').waitFor();
  await page.evaluate(
    async ([goal, values]) => {
      const open = indexedDB.open('gym-app');
      const db: IDBDatabase = await new Promise((r) => (open.onsuccess = () => r(open.result)));
      const tx = db.transaction(['settings', 'measurements'], 'readwrite');
      const { metricId } = goal as { metricId: string };
      for (const [date, value] of Object.entries(values)) tx.objectStore('measurements').put({ id: `${metricId}|${date}`, metricId, date, value });
      tx.objectStore('settings').put({ key: 'bodyGoal', value: goal });
      await new Promise((r) => (tx.oncomplete = r));
      db.close();
    },
    [goal, values] as const,
  );
  await page.reload();
}

const GOAL = { metricId: 'thigh', start: 60, target: 85, startDate: '2026-07-06', endDate: '2027-07-05' };
const VALUES = { '2026-07-06': 60, '2026-10-04': 66, '2026-12-18': 71, '2027-03-18': 77 };
const MARCH = new Date(2027, 2, 18, 12);
const openGoal = async (page: Page) => {
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Cel', exact: true }).click();
};
const chart = (page: Page) => page.getByRole('img', { name: /^Wykres celu/ });
const fact = (page: Page, name: string) => page.getByRole('region', { name });

test('„Cel”: percent, what is left, the pace; a touch on the chart', async ({ page }) => {
  await start(page, MARCH);
  await seed(page, GOAL, VALUES);
  await openGoal(page);
  const card = page.getByRole('region', { name: 'Cel: udo' });
  await expect(card.locator('.percent')).toHaveText('68%');
  await expect(card).toHaveAttribute('data-level', '3');
  await expect(chart(page)).toHaveAccessibleName('Wykres celu: udo, teraz 77 cm, start 60 cm, cel 85 cm do 5 lipca 2027. Dotknij, aby zobaczyć pomiar.');
  await expect(card.locator('.target-value')).toHaveText('85cm');
  await expect(fact(page, 'Zostało').locator('b')).toHaveText(['109dni', '8cm']);
  await expect(page.locator('.goal-bars .full')).toHaveCount(17);
  await expect(fact(page, 'Tempo na miesiąc').locator('b')).toHaveText('2cm');
  await expect(page.getByRole('img', { name: '91% potrzebnego tempa' })).toBeVisible();

  // Nothing by itself; the same point again hides it, a finger moved sideways goes on
  const bubble = page.locator('.goal-chart .bubble');
  await expect(bubble).toHaveCount(0);
  const box = (await chart(page).boundingBox())!;
  const at = (x: number) => [box.x + x, box.y + box.height - 70] as const;
  await page.mouse.click(...at(85));
  await expect(bubble).toHaveText('66cm 4 paź 2026');
  await page.mouse.click(...at(85));
  await expect(bubble).toHaveCount(0);
  await page.mouse.move(...at(20));
  await page.mouse.down();
  await expect(bubble).toHaveText('60cm 6 lip 2026');
  await page.mouse.move(...at(205));
  await expect(bubble).toHaveText('77cm 18 mar 2027');
  await page.mouse.up();
  const target = (await page.locator('.goal-chart .target').boundingBox())!;
  await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
  await expect(bubble).toHaveText('85cm 5 lip 2027');
  await expect(card.locator('.target-value')).toHaveCount(0); // it is in the bubble
  await page.getByRole('heading', { level: 1 }).click();
  await expect(bubble).toHaveCount(0);
  await chart(page).press('ArrowLeft');
  await expect(bubble).toContainText('77cm');

  // Adding opens right here, and the goal is up to date after it.
  await page.getByRole('button', { name: 'Dodaj pomiary' }).click();
  const form = page.getByRole('dialog', { name: 'Dodaj pomiary' });
  await expect(form.getByLabel('Udo (cm)')).toHaveValue('77'); // measured today already
  await form.getByLabel('Udo (cm)').fill('78');
  await form.getByRole('button', { name: 'Zapisz' }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Cel', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.percent')).toHaveText('72%');
});

test('the chart draws itself; with reduced motion nothing moves', async ({ page }) => {
  await start(page, MARCH);
  await seed(page, GOAL, VALUES);
  const moving = () => page.locator('.goal-chart svg').evaluate((svg) => svg.getAnimations({ subtree: true }).length);
  await openGoal(page);
  expect(await moving()).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await openGoal(page);
  await expect(chart(page)).toBeVisible();
  expect(await moving()).toBe(0);
});

test('„Cel” going down; it fits on one screen, also on a low one', async ({ page }) => {
  await start(page, MARCH);
  await seed(page, { ...GOAL, metricId: 'weight', start: 65, target: 58 }, { '2026-07-06': 65, '2026-12-18': 63, '2027-03-18': 64 });
  await openGoal(page);
  await expect(page.locator('.percent')).toHaveText('14%');
  // Away from the target: below 0
  await expect(fact(page, 'Tempo na miesiąc').locator('b')).toHaveText('−0,3kg');
  await expect(fact(page, 'Tempo na miesiąc')).toHaveAttribute('data-level', '1');
  for (const size of [{ width: 390, height: 844 }, { width: 390, height: 664 }, { width: 375, height: 667 }]) {
    await page.setViewportSize(size);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
    const button = (await page.getByRole('button', { name: 'Dodaj pomiary' }).boundingBox())!;
    expect(button.y + button.height).toBeLessThan((await page.locator('.tabbar').boundingBox())!.y);
    // The value stands under the target, over the axis
    const [value, target, card] = await Promise.all(['.target-value', '.goal-chart .target', '.goal-card'].map(async (s) => (await page.locator(s).boundingBox())!));
    expect(value!.y).toBeGreaterThanOrEqual(target!.y + target!.height - 1);
    expect(value!.y + value!.height).toBeLessThanOrEqual(card!.y + card!.height - 47);
  }
});

test('„Cel” without a goal, half set, without dates, and ended', async ({ page }) => {
  await start(page);
  await openGoal(page);
  await expect(page.getByText('Nie masz teraz celu')).toBeVisible();
  const before = await place(page);
  await page.getByRole('button', { name: 'Ustaw cel' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cel');
  await chooseMetric(page, 'Udo');
  await openGoal(page);
  await expect(page.getByRole('heading', { name: 'Cel nie jest gotowy' })).toBeVisible();
  expect(await place(page)).toBeCloseTo(before, 0);
  await page.getByRole('button', { name: 'Dokończ ustawianie' }).click();
  await row(page, 'Cel').click();
  await page.getByLabel('Wpisz docelowy obwód (cm)').fill('85');
  await save(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await openGoal(page);
  await expect(page.getByRole('heading', { name: 'Dodaj pierwszy pomiar' })).toBeVisible();
  expect(await place(page)).toBeCloseTo(before, 0);

  await measure(page, '2026-12-21', { Udo: '68' });
  await openGoal(page);
  await expect(page.locator('.percent')).toHaveText('0%');
  expect(await place(page)).toBeCloseTo(before, 0);
  await expect(fact(page, 'Zostało').locator('b')).toHaveText(['17cm']);
  // Measured on 21 December: two weeks later one more is enough
  await expect(fact(page, 'Tempo na miesiąc').locator('p')).toHaveText('pokaże się po pomiarze od 4 sty');
  await expect(page.locator('.dial')).toHaveCount(0);

  await openPage(page);
  await page.getByRole('button', { name: 'Zakończ cel' }).click();
  await page.getByRole('button', { name: 'Zakończ', exact: true }).click();
  await openGoal(page);
  await expect(page.getByRole('region', { name: 'Cel: udo' })).toContainText('Zakończony');
  await expect(fact(page, 'Zostało')).toHaveCount(0);
  expect(await place(page)).toBeCloseTo(before, 0); // the button of the card is in it
  await expect(page.locator('.goal-chart .arrow')).toHaveCount(0);
  await page.getByRole('region', { name: 'Cel: udo' }).getByRole('button', { name: 'Ustaw nowy cel' }).click();
  await expect(page.getByText('Zacznij od wybrania pomiaru.')).toBeVisible();
});

/** The large card in place of the chart. */
const card = (page: Page, name: string | RegExp) => page.getByRole('region', { name });
const place = async (page: Page) => (await page.getByRole('button', { name: 'Dodaj pomiary' }).boundingBox())!.y;
/** The next save fails, as when the phone has no room left. */
const breakSaving = (page: Page, broken: boolean) =>
  page.evaluate((broken) => {
    const own = IDBObjectStore.prototype as IDBObjectStore & { kept?: IDBObjectStore['put'] };
    own.kept ??= own.put;
    own.put = broken ? () => { throw new DOMException('full', 'QuotaExceededError'); } : own.kept;
  }, broken);

test('the goal is reached: a card in place of the chart, gone when the measurement is corrected', async ({ page }) => {
  await start(page, MARCH);
  await seed(page, GOAL, VALUES);
  await openGoal(page);
  const before = await place(page);
  await measure(page, '2027-03-18', { Udo: '85,5' });
  await expect(page.locator('dialog')).toHaveCount(0); // no window about it
  await openGoal(page);
  const reached = card(page, 'Cel zrealizowany: udo');
  await expect(reached.getByRole('img')).toHaveAccessibleName('z 60\u00a0cm do 85,5\u00a0cm');
  await expect(reached.locator('.line')).toHaveText('60 → 85,5\u00a0cm');
  await expect(reached.locator('.edge')).toHaveCount(1); // an arrow in the target
  await expect(reached.getByRole('button')).toHaveText(['Zakończ cel']);
  await expect(page.locator('.goal-chart, .goal-fact')).toHaveCount(0);
  expect(await place(page)).toBeCloseTo(before, 0);

  // It stays until the goal is ended
  await page.reload();
  await openGoal(page);
  await expect(reached).toBeVisible();
  // A mistake corrected: the chart is back; reached once more: the card again
  await measure(page, '2027-03-18', { Udo: '80' });
  await openGoal(page);
  await expect(page.locator('.percent')).toHaveText('80%');
  await expect(reached).toHaveCount(0);
  await measure(page, '2027-03-18', { Udo: '86' });
  await openGoal(page);

  await breakSaving(page, true);
  await reached.getByRole('button', { name: 'Zakończ cel' }).click();
  await expect(reached.getByRole('alert')).toHaveText('Nie udało się zapisać. Spróbuj jeszcze raz.');
  await breakSaving(page, false);
  await reached.getByRole('button', { name: 'Zakończ cel' }).click(); // at once, without a question
  await expect(card(page, 'Cel: udo')).toContainText('Zrealizowany');
  await expect(card(page, 'Cel: udo')).toBeFocused(); // the button is gone
});

test('the last day of the goal: what is missing, no pace, „Dodaj pomiary” stands out', async ({ page }) => {
  await start(page, MARCH);
  await seed(page, { ...GOAL, endDate: '2027-03-19' }, VALUES);
  await openGoal(page);
  const add = page.getByRole('button', { name: 'Dodaj pomiary' });
  await expect(add).not.toHaveClass(/action/);
  const before = await place(page);
  await seed(page, { ...GOAL, endDate: '2027-03-18' }, VALUES);
  await openGoal(page);
  await expect(page.locator('.percent')).toHaveText('68%'); // the usual chart
  await expect(fact(page, 'Zostało')).toHaveCount(0);
  await expect(fact(page, 'Ostatni dzień').locator('.amounts')).toHaveText('brakuje 8cm');
  await expect(page.locator('.goal-bars .full')).toHaveCount(17);
  await expect(fact(page, 'Tempo na miesiąc').locator('b')).toHaveText('2cm');
  await expect(page.locator('.dial .scale')).toHaveCount(1);
  await expect(page.locator('.dial').locator('.part, .needle')).toHaveCount(0);
  await expect(add).toHaveClass(/action/);
  expect(await place(page)).toBeCloseTo(before, 0);
});

test('the date of the goal has passed: extend it, or end it after a question', async ({ page }) => {
  await start(page, MARCH);
  // Put off in an older version of the app: the card shows anyway
  await seed(page, { ...GOAL, endDate: '2027-03-06', lateSeen: true, reachedSeen: true }, VALUES);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dziś');
  await expect(page.locator('dialog')).toHaveCount(0);
  await openGoal(page);
  const late = card(page, 'Termin celu minął: udo');
  await expect(late.locator('.line')).toHaveText('Zabrakło 8 z\u00a025\u00a0cm');
  await expect(late.locator('.edge')).toHaveCount(0);
  await expect(late.getByRole('button')).toHaveText(['Zakończ', 'Przedłuż']);
  const before = await place(page);

  const date = page.getByRole('dialog', { name: 'Data celu' });
  await late.getByRole('button', { name: 'Przedłuż' }).click();
  await save(page); // still the old one
  await expect(date.getByRole('alert')).toHaveText('Data realizacji celu musi dotyczyć przyszłości');
  await date.getByRole('button', { name: 'Anuluj' }).click();
  await expect(late).toBeVisible(); // nothing decided yet

  // „Zakończ” asks in the same card. „Anuluj” stands in its place, so tapped twice it ends nothing
  const ask = card(page, 'Zakończyć cel? Udo');
  const end = (await late.getByRole('button', { name: 'Zakończ' }).boundingBox())!;
  await late.getByRole('button', { name: 'Zakończ' }).focus();
  await page.keyboard.press('Enter');
  await expect(ask).toBeFocused();
  await expect(ask).toHaveAccessibleDescription('Potem nie można go już przedłużyć.');
  await expect(ask.getByRole('button')).toHaveText(['Anuluj', 'Zakończ']);
  expect((await ask.getByRole('button', { name: 'Anuluj' }).boundingBox())!.x).toBeCloseTo(end.x, 0);
  expect(await place(page)).toBeCloseTo(before, 0);
  await ask.getByRole('button', { name: 'Anuluj' }).click();
  await expect(late).toBeVisible();

  // A new date: the chart is back
  await late.getByRole('button', { name: 'Przedłuż' }).click();
  await date.getByLabel('Dzień').fill('2027-07-05');
  await save(page);
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(fact(page, 'Zostało')).toContainText('109');
  await expect(card(page, 'Cel: udo')).toBeFocused();

  await seed(page, { ...GOAL, endDate: '2027-03-06' }, VALUES);
  await openGoal(page);
  await late.getByRole('button', { name: 'Zakończ' }).click();
  await breakSaving(page, true);
  await ask.getByRole('button', { name: 'Zakończ' }).click();
  await expect(ask.getByRole('alert')).toHaveText('Nie udało się zapisać. Spróbuj jeszcze raz.');
  await breakSaving(page, false);
  await ask.getByRole('button', { name: 'Zakończ' }).click();
  await expect(card(page, 'Cel: udo')).toContainText('Zakończony');
  await expect(page.locator('.percent')).toHaveText('68%');
  // The dots go from the last value right up to the target
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await openGoal(page);
  await expect(page.locator('.goal-chart .way')).toHaveCSS('stroke-width', '4px');
  const [way, target] = [(await page.locator('.goal-chart .way').boundingBox())!, (await page.locator('.goal-chart .target').boundingBox())!];
  expect(way.y - target.y - target.height).toBeLessThan(6);
});

test('the date has passed: never measured, further away than at the start, reached after it', async ({ page }) => {
  await start(page, MARCH);
  const late = card(page, 'Termin celu minął: udo');
  await seed(page, { ...GOAL, startDate: null, endDate: '2027-03-06' }, {});
  await openGoal(page);
  await expect(late.locator('.line')).toHaveText('Bez pomiarów');
  await measure(page, '2027-03-05', { Udo: '58' });
  await openGoal(page);
  await expect(late.locator('.line')).toHaveText('Zabrakło 27\u00a0cm');
  await measure(page, '2027-03-18', { Udo: '90' }); // more than the target counts too
  await openGoal(page);
  await expect(card(page, 'Cel zrealizowany: udo').locator('.line')).toHaveText('60 → 90\u00a0cm');
});

/** Ended goals for the thigh; `last`: as it was kept before there was an archive. */
async function seedPast(page: Page, past: object[], last: object | null = null) {
  await page.locator('.tabbar').waitFor();
  await page.evaluate(
    async ([past, last]) => {
      const open = indexedDB.open('gym-app');
      const db = await new Promise<IDBDatabase>((ok, no) => ((open.onsuccess = () => ok(open.result)), (open.onerror = () => no(open.error))));
      const tx = db.transaction(['settings', 'measurements'], 'readwrite');
      tx.objectStore('settings').put({ key: 'pastBodyGoals', value: past });
      if (last) tx.objectStore('settings').put({ key: 'lastBodyGoal', value: last });
      for (const [date, value] of [['2026-07-06', 60], ['2026-09-07', 70], ['2026-10-19', 77.5], ['2026-12-12', 85.5]] as const)
        tx.objectStore('measurements').put({ id: `thigh|${date}`, metricId: 'thigh', date, value });
      await new Promise((ok, no) => ((tx.oncomplete = ok), (tx.onerror = no)));
      db.close();
    },
    [past, last] as const,
  );
  await page.reload();
}
const ENDED = { metricId: 'thigh', start: 60, target: 85, startDate: '2026-07-06', endDate: '2026-12-31', finishedOn: '2026-12-12', reached: true };
const openArchive = async (page: Page) => {
  await tab(page, 'Ustawienia');
  await page.getByRole('button', { name: 'Archiwum celów', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Archiwum celów');
};
const past = (page: Page) => page.locator('.goal-archive li');

test('the archive of goals: the one ended before is in it, with its chart and bubbles; it can only be deleted', async ({ page }) => {
  await start(page);
  await openArchive(page);
  await expect(page.locator('.goal-archive')).toHaveText('Archiwum jest pusteTu trafiają zakończone cele.');

  await seedPast(page, [{ ...ENDED, id: 'b', target: 90, endDate: null, finishedOn: '2026-10-20', reached: false }], ENDED);
  await openArchive(page);
  await expect(past(page)).toHaveText([/^Udo60 → 85,5\u00a0cm, 12 gru 2026/, /^Udo60 → 77,5\u00a0cm, 20 paź 2026/]);
  await expect(past(page).nth(0).getByRole('img', { name: 'Zrealizowany' })).toBeVisible();
  await expect(past(page).nth(1).getByRole('img', { name: 'Zakończony' })).toBeVisible();

  await past(page).nth(1).getByRole('button').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Udo');
  await expect(page.locator('.goal-card h2')).toHaveText('Zakończony');
  await expect(page.locator('.facts li')).toHaveText(['Start 60\u00a0cm · 6\u00a0lip\u00a02026', 'Cel 90\u00a0cm', 'Koniec 77,5\u00a0cm · 20\u00a0paź\u00a02026']);
  await page.getByRole('button', { name: '‹ Archiwum celów' }).click();

  await past(page).nth(0).getByRole('button').click();
  await expect(page.locator('.goal-card .percent')).toHaveText('100%');
  await expect(page.getByRole('button', { name: 'Przywróć' })).toHaveCount(0);
  await chart(page).focus();
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.goal-chart .bubble')).toContainText(/77,5cm.*19 paź 2026/);
  await page.keyboard.press('Escape');
  const box = (await chart(page).boundingBox())!;
  await chart(page).click({ position: { x: 20, y: box.height / 2 } });
  await expect(page.locator('.goal-chart .bubble')).toContainText(/60cm.*6 lip 2026/);

  await page.getByRole('button', { name: 'Usuń' }).click();
  const question = page.getByRole('alertdialog', { name: 'Usunąć cel?' });
  await question.getByRole('button', { name: 'Anuluj' }).click();
  await page.getByRole('button', { name: 'Usuń' }).click();
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(past(page)).toHaveText([/20 paź 2026/]);
  // Its chart was still in „Cel”
  await openGoal(page);
  await expect(page.getByText('Nie masz teraz celu')).toBeVisible();
});

test('a goal goes to the archive when it ends, and stays there when the next one is set', async ({ page }) => {
  await start(page);
  await seedPast(page, [], ENDED);
  await openPage(page);
  await chooseMetric(page, 'Udo');
  await row(page, 'Cel').click();
  await page.getByRole('dialog').getByRole('textbox').fill('90');
  await save(page);
  await page.getByRole('button', { name: 'Zakończ cel' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Zakończ' }).click();
  await openArchive(page);
  await expect(past(page)).toHaveText([/29 gru 2026/, /12 gru 2026/]);
});

test('many goals: what fits on the screen, the others on cards swiped sideways', async ({ page }) => {
  await start(page);
  const many = Array.from({ length: 24 }, (_, i) => ({ ...ENDED, id: `g${i}`, finishedOn: `2026-12-${String(28 - i).padStart(2, '0')}` }));
  await seedPast(page, many);
  for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(size);
    await page.reload();
    await openArchive(page);
    await expect(past(page)).toHaveCount(24);
    const bar = (await page.locator('.tabbar').boundingBox())!;
    const dots = (await page.locator('.dots').boundingBox())!;
    expect(dots.y + dots.height).toBeLessThanOrEqual(bar.y);
    const last = page.locator('.swipe-cards > ul').last();
    await page.locator('.swipe-cards').evaluate((e) => (e.scrollLeft = e.scrollWidth));
    await expect(page.locator('.dots')).toHaveAttribute('aria-label', /^Karta (\d+) z \1$/);
    await last.getByRole('button').last().click();
    await expect(page.locator('.facts')).toContainText('5 gru 2026');
    await page.getByRole('button', { name: '‹ Archiwum celów' }).click();
    await expect(page.locator('.dots')).toHaveAttribute('aria-label', /^Karta (\d+) z \1$/); // the same card
  }
});

test('the page of an ended goal fits on one screen', async ({ page }) => {
  await start(page);
  await seedPast(page, [{ ...ENDED, id: 'a' }]);
  for (const size of [{ width: 390, height: 844 }, { width: 390, height: 664 }, { width: 375, height: 667 }]) {
    await page.setViewportSize(size);
    await page.reload();
    await openArchive(page);
    await past(page).getByRole('button').click();
    const button = (await page.getByRole('button', { name: 'Usuń' }).boundingBox())!;
    expect(button.y + button.height).toBeLessThanOrEqual((await page.locator('.tabbar').boundingBox())!.y);
  }
});
