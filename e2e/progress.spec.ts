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
  await page.locator('.next-set .load-box input').fill(load); // the load is set before the set
  await page.getByRole('button', { name: 'Start serii' }).click();
  await page.clock.fastForward('00:30');
  await page.getByRole('button', { name: 'Koniec serii' }).click();
  await page.locator('.value-row input').fill(String(reps));
  await page.getByRole('button', { name: 'Zapisz serię' }).click();
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('button', { name: 'Zakończ trening' }).click();
  await page.getByRole('button', { name: 'Zakończ', exact: true }).click();
  await page.getByRole('button', { name: 'Gotowe' }).click();
}

test('exercise progress: chart, record and history', async ({ page }) => {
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
  await expect(page.locator('.heat .square:not(.ahead)')).toHaveCount(13 * 7 + 1); // Monday today
  await expect(page.locator('.heat .cal-workout')).toHaveCount(2);
  await expect(page.locator('.goal-now')).toHaveText('1 z 2');
  // All of it is on one screen, also on a low one
  await expect(page.locator('.ex-chart .small-chart svg')).toBeVisible();
  const end = await page.locator('.ex-chart').evaluate((e) => e.getBoundingClientRect().bottom - document.querySelector('.tabbar')!.getBoundingClientRect().top);
  expect(end).toBeLessThanOrEqual(0);
  // The chart of the exercise done most often opens that exercise
  const chart = page.getByRole('button', { name: 'Lat pulldown: ostatnio 42,5 kg, +6% od stycznia' });
  const small = page.getByRole('region', { name: 'Lat pulldown' });
  await expect(small.locator('.line')).toHaveCount(1);
  await expect(small.locator('.break')).toHaveCount(0);
  // A tap on the small chart shows the workout in a bubble, over the line, and stays on the tab
  const bubble = page.locator('.set-bubble');
  const smallHit = (await small.locator('.hit').boundingBox())!;
  await page.mouse.click(smallHit.x + smallHit.width - 40, smallHit.y + 30);
  await expect(bubble.locator('span')).toHaveText(['11 sty 2027', '8 × 42,5 kg']);
  const over = (await bubble.boundingBox())!;
  expect(over.y + over.height).toBeLessThan((await small.locator('.now').boundingBox())!.y);
  await page.locator('.goal-tiles').click({ position: { x: 20, y: 20 } });
  await expect(bubble).toHaveCount(0);
  await expect(page.locator('.topbar h1')).toHaveText('Postępy');
  await chart.click();
  await expect(page.locator('.topbar h1')).toHaveText('Historia ćwiczenia');
  const card = page.getByRole('region', { name: 'Lat pulldown' });
  const period = page.getByRole('combobox', { name: 'Okres' });
  await expect(card.getByRole('heading')).toHaveText('Lat pulldown');
  await expect(card.locator('.head b')).toHaveText('42,5 kg');
  await expect(card.locator('.under')).toHaveText('+6% od stycznia');
  await expect(card.locator('.dot')).toHaveCount(1); // the other one is the record
  await expect(card.locator('.best-mark')).toHaveCount(1);
  await expect(card.locator('.best')).toContainText('8 × 42,5 kg');
  const history = page.locator('.workout-rows li:not(.table-head)');
  await expect(history).toHaveCount(2);
  await expect(page.locator('.table-head')).toHaveText('DataSeriePowt.Ciężar');
  await expect(history.first()).toHaveText('11.01.20271842,5 kg');
  await expect(history.first().getByRole('button')).toHaveAccessibleName('11.01.2027: 1 seria, powtórzenia: 8, 42,5 kg');
  await expect(page.locator('.dots')).toHaveCount(0); // both are here

  // A tap on the chart shows that workout in a bubble; the head stays. The same one again, or a tap elsewhere, hides it
  const hit = (await card.locator('.hit').boundingBox())!;
  await page.mouse.click(hit.x + 40, hit.y + 40);
  await expect(bubble.locator('span')).toHaveText(['4 sty 2027', '10 × 40 kg']);
  await expect(bubble.locator('.record-mark')).toHaveCount(0);
  await expect(card.locator('.head b')).toHaveText('42,5 kg');
  await expect(card.locator('.under')).toHaveText('+6% od stycznia');
  await page.mouse.click(hit.x + 40, hit.y + 40);
  await expect(bubble).toHaveCount(0);
  await page.mouse.click(hit.x + hit.width - 40, hit.y + 40);
  await expect(bubble.locator('span')).toHaveText(['11 sty 2027', '8 × 42,5 kg']);
  await expect(bubble.locator('.record-mark')).toHaveCount(1);
  await card.locator('.best').click();
  await expect(bubble).toHaveCount(0);
  await card.locator('.hit').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(bubble).toContainText('4 sty 2027');
  await page.keyboard.press('Escape');
  await expect(bubble).toHaveCount(0);

  // Another period: the dates of Mondays instead of months; the workouts stay
  await period.selectOption('Miesiąc');
  await expect(card.locator('.under')).toHaveText('+6% od 4 stycznia');
  await expect(card.locator('svg text', { hasText: '11 sty' })).toHaveCount(1);
  await expect(history).toHaveCount(2);

  // A workout opens from the list, and closing it comes back here, to the same period
  await history.last().getByRole('button').click();
  await expect(page.locator('.topbar h1')).toHaveText('Historia treningu');
  await expect(page.locator('.workout-facts')).toContainText('04.01.2027');
  await page.getByRole('button', { name: '‹ Historia ćwiczenia' }).click();
  await expect(history).toHaveCount(2);
  await expect(period).toHaveValue('1');

  // Back on the tab: the chart is the last thing on it
  await page.getByRole('button', { name: '‹ Postępy' }).click();
  await expect(page.locator('.topbar h1')).toHaveText('Postępy');
  await expect(page.locator('.progress > :last-child')).toHaveClass(/ex-chart/);

  // The same results at the exercise in Ustawienia; a workout opened there leads back to them
  await tab(page, 'Ustawienia');
  await page.getByRole('button', { name: 'Ćwiczenia', exact: true }).click();
  await page.getByRole('button', { name: /^Lat pulldown/ }).click();
  await page.getByRole('tab', { name: 'Wyniki' }).click();
  await expect(card.locator('.head b')).toHaveText('42,5 kg');
  await expect(card.locator('.best')).toHaveText('Rekord8 × 42,5 kg');
  await history.first().getByRole('button').click();
  await expect(page.locator('.topbar h1')).toHaveText('Historia treningu');
  await page.getByRole('button', { name: '‹ Lat pulldown' }).click();
  await expect(page.locator('.topbar h1')).toHaveText('Lat pulldown');
  await expect(history).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('the bubble on the chart: any number of sets, both sides, small screens; never on the line nor out of the screen', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.setFixedTime(new Date(2027, 0, 4, 18, 0, 0));
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Zacznij trening' })).toBeVisible(); // saved
  await page.evaluate(async () => {
    const wait = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))));
    const db = await wait(indexedDB.open('gym-app'));
    const tx = db.transaction(['exercises', 'sessions', 'sets'], 'readwrite');
    const lat = ((await wait(tx.objectStore('exercises').getAll())) as { id: string; name: string }[]).find((e) => e.name === 'Lat pulldown')!.id;
    // From the oldest: 20 sets, 6 sets of both sides, 3 sets
    for (const [i, count] of [20, 6, 3].entries()) {
      const at = new Date(2026, 11, 7 + 10 * i, 18).getTime();
      tx.objectStore('sessions').put({ id: `w${i}`, planId: null, planName: 'Góra', inQueue: false, queueWeekday: null, status: 'done', exercises: [], startedAt: at, endedAt: at + 3_600_000 });
      for (let n = 0; n < count; n++)
        tx.objectStore('sets').put({ id: `s${i}-${n}`, sessionId: `w${i}`, exerciseId: lat, idx: n, startedAt: at + n, endedAt: at + n, load: [60, 42.5, 50][i], value: 12 - (n % 4), restBeforeSec: null, ...(i === 1 && { side: n % 2 ? 'P' : 'L' }) });
    }
    await new Promise((ok, no) => ((tx.oncomplete = ok), (tx.onerror = no)));
    db.close();
  });
  const bubble = page.locator('.set-bubble');
  /** Goes through all workouts with the arrows, and measures the bubble of each one. */
  const check = async () => {
    await page.locator('.small-chart .hit').focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
    for (const lines of [20, 3, 3]) {
      await expect(bubble.locator('span')).toHaveCount(lines + 1);
      const at = await bubble.evaluate((e) => {
        const box = e.getBoundingClientRect();
        const line = document.querySelector<SVGPathElement>('.small-chart .line, .small-chart .break')!;
        const svg = line.ownerSVGElement!.getBoundingClientRect();
        const spots = Array.from({ length: 101 }, (_, n) => line.getPointAtLength((line.getTotalLength() * n) / 100));
        const covered = spots.some((s) => s.x + svg.x > box.left && s.x + svg.x < box.right && s.y + svg.y > box.top && s.y + svg.y < box.bottom);
        return { covered, left: box.left, right: innerWidth - box.right, top: box.top };
      });
      expect(at.covered).toBe(false);
      for (const room of [at.left, at.right, at.top]) expect(room).toBeGreaterThanOrEqual(0);
      await page.keyboard.press('ArrowRight');
    }
  };
  // The last one with wider letters, as in the fonts of other systems.
  for (const [width, height, spacing] of [[390, 844, ''], [375, 667, ''], [320, 568, ''], [320, 568, '1px']] as const) {
    await page.setViewportSize({ width, height });
    await page.reload();
    await page.evaluate((spacing) => (document.body.style.letterSpacing = spacing), spacing);
    await tab(page, 'Postępy');
    await check();
    await page.getByRole('button', { name: /^Lat pulldown: ostatnio/ }).click();
    await check();
  }
  await page.keyboard.press('ArrowLeft');
  await expect(bubble.locator('span')).toHaveText(['17 gru 2026', 'L 12, P 11 × 42,5 kg', 'L 10, P 9 × 42,5 kg', 'L 12, P 11 × 42,5 kg']);
  expect(errors).toEqual([]);
});

