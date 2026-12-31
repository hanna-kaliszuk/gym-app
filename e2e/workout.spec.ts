import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(new URL('../tests/fixtures/example-plan.md', import.meta.url));

/** Fails the test on any console error (incl. CSP violations) or uncaught exception. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function importExample(page: Page) {
  await expect(page.getByText('Zacznij od planu')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles(fixture);
  await expect(page.getByText('Podgląd importu')).toBeVisible();
  await expect(page.locator('.facts')).toContainText('Góra, Dół, Extra');
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
}

const timer = (page: Page) => page.locator('.timer-digits');

/** The card of the coming set, in a rest: how many times, and the load. */
const nextSet = (page: Page) => ({ next: page.locator('.next-value'), restLoad: page.locator('.next-set .load-box input') });

/** Any plan on any day: the round button at the bottom. */
async function startPlan(page: Page, name: string) {
  await page.getByRole('button', { name: 'Wybierz trening' }).click();
  await page.getByRole('radio', { name }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Zacznij trening' }).click();
}

/**
 * The timer shows `expected` ('m:ss') give or take SLACK seconds: the test clock also runs in real
 * time between steps, so on a slow machine (CI) a second or more passes before the timer is read.
 */
const SLACK = 8;
async function expectTimer(page: Page, expected: string, direction: 'up' | 'down') {
  const seconds = (t: string) => t.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  await expect
    .poll(
      async () => {
        const late = (seconds(await timer(page).innerText()) - seconds(expected)) * (direction === 'up' ? 1 : -1);
        return late >= 0 && late <= SLACK;
      },
      { message: `timer about ${expected}, counting ${direction}` },
    )
    .toBe(true);
}

test('full workout: warm-up, sets, rest +10 s, overtime, reload mid-set, summary', async ({ page }) => {
  const errors = watchErrors(page);
  const { next, restLoad } = nextSet(page);
  // Monday 2027-01-04 18:00 local — plan "Góra" is first in the queue.
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) });
  await page.goto('/');
  await importExample(page);

  await expect(page.locator('.start-card h2')).toHaveText('Plan Góra');
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await expect(page.locator('.ex-name')).toHaveText('Rozgrzewka');
  await page.clock.fastForward('05:00');
  await expectTimer(page, '5:00', 'up');
  await page.getByRole('button', { name: 'Koniec rozgrzewki' }).click();

  // Set 1 (first time: weight is entered by hand, target = lower limit 8)
  await expect(page.locator('.timer-label')).toHaveText('Przerwa · seria 1/3');
  // The name on top, only the target under the timer: no workout time, plan name or exercise number
  await expect(page.locator('.timer-card > :first-child')).toHaveText('Lat pulldown');
  await expect(page.locator('.timer-card > p')).toHaveCount(0); // the target is in the card of the next set
  await expect(page.locator('.next-line')).toHaveText('Następne Assisted dip'); // the name only
  await expect(next).toHaveText('8 ×');
  await expect(restLoad).toHaveValue('');
  await page.getByRole('button', { name: 'Start serii' }).click();
  await page.clock.fastForward('00:40');
  await expectTimer(page, '0:40', 'up');
  await page.getByRole('button', { name: 'Koniec serii' }).click();

  // Saving the set is a window over the rest, which already counts and shows the next set
  const sheet = page.getByRole('dialog', { name: 'Zapisz serię' });
  await expect(sheet.getByRole('heading')).toHaveText('Lat pulldown seria 1/3');
  await expect(sheet.locator('.set-window')).toContainText('Cel 8');
  await expect(page.locator('.timer-label')).toHaveText('Przerwa · seria 2/3');
  await expectTimer(page, '1:30', 'down');
  // "Później" leaves it for a moment; the main button brings it back, a tap outside does not close it
  await sheet.getByRole('button', { name: 'Później' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('.next-set')).toHaveCount(0); // first this set, then the next one
  await page.getByRole('button', { name: 'Zapisz serię' }).click();
  await page.mouse.click(100, 100);
  await expect(sheet).toBeVisible();
  const [load, reps] = [sheet.locator('.load-box input'), page.locator('.value-row input')];
  await expect(load).toHaveValue('');
  await expect(reps).toHaveValue('8');
  // Always 6–12, all in view on this phone
  const row = page.locator('.value-row');
  await expect(row.locator('button')).toHaveText(['6', '7', '9', '10', '11', '12']);
  await expect(reps).toBeInViewport({ ratio: 1 });
  expect(await row.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  // Saving without a load: no other window, the field itself is marked and ready to type
  await page.getByRole('button', { name: 'Zapisz serię' }).click();
  await expect(sheet.getByRole('alert')).toHaveText('Wpisz ciężar');
  await expect(page.locator('dialog')).toHaveCount(1);
  await expect(load).toBeFocused();
  await expect(load).toHaveAttribute('aria-invalid', 'true');
  await load.fill('42,5'); // comma accepted
  await expect(load).toHaveAttribute('aria-invalid', 'false');
  await page.getByRole('button', { name: '9', exact: true }).click(); // one tap in the row
  await page.getByRole('button', { name: 'Zapisz serię' }).click();

  // Rest: counts down from 90 s, +10 s twice, then overtime
  await expectTimer(page, '1:30', 'down');
  await page.getByRole('button', { name: '+10 s' }).click();
  await page.getByRole('button', { name: '+10 s' }).click();
  await expectTimer(page, '1:50', 'down');
  await page.clock.fastForward('02:00');
  await expect(timer(page)).toHaveText(/\+0:1\d/);
  await expect(page.locator('.timer-label')).toHaveText('Przerwa · seria 2/3');

  // "Close the app" during the rest and come back: nothing lost
  await page.reload();
  await expect(page.locator('.timer-label')).toHaveText('Przerwa · seria 2/3');
  await expect(next).toHaveText('9 ×'); // first time: the load and result of set 1
  await expect(restLoad).toHaveValue('42,5');
  await expect(page.getByRole('button', { name: 'Popraw serię 1: 9 × 42,5 kg' })).toBeVisible();

  // Set 2, with a reload in the middle of the set
  await page.getByRole('button', { name: 'Start serii' }).click();
  // Wait until the set is shown as started (= saved) before "closing the app".
  await expect(page.locator('.timer-label')).toHaveText('Seria 2/3');
  await expect(page.locator('.set-goal')).toHaveText('Cel 9 × 42,5 kg');
  await expect(page.locator('.set-table tbody tr')).toHaveCount(3); // the table stays during a set too
  await page.clock.fastForward('00:20');
  await page.reload();
  await page.clock.fastForward('00:15');
  await expect(page.locator('.timer-label')).toHaveText('Seria 2/3');
  await expectTimer(page, '0:35', 'up');
  await page.getByRole('button', { name: 'Koniec serii' }).click();
  // Keeps the load used in this workout; after a set it is only a line of text
  const loadLine = page.locator('.load-line');
  await expect(loadLine).toContainText('Ciężar 42,5 kg');
  await expect(load).toHaveCount(0);
  await expect(reps).toHaveValue('9');
  await page.locator('.value-row').getByRole('button', { name: '8', exact: true }).click();
  await page.getByRole('button', { name: 'Zapisz serię' }).click();

  // The coming set is marked in the table
  await expect(page.locator('.set-table [aria-current] th')).toHaveText('3');

  // Correct a saved set
  await page.getByRole('button', { name: 'Popraw serię 1' }).click();
  await expect(page.locator('.value-row input')).toBeInViewport({ ratio: 1 });
  await page.locator('.value-row').getByRole('button', { name: '12' }).click();
  await expect(page.locator('.value-row input')).toHaveValue('12');
  await page.locator('.value-row input').fill('10');
  await page.getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Popraw serię 1: 10 × 42,5 kg' })).toBeVisible();

  // The load of the next set can be changed during the rest already (+2,5 kg)
  await page.getByRole('button', { name: 'zwiększ' }).click();
  await expect(restLoad).toHaveValue('45');
  await expect(next).toHaveText('8 ×'); // the target follows
  // Closing the app does not lose it, during the rest or during the set
  await page.reload();
  await expect(restLoad).toHaveValue('45');
  await expect(next).toHaveText('8 ×');

  // "Start serii" during the countdown starts set 3 right away
  await page.clock.fastForward('00:10');
  await page.getByRole('button', { name: 'Start serii' }).click();
  await expect(page.locator('.timer-label')).toHaveText('Seria 3/3');
  await page.reload();
  await page.getByRole('button', { name: 'Koniec serii' }).click();
  await expect(loadLine).toContainText('Ciężar 45 kg'); // as set during the rest
  // The last set: the window is about it, the rest behind already about the next exercise
  await expect(sheet).toContainText('Lat pulldown seria 3/3');
  await expect(page.locator('.ex-name')).toHaveText('Assisted dip');
  // The table under the window still has the sets of the exercise being saved
  await expect(page.locator('.set-table caption')).toHaveText('Lat pulldown');
  await expect(page.locator('.set-table tbody tr')).toHaveText([/10 × 42,5 kg/, /8 × 42,5 kg/, /–/]);
  await expect(page.locator('.set-table [aria-current] th')).toHaveText('3');
  // A mistake can still be corrected: the pencil opens the field
  await loadLine.getByRole('button', { name: 'Zmień ciężar' }).click();
  await expect(load).toHaveValue('45');
  await load.fill('47,5');
  await page.getByRole('button', { name: 'Zapisz serię' }).click();

  // Planned sets done → the whole screen is about the next exercise, with its rest (120 s)
  await expect(page.locator('.ex-name')).toHaveText('Assisted dip');
  await expect(page.locator('.timer-label')).toHaveText('Przerwa · seria 1/3');
  await expect(page.locator('.next-line')).toHaveText('Następne Push-up');
  await expectTimer(page, '2:00', 'down');
  // Before another exercise the card only sets its load
  await expect(page.locator('.next-set')).toContainText('Następna seria wspomaganie');
  await expect(next).toHaveCount(0);
  // The last set can be corrected, and an extra one added, under "Więcej"
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Popraw ostatnią serię' }).click();
  await expect(page.getByRole('heading', { name: 'Lat pulldown Popraw serię 3' })).toBeVisible();
  await expect(page.getByRole('dialog').locator('.load-box input')).toHaveValue('47,5');
  await page.getByRole('button', { name: 'Anuluj' }).click();
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Seria dodatkowa: Lat pulldown' }).click();
  await expect(page.locator('.ex-name')).toHaveText('Lat pulldown');
  await expect(page.locator('.timer-label')).toHaveText('Seria dodatkowa');
  await page.getByRole('button', { name: 'Koniec serii' }).click();
  await page.getByRole('button', { name: 'Zapisz serię' }).click();

  // Next exercise
  await expect(page.locator('.ex-name')).toHaveText('Assisted dip');
  await page.getByRole('button', { name: 'Start serii' }).click();
  await expect(page.locator('.timer-label')).toHaveText('Seria 1/3');
  await expect(page.getByRole('button', { name: '+10 s' })).toHaveCount(0); // no rest to lengthen

  // Finish early, without the set that is running
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Zakończ trening' }).click();
  await expect(page.getByText('Assisted dip, seria 1/3 nie jest jeszcze zapisana.')).toBeVisible();
  await page.getByRole('button', { name: 'Zakończ bez niej' }).click();
  await expect(page.getByText('Trening zakończony')).toBeVisible();
  await expect(page.getByText(/Zakończony wcześniej/)).toBeVisible();
  // The sets are one tap away and can still be corrected
  await page.getByRole('button', { name: 'Przejrzyj serie' }).click();
  await expect(page.getByText('Lat pulldown')).toBeVisible();
  await page.getByRole('button', { name: 'Popraw' }).nth(1).click();
  await page.locator('.value-row input').fill('7');
  await page.getByRole('button', { name: 'Zapisz poprawkę' }).click();
  await expect(page.getByText('2. 7 × 42,5 kg')).toBeVisible();
  await page.getByRole('button', { name: '‹ Podsumowanie' }).click();
  await page.getByRole('button', { name: 'Gotowe' }).click();

  await expect(page.locator('.goal-head')).toContainText('1 z 2');
  await expect(page.locator('.start-card')).toHaveText('Trening zrobionyNastępny: Plan Dół, piątek');
  await expect(page.getByRole('button', { name: 'Zacznij trening' })).toHaveCount(0);
  // Another one can still be started: the next one first, then as their turns come, without a day last
  await page.getByRole('button', { name: 'Wybierz trening' }).click();
  await expect(page.getByRole('radio')).toHaveText([/^Plan Dół.*następny/, /^Plan Góra/, /^Plan Extra/]);
  await expect(page.getByRole('radio', { checked: true })).toHaveText(/^Plan Dół/);
  await page.getByRole('dialog').getByRole('button', { name: 'Anuluj' }).click();
  expect(errors).toEqual([]);
});

