import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(new URL('../tests/fixtures/example-plan.md', import.meta.url));

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const tab = (page: Page, name: string) => page.locator('.tabbar').getByRole('button', { name }).click();

/** One "Góra" workout (picked from the list, whatever the queue says): a single set of Lat pulldown at `load` × `reps`, then finish early. */
async function quickWorkout(page: Page, load: string, reps: number) {
  await page.getByRole('button', { name: 'Wybierz trening' }).click();
  await page.getByRole('radio', { name: 'Góra' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Zacznij trening' }).click();
  await page.getByRole('button', { name: 'Koniec rozgrzewki' }).click();
  await page.locator('.stepper input').fill(load); // the load is set before the set
  await page.getByRole('button', { name: 'Start serii' }).click();
  await page.clock.fastForward('00:30');
  await page.getByRole('button', { name: 'Koniec serii' }).click();
  await page.locator('.value-row input').fill(String(reps));
  await page.getByRole('button', { name: 'Zapisz serię' }).click();
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Zakończ trening' }).click();
  await page.getByRole('button', { name: 'Tak, zakończ' }).click();
  await page.getByRole('button', { name: 'Gotowe' }).click();
}

test('exercise progress: weekly bars, new record, chart and history', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) }); // Monday
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();

  await quickWorkout(page, '40', 10);
  // A week later, more weight → a record (the first workout is only the baseline).
  await page.clock.fastForward(7 * 24 * 3600 * 1000);
  await page.reload();
  await quickWorkout(page, '42,5', 8);

  await expect(page.locator('.strip-day.on')).toHaveText([/^Pn\d+$/]);
  await tab(page, 'Postępy');
  // The calendar at first glance: a square for each day, two of them with a workout
  await expect(page.locator('.heat .square:not(.ahead)')).toHaveCount(16 * 7 + 1); // Monday today
  await expect(page.locator('.heat .cal-workout')).toHaveCount(2);
  await expect(page.locator('.goal svg .bar')).toHaveCount(2); // two weeks with one workout each
  await expect(page.locator('.goal svg .goal-line')).toHaveCount(1);
  // The chart of the exercise done most often opens that exercise
  const chart = page.getByRole('button', { name: 'Lat pulldown: ostatnio 42,5 kg, +6% od stycznia' });
  await expect(chart.locator('.line')).toHaveCount(1);
  await expect(chart.locator('.break')).toHaveCount(0);
  await chart.click();
  await expect(page.locator('.topbar h1')).toHaveText('Lat pulldown');
  await page.getByRole('button', { name: '‹ Postępy' }).click();
  await page.getByRole('button', { name: /Lat pulldown.*42,5 kg × 8 \(było/ }).click();

  // Opens Postępy → Lat pulldown
  await expect(page.locator('.topbar h1')).toHaveText('Lat pulldown');
  await expect(page.locator('.stat-value')).toHaveText('42,5 kg × 8');
  await expect(page.locator('.chart svg .line')).toHaveCount(1);
  await expect(page.locator('.chart svg .dot')).toHaveCount(2); // circle + record diamond
  await expect(page.locator('.chart svg .record-dot')).toHaveCount(1);
  await expect(page.locator('.chart .end-label')).toHaveText('42,5');
  const history = page.locator('.history li');
  await expect(history).toHaveCount(2);
  await expect(history.first()).toContainText('42,5 kg × 8');
  await expect(history.first().locator('.record')).toHaveText('rekord');

  // Readout on tap (keyboard works the same way)
  // The mouse is still where the row was clicked, maybe over the chart, which would show a value already.
  await page.mouse.move(0, 0);
  await expect(page.locator('.readout')).toHaveCount(0);
  await page.locator('.chart .hit').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.readout')).toContainText('40 kg');

  // Shorter range: chart and history follow, the record stays the best ever
  await page.getByRole('radio', { name: 'Tydzień' }).click();
  await expect(history).toHaveCount(1);
  await expect(page.locator('.chart svg .dot')).toHaveCount(1);
  await page.getByRole('button', { name: 'Wcześniejszy okres' }).click();
  await expect(history).toHaveCount(1);
  await expect(history).toContainText('40 kg × 10');
  await expect(page.getByRole('button', { name: 'Wcześniejszy okres' })).toBeDisabled(); // nothing older
  await page.getByRole('button', { name: 'Późniejszy okres' }).click();
  await expect(history).toContainText('42,5 kg × 8');
  await page.getByRole('radio', { name: '3 mies.' }).click();
  await expect(history).toHaveCount(2);

  // Back to the list; the whole row opens the exercise
  await page.getByRole('button', { name: '‹ Postępy' }).click();
  await page.getByRole('button', { name: /Lat pulldown.*rekord 42,5 kg × 8/ }).click();
  await expect(page.locator('.topbar h1')).toHaveText('Lat pulldown');

  // The tab bar leads to the summary: goal, calendar, number of workouts, records
  await tab(page, 'Postępy');
  await expect(page.locator('.goal')).toContainText('1 z 2');
  const cal = page.getByRole('region', { name: 'Kalendarz treningów' });
  await expect(page.locator('.topbar h1')).toHaveText('Postępy');
  await expect(cal.locator('.day:not(.outside)')).toHaveCount(31); // this month
  await page.getByRole('radio', { name: '3 mies.' }).click();
  await expect(cal.locator('.day:not(.outside)')).toHaveCount(30 + 31 + 31);
  await expect(cal.locator('.day.on')).toHaveCount(2);
  await expect(page.locator('.count-row')).toContainText('2 treningi');
  await page.getByRole('radio', { name: 'Tydzień' }).click();
  await expect(cal.locator('.day')).toHaveCount(7);
  await expect(cal.locator('.day.on')).toHaveText(['11']);
  await expect(page.locator('.count-row')).toContainText('1 trening');
  await page.getByRole('radio', { name: 'Rok' }).click();
  await expect(cal.locator('.day.on')).toHaveCount(2);
  // The workouts open from their number, for the chosen range
  await page.getByRole('radio', { name: 'Tydzień' }).click();
  await page.locator('.count-row').click();
  await expect(page.locator('.topbar h1')).toHaveText('Treningi');
  await expect(page.locator('.workouts li').first()).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.workouts li')).toHaveCount(1);
  await page.getByRole('button', { name: '‹ Postępy' }).click();
  await page.getByRole('button', { name: 'Wcześniejszy okres' }).click();
  await expect(page.locator('.period-nav')).toContainText('4–10 sty 2027');
  await expect(cal.locator('.day.on')).toHaveText(['4']);
  await expect(page.locator('.count-row')).toContainText('1 trening');
  await page.locator('.count-row').click();
  await page.locator('.workouts li').first().getByRole('button').click();
  await expect(page.getByRole('heading', { name: /4 stycznia 2027/ })).toBeVisible();
  await page.getByRole('button', { name: '‹ Wróć' }).click();
  await expect(page.locator('.workouts li')).toHaveCount(1); // back on the list
  await page.getByRole('button', { name: '‹ Postępy' }).click();
  await expect(cal.locator('.day.on')).toHaveText(['4']); // still the earlier week
  await page.getByRole('radio', { name: 'Rok' }).click();
  await page.getByRole('button', { name: /Lat pulldown.*42,5 kg × 8 \(było 40 kg × 10\)/ }).click();
  await expect(page.locator('.topbar h1')).toHaveText('Lat pulldown');
  expect(errors).toEqual([]);
});