test('many workouts of an exercise: what fits on the screen, the others on cards swiped sideways', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 390, height: 844 }); // the installed app: no bars of the browser
  await page.clock.setFixedTime(new Date(2027, 0, 4, 18, 0, 0));
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('button', { name: 'Importuj', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Zacznij trening' })).toBeVisible(); // saved
  await page.evaluate(async () => {
    const wait = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))));
    const db = await wait(indexedDB.open('gym-app'));
    const tx = db.transaction(['exercises', 'sessions', 'sets'], 'readwrite');
    const lat = ((await wait(tx.objectStore('exercises').getAll())) as { id: string; name: string }[]).find((e) => e.name === 'Lat pulldown')!.id;
    for (let i = 0; i < 50; i++) {
      const at = new Date(2027, 0, 3 - 7 * i, 18).getTime();
      tx.objectStore('sessions').put({ id: `w${i}`, planId: null, planName: 'Góra', inQueue: false, queueWeekday: null, status: 'done', exercises: [], startedAt: at, endedAt: at + 3_600_000 });
      tx.objectStore('sets').put({ id: `s${i}`, sessionId: `w${i}`, exerciseId: lat, idx: 0, startedAt: at, endedAt: at, load: 100 - i, value: 8, restBeforeSec: null });
    }
    await new Promise((ok, no) => ((tx.oncomplete = ok), (tx.onerror = no)));
    db.close();
  });
  await page.reload();
  await tab(page, 'Postępy');
  await page.getByRole('button', { name: /^Lat pulldown: ostatnio/ }).click();

  // Everything ends above the bar at the bottom
  const cards = page.locator('.swipe-cards');
  const rows = cards.locator('ul').first().locator('li:not(.table-head)');
  const dots = page.locator('.dots');
  await expect(rows).toHaveCount(4);
  await expect(dots).toHaveText('1 z 13'); // too many for dots
  const bar = (await page.locator('.tabbar').boundingBox())!.y;
  const end = (await dots.boundingBox())!;
  expect(end.y + end.height).toBeLessThan(bar);
  await expect(rows.first()).toContainText('03.01.2027');

  // To the last card: another year is written out
  await cards.evaluate((e) => (e.scrollLeft = e.scrollWidth));
  await expect(dots).toHaveText('13 z 13');
  const last = cards.locator('ul').last().locator('li').last();
  await expect(last).toBeInViewport();
  await expect(last).toContainText('2026');

  // A workout opens, and closing it shows the same card
  await last.getByRole('button').click();
  await expect(page.locator('.topbar h1')).toHaveText('Historia treningu');
  await page.getByRole('button', { name: '‹ Historia ćwiczenia' }).click();
  await expect(dots).toHaveText('13 z 13');
  await expect(last).toBeInViewport();
  expect(errors).toEqual([]);
});