test('every set has its own target: its last result + 1; a new load sets the target of the next sets', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) });
  await page.goto('/');
  await importExample(page);
  const { next, restLoad } = nextSet(page);
  /** The coming set, as the card of the rest says it. */
  const expectNext = async (reps: number, load: string) => {
    await expect(next).toHaveText(`${reps} ×`);
    await expect(restLoad).toHaveValue(load);
  };
  const begin = async () => {
    await startPlan(page, 'Góra');
    await page.getByRole('button', { name: 'Koniec rozgrzewki' }).click();
  };
  const doSet = async (reps: string) => {
    await page.getByRole('button', { name: 'Start serii' }).click();
    await page.getByRole('button', { name: 'Koniec serii' }).click();
    await page.locator('.value-row input').fill(reps);
    await page.getByRole('button', { name: 'Zapisz serię' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };

  await begin();
  await restLoad.fill('40');
  for (const reps of ['10', '9', '8']) await doSet(reps);
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Zakończ trening' }).click();
  await page.getByRole('button', { name: 'Zakończ', exact: true }).click();
  await page.getByRole('button', { name: 'Gotowe' }).click();

  await page.getByRole('button', { name: 'Plany', exact: true }).click();
  await page.locator('.plan-week').getByRole('button', { name: /Góra/ }).first().click();
  await page.getByRole('button', { name: /^Plan Góra/ }).click();
  await page.locator('.plan-page li:has(.item-no)').getByRole('button').first().click();
  await expect(page.getByRole('dialog')).toContainText(/Następny cel: 11,\s10,\s9\s×\s40\skg\./);
  await page.getByRole('dialog').getByRole('button', { name: 'Anuluj' }).click();
  await page.getByRole('button', { name: 'Dziś', exact: true }).click();

  await page.clock.setSystemTime(new Date(2027, 0, 11, 18, 0, 0));
  await begin();
  await expectNext(11, '40');
  await page.getByRole('button', { name: 'Start serii' }).click();
  await page.getByRole('button', { name: 'Koniec serii' }).click();
  const sheet = page.getByRole('dialog', { name: 'Zapisz serię' });
  await expect(sheet).toContainText('Cel 11');
  await expect(page.locator('.timer-label')).toHaveText('Przerwa · seria 2/3'); // behind the window: already the next set
  await expect(page.locator('.value-row input')).toHaveValue('11');
  await page.getByRole('button', { name: 'Zapisz serię' }).click();
  await expectNext(10, '40');
  await page.getByRole('button', { name: 'zwiększ' }).click();
  await expectNext(8, '42,5');
  await doSet('9');
  await expectNext(9, '42,5'); // the third one: what was done with the new load
  await page.getByRole('button', { name: 'zmniejsz' }).click();
  await expectNext(9, '40'); // back to the planned load: its own target

  // The load changed only in the window: the target and the picked reps follow it too
  await page.getByRole('button', { name: 'Start serii' }).click();
  await page.getByRole('button', { name: 'Koniec serii' }).click();
  await sheet.getByRole('button', { name: 'Zmień ciężar' }).click();
  await sheet.getByRole('button', { name: 'zwiększ' }).click();
  await sheet.getByRole('button', { name: 'zwiększ' }).click();
  await expect(sheet).toContainText('Cel 8');
  await expect(page.locator('.value-row input')).toHaveValue('8');
  // but a result already picked stays
  await sheet.getByRole('button', { name: '10', exact: true }).click();
  await sheet.getByRole('button', { name: 'zmniejsz' }).click();
  await expect(sheet).toContainText('Cel 9');
  await expect(page.locator('.value-row input')).toHaveValue('10');
  await page.getByRole('button', { name: 'Zapisz serię' }).click();
  await expect(page.locator('.ex-name')).toHaveText('Assisted dip');
});