test('calendar: a workout day opens its workout, or a list when there were more', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 10, 0, 0) }); // Monday
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await quickWorkout(page, '40', 10);
  await page.clock.fastForward(7 * 24 * 3600 * 1000);
  await page.reload();
  await quickWorkout(page, '42,5', 8);
  await page.clock.fastForward(3 * 3600 * 1000);
  await expect(page.locator('.goal-tick')).toHaveCount(0); // 1 of 2
  await quickWorkout(page, '45', 6);
  await expect(page.locator('.goal-tick')).toBeVisible();
  await tab(page, 'Postępy');

  // This week 2 of 2, the week before 1 of 2: one week in a row
  await expect(page.locator('.goal-now')).toHaveText('2 z 2');
  await expect(page.locator('.goal-parts .full')).toHaveCount(2);
  await expect(page.getByRole('img', { name: 'Cel osiągnięty 1 tydzień z rzędu, w tym roku w 1 tygodniu' })).toBeVisible();
  await expect(page.locator('.streak-ring .met')).toHaveCount(1);

  // The card opens the month: only days with something are filled, no arrow beyond this month
  await page.getByRole('button', { name: 'Treningi: otwórz kalendarz' }).click();
  const month = page.getByRole('dialog', { name: 'Kalendarz' });
  await expect(month.getByRole('heading')).toHaveText('Styczeń 2027');
  await expect(month.locator('.month-day')).toHaveCount(31);
  await expect(month.locator('.month-day.cal-workout')).toHaveText(['4', '11']);
  await expect(month.locator('.legend')).toHaveText('3 treningi0 aktywności');
  await expect(month.getByRole('button', { name: 'Późniejszy miesiąc' })).toHaveCount(0);
  await month.getByRole('button', { name: 'Wcześniejszy miesiąc' }).click();
  await expect(month.getByRole('heading')).toHaveText('Grudzień 2026');
  await expect(month.locator('.legend')).toHaveText('0 treningów0 aktywności');
  await month.getByRole('button', { name: 'Późniejszy miesiąc' }).click();
  await expect(month.getByRole('heading')).toHaveText('Styczeń 2027');
  // A day opens in the same window, its workout on a page; coming back shows the day again
  await month.getByRole('button', { name: 'poniedziałek, 4 stycznia, trening' }).click();
  const day = page.getByRole('dialog', { name: 'Poniedziałek, 4 stycznia' });
  await expect(day.getByRole('heading', { level: 3 })).toHaveText(['Trening']);
  await expect(day.locator('.day-rows')).toContainText('Góra10:00 · 1 min · 1 seria');
  await day.getByRole('button', { name: /Góra/ }).click();
  await expect(page.getByRole('heading', { name: /4 stycznia 2027/ })).toBeVisible();
  await page.getByRole('button', { name: '‹ Wróć' }).click();
  await day.getByRole('button', { name: 'Styczeń' }).click();
  await expect(month.getByRole('button', { name: 'wtorek, 12 stycznia' })).toHaveCount(0); // still to come

  // An empty day: only adding. A new activity is just for that day and shows in the month
  await month.getByRole('button', { name: 'wtorek, 5 stycznia' }).click();
  const tuesday = page.getByRole('dialog', { name: 'Wtorek, 5 stycznia' });
  await expect(tuesday.getByRole('button', { name: 'Edytuj dzień' })).toHaveCount(0);
  await tuesday.getByRole('button', { name: 'Dodaj aktywność' }).click();
  const add = page.getByRole('dialog', { name: 'Dodaj aktywność' });
  await add.getByRole('button', { name: /Nowa aktywność/ }).click();
  await page.getByRole('textbox', { name: 'Nazwa' }).fill('Kajaki');
  await page.getByRole('textbox', { name: 'Czas' }).fill('90');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(tuesday.locator('.day-rows li')).toHaveText(['Kajaki90 min']);
  // The pencil: one in use is added too, then both are taken off, only from this day
  await tuesday.getByRole('button', { name: 'Edytuj dzień' }).click();
  await tuesday.getByRole('button', { name: 'Dodaj aktywność' }).click();
  const inUse = add.locator('li').first();
  const name = await inUse.locator('.activity-name').evaluate((e) => e.firstChild!.textContent!);
  await inUse.getByRole('button').click();
  await expect(tuesday.locator('.day-rows li')).toHaveCount(2);
  await tuesday.getByRole('button', { name: 'Styczeń' }).click();
  await expect(month.locator('.month-day.cal-activity')).toHaveText(['5']);
  await month.getByRole('button', { name: 'wtorek, 5 stycznia, aktywność' }).click();
  await tuesday.getByRole('button', { name: 'Edytuj dzień' }).click();
  await tuesday.getByRole('button', { name: `Usuń: ${name}` }).click();
  await tuesday.getByRole('button', { name: 'Usuń: Kajaki' }).click();
  await expect(tuesday.locator('.day-rows')).toHaveCount(0);
  await tuesday.getByRole('button', { name: 'Styczeń' }).click();
  // Deleting a workout asks first
  await month.getByRole('button', { name: 'poniedziałek, 4 stycznia, trening' }).click();
  await day.getByRole('button', { name: 'Edytuj dzień' }).click();
  await day.getByRole('button', { name: 'Usuń: Góra' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('(1 seria)');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Anuluj' }).click();
  await expect(day.locator('.day-rows li')).toHaveCount(1);
  await day.getByRole('button', { name: 'Gotowe' }).click();
  await day.getByRole('button', { name: 'Styczeń' }).click();
  await month.getByRole('button', { name: 'Zamknij' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const single = page.getByRole('button', { name: /Trening: .*4 stycznia 2027/ });
  const double = page.getByRole('button', { name: /Trening: .*11 stycznia 2027/ });
  const sheet = page.getByRole('dialog');
  const back = page.getByRole('button', { name: '‹ Wróć' });
  await expect(page.getByText('✓ Cel osiągnięty')).toBeVisible(); // 2 of 2 this week
  const hint = page.getByText('Stuknij zielony dzień');
  await expect(hint).toBeVisible();
  for (const range of ['Miesiąc', '3 mies.']) {
    await page.getByRole('radio', { name: range }).click();
    // One workout: straight to it
    await single.click();
    await expect(page.getByRole('heading', { name: /4 stycznia 2027/ })).toBeVisible();
    await back.click();
    await expect(page.getByRole('radio', { name: range })).toBeChecked();
    // Two: choose from the list
    await double.click();
    await expect(sheet.locator('li')).toHaveCount(2);
    await expect(sheet.locator('li').last()).toContainText('10:0'); // the hour tells them apart
    await sheet.getByRole('button', { name: 'Zamknij' }).click();
    await expect(sheet).toHaveCount(0);
  }

  await expect(hint).toHaveCount(0); // known by now

  // A year: a month opens first; months without workouts are not buttons
  await page.getByRole('radio', { name: 'Rok' }).click();
  await expect(page.locator('.cal-month')).toHaveCount(12);
  await expect(page.locator('button.cal-month')).toHaveCount(1);
  await page.getByRole('button', { name: 'styczeń 2027, dni z treningiem: 2' }).click();
  await expect(page.getByRole('radio', { name: 'Miesiąc' })).toBeChecked();
  await expect(page.locator('.period-nav')).toContainText('styczeń 2027');
  await single.click();
  await expect(page.getByRole('heading', { name: /4 stycznia 2027/ })).toBeVisible();
  await back.click();

  // A tap just beside a small square still counts; far from any workout day it does nothing
  await page.getByRole('radio', { name: '3 mies.' }).click();
  const box = (await single.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2 - 100, box.y + box.height / 2);
  await expect(page.locator('.cal-cols')).toBeVisible();
  await page.mouse.click(box.x - 6, box.y + box.height / 2);
  await expect(page.getByRole('heading', { name: /4 stycznia 2027/ })).toBeVisible();
  await back.click();

  // From the list to a workout
  await double.click();
  await sheet.locator('li').last().getByRole('button').click();
  await expect(page.getByText(/42,5 kg × 8/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('a workout of a past day is written down: results from the time before, one changed, no times', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 10, 0, 0) }); // Monday
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await quickWorkout(page, '40', 10);
  await page.clock.fastForward(4 * 24 * 3600 * 1000);
  await page.reload();
  await tab(page, 'Postępy');
  await page.getByRole('button', { name: 'Treningi: otwórz kalendarz' }).click();
  await page.getByRole('button', { name: 'środa, 6 stycznia' }).click();
  const day = page.getByRole('dialog', { name: 'Środa, 6 stycznia' });
  const openForm = async () => {
    await day.getByRole('button', { name: 'Dodaj trening' }).click();
    await page.getByRole('dialog', { name: 'Dodaj trening' }).getByRole('button', { name: /Góra/ }).click();
  };
  await openForm();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Góra');
  const row = page.locator('.past-page .day-row', { hasText: 'Lat pulldown' });
  await expect(row).toContainText('40 kg × 10');

  // One set corrected, one added (a copy of the last); a wrong value is not taken
  await row.click();
  const sets = page.getByRole('dialog', { name: 'Lat pulldown' });
  await sets.getByRole('button', { name: '+ Seria' }).click();
  const second = sets.getByRole('group', { name: 'Seria 2' });
  await expect(second.getByLabel('Ciężar (kg)')).toHaveValue('40');
  await second.getByLabel('Powtórzenia').fill('');
  await sets.getByRole('button', { name: 'Zapisz' }).click();
  await expect(sets.getByRole('alert')).toContainText('Seria 2: Wpisz powtórzenia');
  await second.getByLabel('Powtórzenia').fill('8');
  await sets.getByRole('button', { name: '+ Seria' }).click();
  await sets.getByRole('button', { name: 'Usuń serię 3' }).click();
  await sets.getByRole('button', { name: 'Zapisz' }).click();
  await expect(row).toContainText('40 kg × 10, 8');

  // Going back asks first, for something was typed
  await page.getByRole('button', { name: '‹ 6 stycznia' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Zostań' }).click();
  await expect(row).toContainText('40 kg × 10, 8');

  // Without the hour: neither it nor any duration is made up
  await page.getByRole('button', { name: 'Zapisz trening' }).click();
  await expect(day.locator('.day-rows li')).toHaveText(['Góra2 serie']);
  await day.getByRole('button', { name: /Góra/ }).click();
  await expect(page.getByText('Dodany później, więc bez czasów.')).toBeVisible();
  await expect(page.getByText('Czas treningu')).toHaveCount(0);
  await expect(page.getByText(/^seria \d/)).toHaveCount(0);
  await page.getByRole('button', { name: '‹ Wróć' }).click();

  // A second one, from the pencil, with its hour
  await day.getByRole('button', { name: 'Edytuj dzień' }).click();
  await openForm();
  await page.getByLabel('Godzina').fill('17:30');
  await page.getByRole('button', { name: 'Zapisz trening' }).click();
  await expect(day.locator('.day-rows li')).toHaveCount(2);
  await expect(day.locator('.day-rows')).toContainText('17:30 · 1 seria');
  expect(errors).toEqual([]);
});

test('body measurements: add, replace on same day, chart, custom metric', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 9, 0, 0) });
  await page.goto('/');
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Ciało' }).click();

  const form = page.locator('.card', { hasText: 'Dodaj pomiary' });
  const date = form.locator('input[type=date]');
  await date.fill('2027-01-01');
  await form.getByLabel('Waga ciała (kg)').fill('62,4');
  await form.getByLabel('Talia (cm)').fill('70');
  await form.getByRole('button', { name: 'Zapisz pomiary' }).click();
  await expect(form.getByText('Zapisano 2 pomiary.')).toBeVisible();

  await date.fill('2027-01-04');
  await form.getByLabel('Waga ciała (kg)').fill('62');
  await form.getByRole('button', { name: 'Zapisz pomiary' }).click();
  await form.getByLabel('Waga ciała (kg)').fill('61,8'); // same day → replaces 62
  await form.getByRole('button', { name: 'Zapisz pomiary' }).click();

  const weight = page.locator('.card', { has: page.getByRole('heading', { name: 'Waga ciała' }) });
  await expect(weight.locator('.metric-value')).toHaveText('61,8 kg');
  await expect(weight).toContainText('−0,6 kg od poprzedniego');
  await expect(weight.locator('svg .line')).toHaveCount(1);
  await weight.getByRole('button', { name: 'Wpisy (2)' }).click();

  await form.getByLabel('Talia (cm)').fill('abc');
  await form.getByRole('button', { name: 'Zapisz pomiary' }).click();
  await expect(form.getByText('Zła wartość: Talia')).toBeVisible();

  await page.getByRole('button', { name: '+ Własny pomiar' }).click();
  await page.getByLabel('Nazwa pomiaru').fill('Łydka');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(page.locator('.card', { hasText: 'Bez pomiarów' })).toContainText('Łydka');
  await expect(form.getByLabel('Łydka (cm)')).toBeVisible();

  await page.reload();
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Ciało' }).click();
  await expect(weight.locator('.metric-value')).toHaveText('61,8 kg');
  expect(errors).toEqual([]);
});