test('calendar: a day opens with its workouts and activities, and can be edited', async ({ page }) => {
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

  // It all fits: the page does not move, also on a low phone
  const size = page.viewportSize()!;
  for (const height of [812, 763, 664]) {
    await page.setViewportSize({ width: 390, height });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);
  }
  await page.setViewportSize(size);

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
  await expect(day.locator('.day-rows')).toContainText('Góra1 min · 1 seria');
  await day.getByRole('button', { name: /Góra/ }).click();
  await expect(page.locator('.workout-facts')).toHaveText('Data04.01.2027PlanGóraCzas1 min');
  // Its exercise: the sets with their times; the pencil corrects them
  await page.locator('.workout-rows button', { hasText: 'Lat pulldown' }).click();
  const sets = page.getByRole('dialog', { name: 'Lat pulldown' });
  await expect(sets.locator('.sets li')).toHaveText([/^110 × 40 kgseria 0:3\d$/]);
  await sets.getByRole('button', { name: 'Edytuj' }).click();
  await sets.getByLabel('Powtórzenia').fill('');
  await sets.getByRole('button', { name: 'Zapisz' }).click();
  await expect(sets.getByRole('alert')).toContainText('Seria 1: Wpisz powtórzenia');
  await sets.getByLabel('Powtórzenia').fill('9');
  await sets.getByRole('button', { name: 'Zapisz' }).click();
  await expect(sets.locator('.sets li')).toContainText('9 × 40 kg');
  // One set more, and another one taken off before saving; the new one has no time
  await sets.getByRole('button', { name: 'Edytuj' }).click();
  await sets.getByRole('button', { name: '+ Seria' }).click();
  await sets.getByRole('button', { name: '+ Seria' }).click();
  await sets.getByRole('button', { name: 'Usuń serię 3' }).click();
  await sets.getByRole('group', { name: 'Seria 2' }).getByLabel('Powtórzenia').fill('7');
  await sets.getByRole('button', { name: 'Zapisz' }).click();
  await expect(sets.locator('.sets li')).toHaveText([/9 × 40 kg/, '27 × 40 kg']);
  // A saved one is taken off after a question, but only "Zapisz" deletes it: "Anuluj" asks and brings it back
  await sets.getByRole('button', { name: 'Edytuj' }).click();
  await sets.getByRole('group', { name: 'Seria 1' }).getByLabel('Powtórzenia').fill('10');
  const sure = page.getByRole('alertdialog', { name: 'Usunąć serię 2?' });
  const leave = page.getByRole('alertdialog', { name: 'Wyjść bez zapisywania?' });
  await sets.getByRole('button', { name: 'Usuń serię 2' }).click();
  await expect(sure).toContainText('Seria 7 × 40 kg zniknie z tego treningu, gdy zapiszesz zmiany.');
  await sure.getByRole('button', { name: 'Usuń' }).click();
  await expect(sets.getByRole('group')).toHaveCount(1);
  await expect(sets.getByLabel('Powtórzenia')).toHaveValue('10');
  await sets.getByRole('button', { name: 'Anuluj' }).click();
  await leave.getByRole('button', { name: 'Zostań' }).click();
  await expect(sets.getByRole('group')).toHaveCount(1);
  await sets.getByRole('button', { name: 'Anuluj' }).click();
  await leave.getByRole('button', { name: 'Wyjdź' }).click();
  // Back on the page of the workout, with no window left
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('.workout-rows button', { hasText: 'Lat pulldown' }).click();
  await expect(sets.locator('.sets li')).toHaveText([/^19 × 40 kg/, '27 × 40 kg']);
  await sets.getByRole('button', { name: 'Edytuj' }).click();
  await sets.getByRole('button', { name: 'Usuń serię 2' }).click();
  await sure.getByRole('button', { name: 'Usuń' }).click();
  await sets.getByRole('button', { name: 'Zapisz' }).click();
  await expect(sets.locator('.sets li')).toHaveText([/^19 × 40 kg/]);
  // Nothing changed: "Anuluj" does not ask
  await sets.getByRole('button', { name: 'Edytuj' }).click();
  await sets.getByRole('button', { name: 'Anuluj' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('.workout-rows button', { hasText: 'Lat pulldown' }).click();
  // On to the page of the exercise, the same as in „Ustawienia”, and back: the window is still open
  await sets.getByRole('button', { name: 'Szczegóły ćwiczenia' }).click();
  await expect(page.locator('.topbar h1')).toHaveText('Lat pulldown');
  await expect(page.getByRole('tab')).toHaveText(['Szczegóły', 'Wyniki']);
  await expect(page.locator('.exercise-facts li')).toHaveCount(6);
  await page.getByRole('button', { name: '‹ Historia treningu' }).click();
  await sets.getByRole('button', { name: 'Zamknij' }).click();
  // An exercise that was left out: as many rows as planned, those not done are taken off
  await page.getByRole('button', { name: 'Assisted dip, pominięte: dodaj serie' }).click();
  const dip = page.getByRole('dialog', { name: 'Assisted dip' });
  await expect(dip.getByRole('group')).toHaveCount(3);
  await dip.getByRole('button', { name: 'Usuń serię 3' }).click();
  await dip.getByRole('button', { name: 'Usuń serię 2' }).click();
  await dip.getByRole('button', { name: 'Zapisz' }).click();
  await expect(dip.getByLabel('Wspomaganie (kg)')).toHaveAttribute('aria-invalid', 'true');
  await expect(dip.getByLabel('Wspomaganie (kg)')).toBeFocused();
  await dip.getByLabel('Wspomaganie (kg)').fill('20');
  await dip.getByLabel('Powtórzenia').fill('8');
  await dip.getByRole('button', { name: 'Zapisz' }).click();
  await expect(dip.locator('.sets li')).toHaveText(['18 × wsp. 20 kg']);
  // Left out again, all at once
  await dip.getByRole('button', { name: 'Edytuj' }).click();
  await dip.getByRole('button', { name: 'Pomiń ćwiczenie' }).click();
  await page.getByRole('alertdialog', { name: 'Pominąć ćwiczenie?' }).getByRole('button', { name: 'Pomiń' }).click();
  await expect(dip).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Assisted dip, pominięte: dodaj serie' })).toBeVisible();
  // One from outside the plan
  await page.getByRole('button', { name: 'Dodaj ćwiczenie' }).click();
  const choose = page.getByRole('dialog', { name: 'Dodaj ćwiczenie' });
  await expect(choose.getByText('Lat pulldown')).toHaveCount(0); // already in it
  await choose.getByRole('radio').first().click();
  const extra = page.getByRole('dialog');
  await extra.getByRole('group').locator('input').first().fill('12');
  await extra.getByRole('group').locator('input').last().fill('10');
  await extra.getByRole('button', { name: 'Zapisz' }).click();
  await expect(extra.locator('.sets li')).toHaveCount(1);
  await extra.getByRole('button', { name: 'Zamknij' }).click();
  // Its length and day
  await page.getByRole('button', { name: 'Popraw datę i czas' }).click();
  const times = page.getByRole('dialog', { name: 'Data i czas' });
  // "Anuluj" asks only when something was changed
  await times.getByRole('button', { name: 'Anuluj' }).click();
  await expect(times).toHaveCount(0);
  await page.getByRole('button', { name: 'Popraw datę i czas' }).click();
  await times.getByLabel('Czas trwania (min)').fill('99');
  await times.getByRole('button', { name: 'Anuluj' }).click();
  await leave.getByRole('button', { name: 'Zostań' }).click();
  await expect(times.getByLabel('Czas trwania (min)')).toHaveValue('99');
  await times.getByRole('button', { name: 'Anuluj' }).click();
  await leave.getByRole('button', { name: 'Wyjdź' }).click();
  await expect(page.locator('.workout-facts')).toContainText('Czas1 min');
  await page.getByRole('button', { name: 'Popraw datę i czas' }).click();
  await times.getByLabel('Data').fill('2027-01-03');
  await times.getByLabel('Czas trwania (min)').fill('47');
  await times.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.locator('.workout-facts')).toHaveText('Data03.01.2027PlanGóraCzas47 min');
  await page.getByRole('button', { name: 'Popraw datę i czas' }).click();
  await times.getByLabel('Data').fill('2027-01-04');
  await times.getByRole('button', { name: 'Zapisz' }).click();
  await expect(times).toHaveCount(0);
  await page.getByRole('button', { name: '‹ Postępy' }).click();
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
  await expect(page.getByRole('alertdialog')).toContainText('(2 serie)');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Anuluj' }).click();
  await expect(day.locator('.day-rows li')).toHaveCount(1);
  await day.getByRole('button', { name: 'Gotowe' }).click();
  await day.getByRole('button', { name: 'Styczeń' }).click();
  await month.getByRole('button', { name: 'Zamknij' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // A day with two workouts lists both
  await page.getByRole('button', { name: 'Treningi: otwórz kalendarz' }).click();
  await month.getByRole('button', { name: /11 stycznia, trening/ }).click();
  const monday = page.getByRole('dialog', { name: 'Poniedziałek, 11 stycznia' });
  await expect(monday.locator('.day-rows li')).toHaveCount(2);
  await monday.locator('.day-rows li').first().getByRole('button').click(); // in the order they were done
  await expect(page.getByText(/8 × 42,5 kg/).first()).toBeVisible();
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
  await expect(row).toContainText('10 × 40 kg');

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
  await expect(row).toContainText('10, 8 × 40 kg');

  // Going back asks first, for something was typed
  await page.getByRole('button', { name: '‹ 6 stycznia' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Zostań' }).click();
  await expect(row).toContainText('10, 8 × 40 kg');

  // The length is not remembered: none is made up, but it can be typed in later
  await page.getByRole('button', { name: 'Zapisz trening' }).click();
  await expect(day.locator('.day-rows li')).toHaveText(['Góra2 serie']);
  await day.getByRole('button', { name: /Góra/ }).click();
  await expect(page.locator('.workout-facts')).toContainText('Czasnieznany');
  await expect(page.getByText(/^seria \d/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Popraw datę i czas' }).click();
  await page.getByLabel('Czas trwania (min)').fill('40');
  await page.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.locator('.workout-facts')).toContainText('Czas40 min');
  await page.getByRole('button', { name: '‹ Postępy' }).click();

  // A second one, from the pencil, with its length
  await day.getByRole('button', { name: 'Edytuj dzień' }).click();
  await openForm();
  await page.getByLabel('Czas trwania (min)').fill('50');
  await page.getByRole('button', { name: 'Zapisz trening' }).click();
  await expect(day.locator('.day-rows li')).toHaveCount(2);
  await expect(day.locator('.day-rows')).toContainText('50 min · 1 seria');
  expect(errors).toEqual([]);
});

/** Values of the five measurements on some days, straight into the database. */
async function seedMeasurements(page: Page, days: Record<string, Record<string, number>>) {
  await page.locator('.tabbar').waitFor();
  await page.evaluate(async (days) => {
    const open = indexedDB.open('gym-app');
    const db: IDBDatabase = await new Promise((r) => (open.onsuccess = () => r(open.result)));
    const tx = db.transaction('measurements', 'readwrite');
    for (const [date, values] of Object.entries(days))
      for (const [metricId, value] of Object.entries(values)) tx.objectStore('measurements').put({ id: `${metricId}|${date}`, metricId, date, value });
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  }, days);
  await page.reload();
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Pomiary' }).click();
}

const BODY = {
  '2027-01-04': { weight: 63.4, waist: 72.5, hips: 98.6, thigh: 70, arm: 30 },
  '2027-02-01': { weight: 62.9, waist: 71.8, hips: 98.2, thigh: 73, arm: 30.5 },
  '2027-03-03': { weight: 62.6, waist: 71.4 },
  '2027-03-18': { weight: 62.4, waist: 71, hips: 97.5, thigh: 77, arm: 31 },
};

test('measurements: the first ones, wrong values, a day that has some already', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 2, 20, 12) });
  await page.goto('/');
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Pomiary' }).click();
  await expect(page.getByText('Nie masz jeszcze pomiarów')).toBeVisible();
  await expect(page.getByText('Własny pomiar')).toHaveCount(0);

  await page.getByRole('button', { name: 'Dodaj pierwszy pomiar' }).click();
  const form = page.getByRole('dialog', { name: 'Dodaj pomiary' });
  const save = form.getByRole('button', { name: 'Zapisz' });
  await expect(save).toBeDisabled();
  await form.getByLabel('Waga ciała (kg)').fill('62,4');
  await form.getByLabel('Talia (cm)').fill('abc');
  await save.click();
  await expect(form.getByRole('alert')).toHaveText('Wpisz liczbę większą od 0');
  await expect(form.getByLabel('Talia (cm)')).toBeFocused();
  await form.getByLabel('Talia (cm)').fill('70');
  await save.click();
  await expect(form).toHaveCount(0);
  await expect(page.locator('.measure-rows b')).toHaveText(['62,4kg', '70cm']);
  await expect(page.locator('.measure-rows .change')).toHaveText(['pierwszy', 'pierwszy']);
  await page.getByRole('button', { name: /^Talia/ }).click();
  await expect(page.getByText('Wykres pojawi się po dwóch pomiarach.')).toBeVisible();
  await expect(page.locator('.measure-add p')).toHaveText('Następny pomiar 3 kwietnia');

  // The same day again: what is there is filled in and is not lost.
  await page.getByRole('button', { name: 'Dodaj pomiary' }).click();
  await expect(form.getByLabel('Talia (cm)')).toHaveValue('70');
  await form.getByLabel('Data').fill('2027-03-10');
  await expect(form.getByLabel('Talia (cm)')).toHaveValue('');
  await form.getByLabel('Data').fill('2027-03-20');
  await form.getByLabel('Waga ciała (kg)').fill('62');
  await save.click();
  await expect(page.locator('.measure-rows b')).toHaveText(['62kg', '70cm']);
  expect(errors).toEqual([]);
});

test('measurements: one day with its changes, the chart, the calendar', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 2, 20, 12) });
  await page.goto('/');
  await seedMeasurements(page, BODY);
  const day = page.locator('.measure-day h2');
  await expect(day).toHaveText('18 marca');
  // The change and the chart begin on the same day.
  await expect(page.locator('.measure-rows .change')).toHaveText(['↓ 1', '↓ 1,5', '↓ 1,1', '↑ 7', '↑ 1']);
  await expect(page.locator('.since')).toHaveText('Zmiana od 4 stycznia');

  const chart = page.locator('.measure-chart');
  await expect(chart).toHaveCount(0); // at first none is open
  await page.getByRole('button', { name: /^Talia/ }).click();
  await expect(chart.locator('.hit')).toHaveAccessibleName(/^Wykres: talia, od 4 stycznia/);
  await expect.poll(async () => (await chart.boundingBox())!.height).toBe(132); // unfolded
  const box = (await chart.boundingBox())!;
  await page.mouse.click(box.x + 14, box.y + 60);
  await expect(chart.locator('.bubble')).toHaveText('72,5cm 4 sty 2027');
  await page.mouse.click(box.x + 14, box.y + 60);
  await expect(chart.locator('.bubble')).toHaveCount(0);
  await page.getByRole('button', { name: /^Udo/ }).click();
  await expect(chart).toHaveCount(1);
  await expect(chart.locator('.hit')).toHaveAccessibleName(/^Wykres: udo/);
  await page.getByRole('button', { name: /^Udo/ }).click();
  await expect(chart).toHaveCount(0);
  await page.getByRole('button', { name: /^Udo/ }).click();

  const calendar = page.getByRole('dialog', { name: 'Wybierz dzień' });
  await page.getByRole('button', { name: 'Wybierz dzień' }).click();
  await expect(calendar.locator('.month-day.marked')).toHaveText(['3', '18']);
  await expect(calendar.locator('.month-day.today')).toHaveText('20');
  await expect(calendar.getByRole('button', { name: '21 marca 2027' })).toBeDisabled();
  await calendar.getByRole('button', { name: '3 marca 2027, pomiary' }).click();
  await expect(calendar).toHaveCount(0);
  await expect(day).toHaveText('3 marca');
  await expect(page.getByText('Nie zmierzone: biodra, udo, biceps')).toBeVisible();
  await expect(chart).toHaveCount(0); // the thigh was not measured

  await page.getByRole('button', { name: 'Wybierz dzień' }).click();
  await calendar.getByRole('button', { name: '11 marca 2027' }).click();
  await expect(page.getByText('Brak pomiarów')).toBeVisible();
  await page.getByRole('button', { name: 'Pokaż 3 marca' }).click();
  await expect(day).toHaveText('3 marca');
  expect(errors).toEqual([]);
});