test('any exercise can be chosen from the list under "Więcej"; the one left comes back', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await importExample(page);
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const openList = async (count: string) => {
    await button('Więcej').click();
    await button(`Ćwiczenia ${count}`).click();
  };
  const doSet = async (load: string, reps: string) => {
    if (load) await page.locator('.next-set .load-box input').fill(load);
    await button('Start serii').click();
    await button('Koniec serii').click();
    await page.locator('.value-row input').fill(reps);
    await button('Zapisz serię').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  const name = page.locator('.ex-name');
  const label = page.locator('.timer-label');

  await startPlan(page, 'Góra');
  await button('Koniec rozgrzewki').click();
  await doSet('40', '10');
  // The machine is taken: Push-up instead
  await openList('0 z 3');
  await expect(button('Lat pulldown, do zrobienia, serie 1/3')).toHaveAttribute('aria-current', 'step');
  for (const row of await page.locator('.exercise-list button').all()) await expect(row).toBeInViewport({ ratio: 1 });
  await button('Push-up, do zrobienia, serie 0/2').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(name).toHaveText('Push-up');
  await expect(label).toHaveText('Przerwa · seria 1/2');
  await expect(page.locator('.next-line')).toHaveText('Następne Lat pulldown');

  // Not during a set, nor before it is saved
  await button('Start serii').click();
  await expect(label).toHaveText('Seria 1/2');
  await openList('0 z 3');
  await expect(page.getByText('Najpierw zakończ i zapisz bieżącą serię.')).toBeVisible();
  await expect(button(/^Lat pulldown/)).toBeDisabled();
  await button('Wróć').click();
  await button('Zamknij').click();
  await button('Koniec serii').click();
  await button('Zapisz serię').click();
  await doSet('', '12');

  // Back to the one left, where it was: its second set, with the load used
  await expect(name).toHaveText('Lat pulldown');
  await expect(label).toHaveText('Przerwa · seria 2/3');
  await expect(page.locator('.next-set .load-box input')).toHaveValue('40');
  await expect(page.locator('.set-table tbody tr')).toHaveText([/10 × 40 kg/, /–/, /–/]);
  await expect(page.locator('.next-line')).toHaveText('Następne Assisted dip');
  await page.reload();
  await expect(name).toHaveText('Lat pulldown');
  await doSet('', '9');
  await doSet('', '8');

  // "Pomiń" = not today: nothing left, but it can still be chosen; a done one gets an extra set
  await expect(name).toHaveText('Assisted dip');
  await button('Więcej').click();
  await button('Pomiń Assisted dip').click();
  await expect(button('Zakończ trening')).toBeVisible();
  await openList('2 z 3');
  await expect(button('Assisted dip, pominięte, serie 0/3')).toBeEnabled();
  await button('Push-up, zrobione, serie 2/2').click();
  await expect(label).toHaveText('Przerwa · seria dodatkowa');
  await doSet('', '10');
  await expect(button('Zakończ trening')).toBeVisible();
  await openList('2 z 3');
  await button(/^Assisted dip/).click();
  await expect(name).toHaveText('Assisted dip');
  await expect(label).toHaveText('Przerwa · seria 1/3');
  expect(errors).toEqual([]);
});

