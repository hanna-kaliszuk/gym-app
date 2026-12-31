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
  const form = page.locator('.card', { hasText: 'Dodaj pomiary' });
  await form.locator('input[type=date]').fill(date);
  for (const [name, value] of Object.entries(values)) await form.getByLabel(name).fill(value);
  await expect(form.locator('input[type=date]')).toHaveValue(date);
  await form.getByRole('button', { name: 'Zapisz pomiary' }).click();
  await expect(form.getByText('Zapisano')).toBeVisible();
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
  await page.getByRole('button', { name: 'Zdecyduję później' }).click();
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
  await expect(page.locator('.metric-value')).toHaveText('68 cm'); // the measurements stay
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

test('more than five measurements: the others on the next card, with the chosen one in view', async ({ page }) => {
  await start(page);
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Pomiary' }).click();
  await page.getByRole('button', { name: '+ Własny pomiar' }).click();
  await page.getByLabel('Nazwa pomiaru').fill('Łydka');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await openPage(page);
  await row(page, 'Pomiar').click();
  await expect(page.locator('.swipe-cards ul').first().getByRole('radio')).toHaveCount(5);
  await page.locator('.swipe-cards').evaluate((e) => (e.scrollLeft = e.scrollWidth));
  await page.getByRole('radio', { name: 'Łydka' }).click();
  await expect(row(page, 'Pomiar')).toHaveText('Łydka');
  await row(page, 'Pomiar').click();
  await expect(page.getByRole('radio', { name: 'Łydka' })).toBeInViewport();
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

  await page.getByRole('button', { name: 'Dodaj pomiary' }).click();
  await expect(page.getByRole('tab', { name: 'Pomiary' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Zapisz pomiary' })).toBeVisible();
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
  }
});

test('„Cel” without a goal, half set, without dates, and ended', async ({ page }) => {
  await start(page);
  await openGoal(page);
  await expect(page.getByText('Nie masz teraz celu')).toBeVisible();
  await page.getByRole('button', { name: 'Ustaw cel' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cel');
  await chooseMetric(page, 'Udo');
  await openGoal(page);
  await page.getByRole('button', { name: 'Dokończ ustawianie' }).click();
  await row(page, 'Cel').click();
  await page.getByLabel('Wpisz docelowy obwód (cm)').fill('85');
  await save(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await openGoal(page);
  await expect(page.getByText('Dodaj pierwszy pomiar')).toBeVisible();

  await measure(page, '2026-12-21', { Udo: '68' });
  await openGoal(page);
  await expect(page.locator('.percent')).toHaveText('0%');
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
  await page.getByRole('button', { name: 'Ustaw nowy cel' }).click();
  await expect(page.getByText('Zacznij od wybrania pomiaru.')).toBeVisible();
});

test('the goal is reached: asked once, after saving the measurement', async ({ page }) => {
  await start(page, MARCH);
  await seed(page, GOAL, VALUES);
  await measure(page, '2027-03-18', { Udo: '85,5' });
  const dialog = page.getByRole('alertdialog', { name: 'Cel osiągnięty' });
  await expect(dialog).toContainText('Udo: 85,5 cm, cel 85 cm.');
  await dialog.getByRole('button', { name: 'Jeszcze nie' }).click();
  await expect(dialog).toHaveCount(0);
  await openGoal(page);
  await expect(page.locator('.percent')).toHaveText('100%');
  await expect(page.locator('.goal-chart .arrow')).toHaveCount(1);
  await expect(page.getByRole('img', { name: 'Tempo wystarcza' })).toBeVisible();
  await page.reload();
  await page.locator('.tabbar').waitFor();
  await expect(dialog).toHaveCount(0);

  // A corrected value, then reached once more: asked again
  await measure(page, '2027-03-18', { Udo: '80' });
  await measure(page, '2027-03-18', { Udo: '86' });
  await dialog.getByRole('button', { name: 'Zakończ' }).click();
  await expect(dialog).toHaveCount(0);
  await openGoal(page);
  await expect(page.getByRole('region', { name: 'Cel: udo' })).toContainText('Zrealizowany');
});

test('the date of the goal has passed: extend it, or decide later', async ({ page }) => {
  await start(page, MARCH);
  await seed(page, { ...GOAL, endDate: '2027-03-06' }, VALUES);
  const dialog = page.getByRole('alertdialog', { name: 'Termin celu minął' });
  await expect(dialog).toContainText('Udo: 77 cm, cel 85 cm do 6 mar 2027. To 68% drogi.');
  await dialog.getByRole('button', { name: 'Przedłuż' }).click();
  const date = page.getByRole('dialog', { name: 'Data celu' });
  await save(page); // still the old one
  await expect(date.getByRole('alert')).toHaveText('Data realizacji celu musi dotyczyć przyszłości');
  await date.getByRole('button', { name: 'Anuluj' }).click();
  await expect(dialog).toBeVisible(); // nothing decided yet
  await dialog.getByRole('button', { name: 'Przedłuż' }).click();
  await date.getByLabel('Dzień').fill('2027-07-05');
  await save(page);
  await expect(page.locator('dialog')).toHaveCount(0);
  await openGoal(page);
  await expect(fact(page, 'Zostało')).toContainText('109');

  await seed(page, { ...GOAL, endDate: '2027-03-06' }, VALUES);
  await dialog.getByRole('button', { name: 'Zdecyduję później' }).click();
  await expect(dialog).toHaveCount(0);
  await openGoal(page);
  await expect(fact(page, 'Po terminie').locator('b')).toHaveText(['12dni', '8cm']);
  await page.reload();
  await page.locator('.tabbar').waitFor();
  await expect(dialog).toHaveCount(0);
});