test('measurements: correcting, leaving without saving, deleting a day', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 2, 20, 12) });
  await page.goto('/');
  await seedMeasurements(page, BODY);
  const pencil = page.getByRole('button', { name: 'Zmień pomiary z tego dnia' });
  const form = page.getByRole('dialog', { name: 'Popraw pomiary' });
  const leave = page.getByRole('alertdialog', { name: 'Wyjść bez zapisywania?' });

  await pencil.click();
  await form.getByRole('button', { name: 'Anuluj' }).click();
  await expect(form).toHaveCount(0); // nothing changed, no question

  await pencil.click();
  await form.getByRole('button', { name: 'Wyczyść: udo' }).click();
  await expect(form.getByLabel('Udo (cm)')).toHaveValue('');
  await expect(form.getByLabel('Udo (cm)')).toHaveAttribute('placeholder', 'brak');
  await form.getByRole('button', { name: 'Anuluj' }).click();
  await leave.getByRole('button', { name: 'Zostań' }).click();
  await expect(form.getByLabel('Udo (cm)')).toHaveValue('');
  await form.getByRole('button', { name: 'Anuluj' }).click();
  await leave.getByRole('button', { name: 'Wyjdź' }).click();
  await expect(page.locator('.measure-rows b')).toHaveCount(5);

  await pencil.click();
  await form.getByRole('button', { name: 'Wyczyść: udo' }).click();
  await form.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByText('Nie zmierzone: udo')).toBeVisible();

  await pencil.click();
  await form.getByRole('button', { name: 'Usuń pomiary z tego dnia' }).click();
  const remove = page.getByRole('alertdialog', { name: 'Usunąć pomiary?' });
  await expect(remove).toContainText('Tej operacji nie da się cofnąć!');
  await remove.getByRole('button', { name: 'Usuń' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.measure-day h2')).toHaveText('3 marca');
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

/** Chooses a picture for a pose in „Dodaj zdjęcia” or „Popraw zdjęcie” and leaves the crop as it is. */
async function choosePicture(page: Page, button: string, picture: Buffer) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: button }).click()]);
  await chooser.setFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: picture });
  await expect(page.getByRole('dialog', { name: 'Kadruj zdjęcie' })).toBeVisible();
}