test('small phone: load, reps and the save button are all visible; no bottom bar in a workout', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await importExample(page);
  await startPlan(page, 'Góra');
  await page.getByRole('button', { name: 'Koniec rozgrzewki' }).click();
  await page.getByRole('button', { name: 'Start serii' }).click();
  await page.getByRole('button', { name: 'Koniec serii' }).click();
  const sheet = page.getByRole('dialog');
  for (const part of ['.load-box', '.value-row', '.btn']) await expect(sheet.locator(part).first()).toBeInViewport({ ratio: 1 });
  // The clock of the rest stays in view above the window
  const clock = (await page.locator('.timer-digits').boundingBox())!;
  expect(clock.y + clock.height).toBeLessThanOrEqual((await sheet.boundingBox())!.y);
  // without the load of the next set and the buttons, until the window is closed
  await expect(page.locator('.next-set')).toHaveCount(0);
  await expect(page.locator('.dock')).toBeHidden();
  await sheet.getByRole('button', { name: 'Później' }).click();
  await expect(page.locator('.dock')).toBeVisible();

  await page.getByRole('button', { name: 'Więcej' }).click();
  await expect(page.getByRole('button', { name: /^Seria dodatkowa/ })).toHaveCount(0); // only after the planned sets
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Ustawienia' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Zamknij' }).click();
  await expect(page.locator('.tabbar')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Ustawienia|motyw/ })).toHaveCount(0);
});