/** A JPEG made in the browser, `w`×`h` px — no image files in the repo. */
async function makeJpeg(page: Page, w: number, h: number, color: string): Promise<Buffer> {
  const b64 = await page.evaluate(
    ([w, h, color]) => {
      const c = document.createElement('canvas');
      c.width = w as number;
      c.height = h as number;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = color as string;
      ctx.fillRect(0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.9).split(',')[1]!;
    },
    [w, h, color],
  );
  return Buffer.from(b64, 'base64');
}

test('photos: add (scaled down), compare now vs 3 months ago, change date, delete', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 4, 1, 9, 0, 0) }); // 1 May 2027
  await page.goto('/');
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Ciało' }).click();

  const add = page.locator('.card', { hasText: 'Dodaj zdjęcie' });
  const file = add.locator('input[type=file]');
  for (const [date, color] of [
    ['2027-01-15', '#a33'],
    ['2027-02-03', '#3a3'],
    ['2027-05-01', '#33a'],
  ] as const) {
    await add.locator('input[type=date]').fill(date);
    await file.setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: await makeJpeg(page, 2400, 3200, color) });
    await expect(add.getByText(/^Dodano: przód/)).toBeVisible();
  }
  await add.getByRole('radio', { name: 'Bok' }).click();
  await file.setInputFiles({ name: 'side.jpg', mimeType: 'image/jpeg', buffer: await makeJpeg(page, 600, 800, '#888') });
  await expect(add.getByText(/^Dodano: bok/)).toBeVisible();

  // Stored scaled to ≤ 2000 px with a ≤ 400 px thumbnail; small photos are not upscaled.
  const sizes = await page.evaluate(async () => {
    const open = indexedDB.open('gym-app');
    const db: IDBDatabase = await new Promise((r) => (open.onsuccess = () => r(open.result)));
    const all: { pose: string; width: number; height: number; mime: string; thumb: ArrayBuffer }[] = await new Promise((r) => {
      const req = db.transaction('photos').objectStore('photos').getAll();
      req.onsuccess = () => r(req.result);
    });
    db.close();
    return Promise.all(
      all.map(async (p) => {
        const t = await createImageBitmap(new Blob([p.thumb], { type: p.mime }));
        return `${p.pose} ${p.width}x${p.height} thumb ${t.width}x${t.height}`;
      }),
    );
  });
  expect(sizes.sort()).toEqual([
    'front 1500x2000 thumb 300x400',
    'front 1500x2000 thumb 300x400',
    'front 1500x2000 thumb 300x400',
    'side 600x800 thumb 300x400',
  ]);

  // Compare: default "now vs 3 months ago" = 1 May vs the photo nearest to 1 Feb (3 Feb).
  const compare = page.locator('.card', { hasText: 'Porównanie' });
  await expect(compare.locator('figcaption')).toHaveText(['3 lutego 2027', '1 maja 2027']);
  await compare.getByLabel('Wcześniej').selectOption('2027-01-15');
  await expect(compare.locator('figcaption').first()).toHaveText('15 stycznia 2027');
  await compare.getByRole('button', { name: 'Teraz vs 3 miesiące temu' }).click();
  await expect(compare.locator('figcaption').first()).toHaveText('3 lutego 2027');
  await compare.getByRole('radio', { name: 'Bok' }).click();
  await expect(compare.getByText(/co najmniej dwa zdjęcia/)).toBeVisible();

  // Edit a photo: tap it in the gallery (or in the comparison)
  await expect(page.getByText(/Stuknij zdjęcie, żeby zmienić/)).toBeVisible();
  await page.getByRole('button', { name: 'Edytuj zdjęcie: Przód, 15 stycznia 2027' }).click();
  await expect(page.getByRole('heading', { name: 'Edytuj zdjęcie' })).toBeVisible();

  // Pose and date are saved at once
  await page.getByRole('radio', { name: 'Tył' }).click();
  await expect(page.getByText('Zapisano: tył.')).toBeVisible();
  await page.getByLabel('Data zdjęcia').fill('2027-01-20');
  await expect(page.getByText('Zapisano datę: 20 stycznia 2027.')).toBeVisible();

  // Replace the picture: a new, wider image; date and pose stay
  const shown = () => page.locator('.full-photo').evaluate((img: HTMLImageElement) => `${img.naturalWidth}x${img.naturalHeight}`);
  await expect.poll(shown).toBe('1500x2000');
  await page.locator('input[type=file]').setInputFiles({ name: 'new.jpg', mimeType: 'image/jpeg', buffer: await makeJpeg(page, 800, 600, '#3a3') });
  await expect(page.getByText('Zdjęcie zamienione.')).toBeVisible();
  await expect.poll(shown).toBe('800x600');
  await page.getByRole('button', { name: '‹ Postępy' }).click();
  await expect(page.getByRole('button', { name: 'Edytuj zdjęcie: Tył, 20 stycznia 2027' })).toBeVisible();

  // Delete (asks first; "Anuluj" keeps it)
  await page.getByRole('button', { name: 'Edytuj zdjęcie: Tył, 20 stycznia 2027' }).click();
  await page.getByRole('button', { name: 'Usuń zdjęcie' }).click();
  await page.getByRole('button', { name: 'Anuluj' }).click();
  await page.getByRole('button', { name: 'Usuń zdjęcie' }).click();
  await page.getByRole('button', { name: 'Tak, usuń zdjęcie' }).click();
  await expect(page.locator('.thumb')).toHaveCount(3);

  // Also from the comparison: tapping a compared photo opens the editor
  await page.locator('.compare').getByRole('button').first().click();
  await expect(page.getByRole('heading', { name: 'Edytuj zdjęcie' })).toBeVisible();
  expect(errors).toEqual([]);
});