async function addPhotos(page: Page, date: string, pictures: Partial<Record<'Przód' | 'Bok' | 'Tył', Buffer>>) {
  await page.getByRole('button', { name: /^Dodaj (pierwsze )?zdjęcia$/ }).click();
  await page.getByLabel('Data').fill(date);
  for (const [pose, picture] of Object.entries(pictures)) {
    await choosePicture(page, `${pose}: dodaj zdjęcie`, picture);
    await page.getByRole('button', { name: 'Gotowe' }).click();
    await expect(page.getByRole('button', { name: `${pose}: kadruj zdjęcie` })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** What is saved about the photos, oldest first. */
const savedPhotos = (page: Page) =>
  page.evaluate(async () => {
    const open = indexedDB.open('gym-app');
    const db: IDBDatabase = await new Promise((r) => (open.onsuccess = () => r(open.result)));
    const all: { date: string; pose: string; width: number; height: number; mime: string; thumb: ArrayBuffer; crop?: { x: number; y: number; zoom: number } }[] = await new Promise((r) => {
      const req = db.transaction('photos').objectStore('photos').getAll();
      req.onsuccess = () => r(req.result);
    });
    db.close();
    const rows = await Promise.all(
      all.map(async ({ date, pose, width, height, crop, thumb, mime }) => {
        const t = await createImageBitmap(new Blob([thumb], { type: mime }));
        return { date, pose, size: `${width}x${height}`, thumb: `${t.width}x${t.height}`, crop };
      }),
    );
    return rows.sort((a, b) => `${a.date} ${a.pose}`.localeCompare(`${b.date} ${b.pose}`));
  });

test('photos: cropping with one finger and two, the earlier photo pale over the new one; it is saved', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 4, 1, 9, 0, 0) });
  await page.goto('/');
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Zdjęcia' }).click();
  await addPhotos(page, '2027-03-15', { Przód: await makeJpeg(page, 600, 800, '#a33') });

  await page.getByRole('button', { name: 'Dodaj zdjęcia' }).click();
  const form = page.getByRole('dialog', { name: 'Dodaj zdjęcia' });
  await expect(form.getByRole('button', { name: 'Zapisz' })).toBeDisabled();
  await choosePicture(page, 'Bok: dodaj zdjęcie', await makeJpeg(page, 600, 800, '#3a3'));
  const window = page.getByRole('dialog', { name: 'Kadruj zdjęcie' });
  await expect(window).toContainText('Przesuń i powiększ palcami.'); // nothing earlier from the side
  await window.getByRole('button', { name: 'Anuluj' }).click();
  await expect(page.getByRole('button', { name: 'Bok: dodaj zdjęcie' })).toBeVisible(); // not taken

  await choosePicture(page, 'Przód: dodaj zdjęcie', await makeJpeg(page, 600, 800, '#3a3'));
  await expect(window).toContainText('żeby pasowało do zdjęcia z 15 marca.');
  await expect(window.locator('.crop-edge img')).toHaveCount(1);

  const drag = (fingers: { from: [number, number]; to: [number, number] }[]) =>
    window.locator('.photo-crop').evaluate((el, fingers) => {
      const box = el.querySelector('.crop-frame')!.getBoundingClientRect();
      const send = (type: string, id: number, [x, y]: [number, number]) =>
        el.dispatchEvent(new PointerEvent(type, { pointerId: id + 1, bubbles: true, clientX: box.left + x * box.width, clientY: box.top + y * box.height }));
      el.setPointerCapture = () => {}; // made-up fingers cannot be captured
      fingers.forEach((f, i) => send('pointerdown', i, f.from));
      fingers.forEach((f, i) => send('pointermove', i, f.to));
      fingers.forEach((f, i) => send('pointerup', i, f.to));
    }, fingers);
  await drag([
    { from: [0.4, 0.5], to: [0.3, 0.5] },
    { from: [0.6, 0.5], to: [0.7, 0.5] },
  ]);
  await drag([{ from: [0.5, 0.5], to: [0.5, 0.7] }]);
  await window.getByRole('button', { name: 'Gotowe' }).click();
  await form.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const crop = (await savedPhotos(page)).at(-1)!.crop!;
  expect(crop.zoom).toBeCloseTo(2);
  expect(crop.x).toBeCloseTo(0.5);
  expect(crop.y).toBeCloseTo(0.4);
});