test('reps without weight have a row to swipe too; seconds come from the clock', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) });
  await page.goto('/');
  await importExample(page);
  const numbers = page.locator('.value-row button');
  const picked = page.locator('.value-row input');
  const start = async (plan: string, skip: number, time = '00:20', load = '') => {
    await startPlan(page, plan);
    await page.getByRole('button', { name: 'Koniec rozgrzewki' }).click();
    for (let i = 0; i < skip; i++) {
      await page.getByRole('button', { name: 'Więcej' }).click();
      await page.getByRole('button', { name: /^Pomiń / }).click();
    }
    if (load) await page.locator('.next-set .load-box input').fill(load);
    await page.getByRole('button', { name: 'Start serii' }).click();
    await expect(page.locator('.timer-label')).toHaveText(/^Seria/);
    await page.clock.fastForward(time);
    await page.getByRole('button', { name: 'Koniec serii' }).click();
  };

  await start('Góra', 2); // Push-up 10–20
  await expect(page.locator('.ex-name')).toHaveText('Push-up');
  await expect(page.locator('.load-line')).toContainText('Obciążenie brak');
  await expect(page.getByRole('button', { name: 'Dodaj obciążenie' })).toBeVisible();
  await expect(picked).toHaveValue('10');
  await expect(picked).toBeInViewport({ ratio: 1 });
  await expect(numbers.first()).toHaveText('6');
  await expect(numbers.last()).toHaveText('20');
  await numbers.last().click();
  await expect(picked).toHaveValue('20');
  await page.getByRole('button', { name: 'Później' }).click();
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Odrzuć trening' }).click();
  await page.getByRole('button', { name: 'Odrzuć', exact: true }).click();

  // Seconds are not entered: the result is the time of the set (one set = one side)
  await start('Extra', 0, '00:35', '20'); // Farmer walk 20–40 s, one-sided
  await expect(page.getByText(/^Czas serii 3[5-7] s$/)).toBeVisible();
  await expect(picked).toHaveCount(0);
  // The title says which side it is: left, then right
  await expect(page.getByRole('dialog')).toContainText('seria 1/2 · L');
  await expect(page.locator('.set-window')).toContainText('Cel 20 s');
  await expect(page.locator('.load-line')).toContainText('Obciążenie 20 kg');
  await page.getByRole('button', { name: 'Zapisz serię' }).click();
  await expect(page.locator('.timer-label')).toHaveText('Przerwa · seria 2/2 · P');
  await expect(page.locator('.set-table tbody th')).toHaveText(['1 L', '2 P']);
  // A correction still can change them
  await page.getByRole('button', { name: /Popraw serię 1: 3[5-7] s × 20 kg/ }).click();
  await expect(page.getByRole('heading', { name: 'Farmer walk Popraw serię 1 · L' })).toBeVisible();
  await expect(picked).toHaveValue(/^3[5-7]$/);
  await page.getByRole('dialog').getByRole('button', { name: '30', exact: true }).click();
  await page.getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(page.getByRole('button', { name: /Popraw serię 1: 30 s × 20 kg/ })).toBeVisible();
});

test('discarding a workout', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await importExample(page);
  await startPlan(page, 'Góra');
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Odrzuć trening' }).click();
  await expect(page.getByRole('dialog')).toContainText('Tej operacji nie da się cofnąć!');
  await page.getByRole('button', { name: 'Odrzuć', exact: true }).click();
  await expect(page.locator('.start-card')).toBeVisible();
  await expect(page.locator('.goal-head')).toContainText('0 z 2');
  expect(errors).toEqual([]);
});

test('starting a plan out of order does not move the queue', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) });
  await page.goto('/');
  await importExample(page);
  await expect(page.locator('.start-card')).toHaveText(/^Plan Góra3\sćwiczeniaok\.\s60\smin/);
  await startPlan(page, 'Dół');
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Zakończ trening' }).click();
  await page.getByRole('button', { name: 'Zakończ', exact: true }).click();
  await page.getByRole('button', { name: 'Gotowe' }).click();
  await expect(page.locator('.start-card')).toHaveText('Trening zrobionyNastępny: Plan Góra, piątek');
  await page.clock.setSystemTime(new Date(2027, 0, 5, 18, 0, 0));
  await page.reload();
  await expect(page.locator('.start-card')).toHaveText('Dziś wolneNastępny: Plan Góra, piątek');
});