test('photos: leaving with something chosen asks first; a file that is not a picture', async ({ page }) => {
  await page.goto('/');
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Zdjęcia' }).click();
  const add = page.getByRole('button', { name: /^Dodaj (pierwsze )?zdjęcia$/ });
  const form = page.getByRole('dialog', { name: 'Dodaj zdjęcia' });
  await add.click();
  await form.getByRole('button', { name: 'Anuluj' }).click();
  await expect(form).toHaveCount(0); // nothing chosen, no question

  await add.click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), form.getByRole('button', { name: 'Tył: dodaj zdjęcie' }).click()]);
  await chooser.setFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nope') });
  await expect(form.getByRole('alert')).toHaveText('Nie udało się odczytać zdjęcia');

  await choosePicture(page, 'Tył: dodaj zdjęcie', await makeJpeg(page, 600, 800, '#3a3'));
  await page.getByRole('button', { name: 'Gotowe' }).click();
  await form.getByRole('button', { name: 'Anuluj' }).click();
  const leave = page.getByRole('alertdialog', { name: 'Wyjść bez zapisywania?' });
  await leave.getByRole('button', { name: 'Zostań' }).click();
  await form.getByRole('button', { name: 'Tył: usuń z pola' }).click();
  await expect(form.getByRole('button', { name: 'Tył: dodaj zdjęcie' })).toBeVisible();
  await form.getByRole('button', { name: 'Anuluj' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await savedPhotos(page)).toEqual([]);
});

test('photos: add (scaled down), compare now and 3 months ago, arrows, calendar', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 4, 1, 9, 0, 0) }); // 1 May 2027
  await page.goto('/');
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Zdjęcia' }).click();

  for (const [date, color] of [
    ['2027-01-15', '#a33'],
    ['2027-02-03', '#3a3'],
  ] as const)
    await addPhotos(page, date, { Przód: await makeJpeg(page, 2400, 3200, color) });
  await addPhotos(page, '2027-05-01', { Przód: await makeJpeg(page, 2400, 3200, '#33a'), Bok: await makeJpeg(page, 600, 800, '#888') });

  // Stored scaled to ≤ 2000 px with a ≤ 400 px thumbnail; small photos are not upscaled.
  expect((await savedPhotos(page)).map((p) => `${p.date} ${p.pose} ${p.size} ${p.thumb}`)).toEqual([
    '2027-01-15 front 1500x2000 300x400',
    '2027-02-03 front 1500x2000 300x400',
    '2027-05-01 front 1500x2000 300x400',
    '2027-05-01 side 600x800 300x400',
  ]);

  // At first the latest photo and the one nearest to 3 months before (3 February).
  const dates = page.locator('.photo-day > button:not(.step)');
  await expect(dates).toHaveText(['3 lut 2027', '1 maj 2027']);
  const [left, right] = [page.getByRole('group', { name: 'Wcześniej' }), page.getByRole('group', { name: 'Później' })];
  await expect(right.getByRole('button', { name: 'Późniejsze zdjęcie' })).toBeDisabled();
  await expect(left.getByRole('button', { name: 'Późniejsze zdjęcie' })).toBeDisabled(); // it is on the right
  await left.getByRole('button', { name: 'Wcześniejsze zdjęcie' }).click();
  await expect(dates).toHaveText(['15 sty 2027', '1 maj 2027']);
  await right.getByRole('button', { name: 'Wcześniejsze zdjęcie' }).click();
  await expect(dates).toHaveText(['15 sty 2027', '3 lut 2027']);

  // The calendar marks the days with a photo of this pose; only they can be chosen.
  await left.getByRole('button', { name: '15 sty 2027, wybierz dzień' }).click();
  const calendar = page.getByRole('dialog', { name: 'Wybierz dzień' });
  await expect(calendar.getByRole('button', { name: '15 stycznia 2027, zdjęcie' })).toBeEnabled();
  await expect(calendar.getByRole('button', { name: '16 stycznia 2027' })).toBeDisabled();
  for (let i = 0; i < 4; i++) await calendar.getByRole('button', { name: 'Późniejszy miesiąc' }).click();
  await calendar.getByRole('button', { name: '1 maja 2027, zdjęcie' }).click(); // later than the other one: they swap
  await expect(dates).toHaveText(['3 lut 2027', '1 maj 2027']);

  // One photo of a pose, and none
  await page.getByRole('radio', { name: 'Bok' }).click();
  await expect(page.locator('.photo-day')).toHaveText('1 maj 2027');
  const form = page.getByRole('dialog', { name: 'Dodaj zdjęcia' });
  await page.getByRole('button', { name: 'Tu pojawi się następne zdjęcie' }).click();
  await form.getByRole('button', { name: 'Anuluj' }).click();
  await page.getByRole('radio', { name: 'Tył' }).click();
  await page.getByRole('button', { name: 'Brak zdjęć z tyłu' }).click();
  await form.getByRole('button', { name: 'Anuluj' }).click();
  await expect(form).toHaveCount(0);
  await page.getByRole('radio', { name: 'Przód' }).click();
  await expect(page.locator('.measure-add')).toContainText('Następne zdjęcia 29 maja');

  await left.getByRole('button', { name: 'Otwórz zdjęcie: przód, 3 lutego 2027' }).click();
  const opened = page.getByRole('dialog', { name: /^Zdjęcie: / });
  await expect(opened.getByRole('heading')).toHaveText('3 lutego 2027 przód');
  await opened.getByRole('button', { name: 'Zamknij' }).click();
  expect(errors).toEqual([]);
});