test('a workout finished by mistake can be deleted (right away or later from the history)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) });
  await page.goto('/');
  await importExample(page);
  const finish = async () => {
    await page.getByRole('button', { name: 'Więcej' }).click();
    await page.getByRole('button', { name: 'Zakończ trening' }).click();
    await page.getByRole('button', { name: 'Zakończ', exact: true }).click();
    await expect(page.getByText('Trening zakończony')).toBeVisible();
  };

  // 1) Deleted right away, on the summary
  await expect(page.locator('.start-card h2')).toHaveText('Plan Góra');
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await finish();
  await page.getByRole('button', { name: 'Usuń trening' }).click();
  await expect(page.getByText(/Usunąć ten trening \(Góra, 0 serii\)/)).toBeVisible();
  await expect(page.locator('.confirm')).toContainText('Tej operacji nie da się cofnąć!');
  await page.getByRole('button', { name: 'Tak, usuń' }).click();
  await expect(page.locator('.goal-head')).toContainText('0 z 2');
  await expect(page.locator('.start-card h2')).toHaveText('Plan Góra');

  // 2) Finished with a set, noticed later: Postępy → the workout → Usuń
  await expect(page.locator('.start-card h2')).toHaveText('Plan Góra');
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await page.getByRole('button', { name: 'Koniec rozgrzewki' }).click();
  await page.getByRole('button', { name: 'Start serii' }).click();
  await page.getByRole('button', { name: 'Koniec serii' }).click();
  await page.locator('dialog .load-box input').fill('40');
  await page.getByRole('button', { name: 'Zapisz serię' }).click();
  await finish();
  await page.getByRole('button', { name: 'Gotowe' }).click();
  await expect(page.locator('.start-card')).toHaveText('Trening zrobionyNastępny: Plan Dół, piątek');

  await page.locator('.tabbar').getByRole('button', { name: 'Postępy' }).click();
  await expect(page.getByRole('tab', { name: 'Trening' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Treningi: otwórz kalendarz' }).click();
  await page.getByRole('button', { name: 'poniedziałek, 4 stycznia, trening' }).click();
  await expect(page.locator('.day-rows li', { hasText: 'Góra' })).toContainText('1 seria');
  await page.getByRole('button', { name: 'Zamknij' }).click();
  // Also reachable from the exercise's history
  await page.getByRole('button', { name: /^Lat pulldown: ostatnio/ }).click();
  await page.locator('.workout-rows').getByRole('button', { name: /^04.01.2027/ }).click();
  await expect(page.locator('.workout-facts')).toContainText('04.01.2027');
  await page.getByRole('button', { name: 'Usuń trening' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('(1 seria)');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Usuń' }).click();

  // Gone everywhere; queue and counts are back
  await page.locator('.tabbar').getByRole('button', { name: 'Postępy' }).click();
  await expect(page.getByText('Tu zobaczysz dni z treningiem.')).toBeVisible();
  await expect(page.locator('.ex-chart')).toHaveCount(0);
  await page.locator('.tabbar').getByRole('button', { name: 'Dziś' }).click();
  await expect(page.locator('.goal-head')).toContainText('0 z 2');
  await expect(page.locator('.start-card h2')).toHaveText('Plan Góra');
  expect(errors).toEqual([]);
});

test('pause stops all clocks, survives closing the app, and is left out of the times', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) });
  await page.goto('/');
  await importExample(page);
  await expect(page.locator('.start-card h2')).toHaveText('Plan Góra');
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await page.clock.fastForward('01:00');
  await expectTimer(page, '1:00', 'up');

  // Pause during the warm-up: everything freezes, only resume/finish/discard are offered
  await page.getByRole('button', { name: 'Pauza' }).click();
  await expect(page.locator('.timer-label')).toHaveText('Pauza');
  await expect(page.getByRole('button', { name: 'Koniec rozgrzewki' })).toHaveCount(0);
  await expectTimer(page, '1:00', 'up');
  const warmup = await timer(page).innerText();
  await page.clock.fastForward('10:00');
  await expect(timer(page)).toHaveText(warmup); // exactly: frozen
  // Warm-up: no exercise in the card yet, only what comes next at the bottom
  await expect(page.locator('.timer-card > :first-child')).toHaveText('Rozgrzewka');
  await expect(page.locator('.timer-card > p')).toHaveCount(0);
  await expect(page.locator('.next-line')).toHaveText('Następne Lat pulldown');

  // "Close the app" while paused: still paused
  await page.reload();
  await expect(page.locator('.timer-label')).toHaveText('Pauza');
  await page.getByRole('button', { name: 'Wznów trening' }).click();
  await expect(page.locator('.ex-name')).toHaveText('Rozgrzewka');
  await page.clock.fastForward('00:30');
  await expectTimer(page, '1:30', 'up');
  await page.getByRole('button', { name: 'Koniec rozgrzewki' }).click();

  // Pause during the rest: the countdown waits
  await page.getByRole('button', { name: 'Start serii' }).click();
  await page.clock.fastForward('00:30');
  await page.getByRole('button', { name: 'Koniec serii' }).click();
  await page.locator('dialog .load-box input').fill('40');
  await page.getByRole('button', { name: 'Zapisz serię' }).click();
  await expectTimer(page, '1:30', 'down');
  await page.clock.fastForward('00:20');
  await expectTimer(page, '1:10', 'down');
  await page.getByRole('button', { name: 'Pauza' }).click();
  await expect(page.locator('.timer-label')).toHaveText('Pauza · seria 2/3');
  await expectTimer(page, '1:10', 'down');
  const rest = await timer(page).innerText();
  await page.clock.fastForward('05:00');
  await expect(timer(page)).toHaveText(rest); // exactly: frozen
  await page.getByRole('button', { name: 'Wznów trening' }).click();
  await page.clock.fastForward('00:10');
  await expectTimer(page, '1:00', 'down');

  // Summary: total and set times without pauses; the pause time is shown separately
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Zakończ trening' }).click();
  await page.getByRole('button', { name: 'Zakończ', exact: true }).click();
  // 1:30 + 0:30 + 0:30 = 2:30 — the test clock also runs in real time between steps, so a
  // slow machine may add a few seconds; the 15 minutes of pauses are what matters here.
  await expect(page.locator('li', { hasText: 'Czas treningu' })).toContainText(/2:3\d/);
  await expect(page.locator('li', { hasText: 'Pauzy' })).toContainText(/15:0\d/);
  await page.getByRole('button', { name: 'Przejrzyj serie' }).click();
  await expect(page.getByText(/seria 0:3\d/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('deleting an exercise deletes all its data; the workout stays and still counts', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) });
  await page.goto('/');
  await importExample(page);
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
  await expect(page.locator('.goal-head')).toContainText('1 z 2');

  // The visible button on the page of the exercise; the question names what goes
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  await page.getByRole('button', { name: 'Ćwiczenia', exact: true }).click();
  await page.getByRole('button', { name: /^Lat pulldown/ }).click();
  await page.getByRole('button', { name: 'Usuń ćwiczenie' }).click();
  const question = page.getByRole('alertdialog');
  await expect(question).toContainText('Lat pulldown zniknie na zawsze z listy i z planów: Dół, Góra.');
  await expect(question).toContainText('Usunięte zostaną też wszystkie jego dane');
  await question.getByRole('button', { name: 'Usuń' }).click();
  await expect(page.locator('.swipe-row').first()).toBeVisible();
  await expect(page.locator('li', { hasText: 'Lat pulldown' })).toHaveCount(0);

  await page.locator('.tabbar').getByRole('button', { name: 'Dziś' }).click();
  await expect(page.locator('.goal-head')).toContainText('1 z 2');
  await page.locator('.tabbar').getByRole('button', { name: 'Postępy' }).click();
  await page.getByRole('button', { name: 'Treningi: otwórz kalendarz' }).click();
  await page.getByRole('button', { name: 'poniedziałek, 4 stycznia, trening' }).click();
  await page.locator('.day-rows li', { hasText: 'Góra' }).getByRole('button').click();
  await expect(page.locator('.workout-facts')).toContainText('04.01.2027');
  await expect(page.getByText('Lat pulldown')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('ending with a set not saved yet: it can be saved first, left out, or kept for later', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await importExample(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const end = async () => {
    await button('Więcej').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Zakończ trening' }).click();
  };
  const sheet = page.getByRole('dialog', { name: 'Zapisz serię' });

  await startPlan(page, 'Góra');
  // Nothing to save: a plain question
  await end();
  await expect(page.getByRole('heading', { name: 'Zakończyć trening?' })).toBeVisible();
  await button('Wróć').click();
  await button('Zamknij').click();
  await button('Koniec rozgrzewki').click();
  await page.locator('.next-set .load-box input').fill('40');
  await button('Start serii').click();
  await expect(page.locator('.timer-label')).toHaveText('Seria 1/3');

  // The set runs, the workout is paused: "Zapisz i zakończ" ends the set and opens its window
  await button('Pauza').click();
  await end();
  await expect(page.getByText('Lat pulldown, seria 1/3 nie jest jeszcze zapisana.')).toBeVisible();
  await button('Zapisz i zakończ').click();
  await expect(sheet).toBeVisible();
  // "Później" calls the ending off: the set is saved, the workout goes on
  await button('Później').click();
  await button('Zapisz serię').click();
  await page.locator('.value-row input').fill('10');
  await button('Zapisz serię').click();
  await expect(page.locator('.timer-label')).toHaveText('Przerwa · seria 2/3');

  // Saved this time: only then does the workout end
  await button('Start serii').click();
  await end();
  await button('Zapisz i zakończ').click();
  await expect(sheet).toBeVisible();
  await expect(page.getByText('Trening zakończony')).toHaveCount(0);
  await page.locator('.value-row input').fill('9');
  await sheet.getByRole('button', { name: 'Zapisz serię' }).click();
  await expect(page.getByText('Trening zakończony')).toBeVisible();
  await button('Przejrzyj serie').click();
  await expect(page.getByText('2. 9 × 40 kg')).toBeVisible();
  expect(errors).toEqual([]);
});

/** Long names, many sets, loads with a comma. */
const LONG_PLAN = `# Plan

## Plany

| Plan | Ćwiczenie | Serie | Limit | Skok | Typ | Przerwa |
| ---- | --------- | ----- | ----- | ---- | --- | ------- |
| Góra | Podciąganie na drążku ze wspomaganiem gumą, szeroki nachwyt (jednostronne) | 9 | 8-12 | 2,5 kg | wspomaganie | 90 s |
${Array.from({ length: 11 }, (_, i) => `| Góra | Wyciskanie hantli na ławce skośnej jednorącz, wersja ${i + 1} | 3 | 8-12 | 2,5 kg | ciężar | 90 s |`).join('\n')}

## Dni

| Plan | Dzień |
|---|---|
| Góra | poniedziałek |
`;

for (const [width, height] of [[390, 844], [375, 667], [320, 568]] as const)
  test(`${width}×${height}: with long names and many sets the content scrolls, the buttons stay in place`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width, height });
    await page.clock.install({ time: new Date(2027, 0, 4, 18, 0, 0) });
    await page.goto('/');
    await expect(page.getByText('Zacznij od planu')).toBeVisible();
    await page.locator('input[type=file]').setInputFiles({ name: 'plan.md', mimeType: 'text/markdown', buffer: Buffer.from(LONG_PLAN) });
    await page.getByRole('button', { name: 'Importuj', exact: true }).click();
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const place = async (name: string) => {
      const box = (await button(name).boundingBox())!;
      return { x: Math.round(box.x), y: Math.round(box.y), height: Math.round(box.height) };
    };
    /** Nothing sticks out sideways, and nothing in the cards is cut. */
    const expectFits = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      const cut = await page.locator('.workout > .card, .timer-digits, .dialog-body, .sheet-card, .set-table td, .main-row .btn, .more-row .btn, .sheet-pair .btn, .load-box').evaluateAll((all) =>
        all.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className || e.textContent),
      );
      expect(cut).toEqual([]);
    };

    await button('Zacznij trening').click();
    await expect(button('Koniec rozgrzewki')).toBeVisible();
    const main = await place('Koniec rozgrzewki');
    if (height > 600) expect(main.height).toBe(80);
    await expectFits();
    await button('Koniec rozgrzewki').click();
    await page.locator('.next-set .load-box input').fill('122,5');
    for (let i = 0; i < 7; i++) {
      expect(await place('Start serii')).toEqual(main);
      if (i === 5) await expectFits();
      await button('Start serii').click();
      await expect(button('Koniec serii')).toBeVisible();
      expect(await place('Koniec serii')).toEqual(main);
      if (i === 5) await expectFits();
      await button('Koniec serii').click();
      const sheet = page.getByRole('dialog', { name: 'Zapisz serię' });
      await expect(sheet).toBeVisible();
      expect(await place('Zapisz serię')).toEqual(main);
      await sheet.getByRole('button', { name: 'Zmień wspomaganie' }).click();
      expect(await place('Zapisz serię')).toEqual(main);
      if (i === 5) await expectFits();
      await button('Zapisz serię').click();
      await expect(sheet).toHaveCount(0);
    }

    // The last set can be scrolled into view, clear of the buttons
    const last = page.locator('.set-table tbody tr').last();
    await expect
      .poll(async () => {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        const [row, dock] = [(await last.boundingBox())!, (await page.locator('.dock').boundingBox())!];
        return dock.y - (row.y + row.height);
      })
      .toBeGreaterThanOrEqual(0);
    expect(await place('Start serii')).toEqual(main);

    // Paused, over an hour: the digits get smaller, never cut
    await page.clock.fastForward('01:12:00');
    await expect(timer(page)).toHaveText(/^\+1:1\d:\d\d$/);
    await expectFits();
    await button('Pauza').click();
    expect(await place('Wznów trening')).toEqual(main);
    await button('Wznów trening').click();

    // A long list of exercises scrolls; its title and "Wróć" stay
    await button('Więcej').click();
    await expectFits();
    await page.getByRole('button', { name: /^Ćwiczenia/ }).click();
    await expect(page.getByRole('heading', { name: 'Ćwiczenia 0 z 12' })).toBeInViewport({ ratio: 1 });
    await page.locator('.exercise-list button').last().scrollIntoViewIfNeeded();
    await expect(page.locator('.exercise-list button').last()).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('heading', { name: 'Ćwiczenia 0 z 12' })).toBeInViewport({ ratio: 1 });
    await expect(button('Wróć')).toBeInViewport({ ratio: 1 });
    await expectFits();
    expect(errors).toEqual([]);
  });

test('a set of an exercise left in the middle can be corrected before going back to it', async ({ page }) => {
  await page.goto('/');
  await importExample(page);
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const doSet = async (load?: string) => {
    if (load) await page.locator('.next-set .load-box input').fill(load);
    await button('Start serii').click();
    await button('Koniec serii').click();
    await button('Zapisz serię').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  await startPlan(page, 'Góra');
  await button('Koniec rozgrzewki').click();
  await doSet('40');
  await button('Więcej').click();
  await button('Ćwiczenia 0 z 3').click();
  await button('Push-up, do zrobienia, serie 0/2').click();
  await doSet();
  await doSet();
  await expect(page.locator('.ex-name')).toHaveText('Lat pulldown');
  await button('Popraw serię 1: 8 × 40 kg').click();
  await expect(page.getByRole('heading', { name: 'Lat pulldown Popraw serię 1' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: '10', exact: true }).click();
  await button('Zapisz').click();
  await expect(button('Popraw serię 1: 10 × 40 kg')).toBeVisible();
});