test('photos: one photo can be cropped, corrected and deleted', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date(2027, 4, 1, 9, 0, 0) });
  await page.goto('/');
  await tab(page, 'Postępy');
  await page.getByRole('tab', { name: 'Zdjęcia' }).click();
  await addPhotos(page, '2027-01-15', { Przód: await makeJpeg(page, 600, 800, '#a33') });
  await addPhotos(page, '2027-05-01', { Przód: await makeJpeg(page, 600, 800, '#33a') });
  const dates = page.locator('.photo-day > button:not(.step)');
  const opened = page.getByRole('dialog', { name: /^Zdjęcie: / });
  const crop = page.getByRole('dialog', { name: 'Kadruj zdjęcie' });
  const edit = page.getByRole('dialog', { name: 'Popraw zdjęcie' });

  // The crop opens as it was saved.
  await page.getByRole('button', { name: 'Otwórz zdjęcie: przód, 15 stycznia 2027' }).click();
  await opened.getByRole('button', { name: 'Kadruj' }).click();
  await crop.locator('.photo-crop').focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('+');
  await page.keyboard.press('ArrowDown');
  const place = () => crop.locator('.crop-frame > img').getAttribute('style');
  const before = await place();
  await crop.getByRole('button', { name: 'Gotowe' }).click();
  await expect(crop).toHaveCount(0);
  expect((await savedPhotos(page))[0]!.crop!.zoom).toBeCloseTo(1.1 ** 4);
  await opened.getByRole('button', { name: 'Kadruj' }).click();
  await expect.poll(place).toBe(before);
  await crop.getByRole('button', { name: 'Anuluj' }).click();

  // Nothing is saved before „Zapisz”.
  await opened.getByRole('button', { name: 'Popraw' }).click();
  await edit.getByRole('radio', { name: 'Tył' }).click();
  await edit.getByRole('button', { name: 'Anuluj' }).click();
  await page.getByRole('alertdialog', { name: 'Wyjść bez zapisywania?' }).getByRole('button', { name: 'Wyjdź' }).click();
  expect((await savedPhotos(page))[0]!.pose).toBe('front');

  // Day, pose and picture together; the new picture has its own crop.
  await opened.getByRole('button', { name: 'Popraw' }).click();
  await edit.getByLabel('Data').fill('');
  await edit.getByRole('button', { name: 'Zapisz' }).click();
  await expect(edit.getByRole('alert')).toHaveText('Wybierz datę');
  await edit.getByLabel('Data').fill('2027-01-20');
  await edit.getByRole('radio', { name: 'Tył' }).click();
  await choosePicture(page, 'Zamień zdjęcie', await makeJpeg(page, 800, 600, '#3a3'));
  await crop.getByRole('button', { name: 'Gotowe' }).click();
  await edit.getByRole('button', { name: 'Zapisz' }).click();
  await expect(opened.getByRole('heading')).toHaveText('20 stycznia 2027 tył');
  await expect.poll(() => opened.locator('.whole-photo img').evaluate((img: HTMLImageElement) => `${img.naturalWidth}x${img.naturalHeight}`)).toBe('800x600');
  expect((await savedPhotos(page))[0]).toMatchObject({ date: '2027-01-20', pose: 'back', size: '800x600', crop: { x: 0.5, y: 0.5, zoom: 1 } });

  // Deleting asks first.
  await opened.getByRole('button', { name: 'Usuń' }).click();
  const remove = page.getByRole('alertdialog', { name: 'Usunąć zdjęcie?' });
  await expect(remove).toContainText('Zniknie zdjęcie z tyłu z 20 stycznia.');
  await expect(remove).toContainText('Tej operacji nie da się cofnąć!');
  await remove.getByRole('button', { name: 'Anuluj' }).click();
  await opened.getByRole('button', { name: 'Usuń' }).click();
  await remove.getByRole('button', { name: 'Usuń' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.photo-day')).toHaveText('1 maj 2027');
  await expect(dates).toHaveCount(0);
  expect(errors).toEqual([]);
});
