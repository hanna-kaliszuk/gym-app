# Architecture: look (UI) vs. logic (core)

The app has two halves with one door between them.

```
src/
  main.tsx          starts the core, then shows the UI (the only file that touches both)
  core/             LOGIC — data, rules, features. No screens, no styles.
    index.ts        ← the door: everything the UI may use
    api/            what screens need: live data (use… hooks) and actions, per feature
    db/             storage (IndexedDB via Dexie), changes to data
    domain/         rules: progression, the active workout, queue, records, week summary, weekly goals and
                    streak, days of the calendar, history of a day, correcting a finished workout, plans of a day ahead, chart of an exercise, periods, pauses, numbers, dates, order of names,
                    numbers offered for the result of a set
    backup/  import/  photos/  pwa/   backups, .md plan import, photo processing, offline + updates
    texts/          every text of the core: messages for the user, names of days and measurements
    changelog.ts    "what's new", shown by „Sprawdź aktualizacje”
  ui/               LOOK — everything you see and tap
    App.tsx         top bar, bottom bar, which screen is shown
    UpdateWindow.tsx  the window about a new version
    screens/        one file per screen or card (exercises/: the page and windows of one exercise,
                    used by both Ustawienia and Plany; progress/: the cards and windows of Postępy;
                    DayHistory.tsx: what was done on one day; DayAhead.tsx: what is planned for one)
    components.tsx  shared pieces (back link, stepper, weekday pickers)
    SwipeRow.tsx    a row of a list; a swipe to the left opens it, with buttons to delete or archive it
    charts/         line chart, weekly bars, calendar, week strip
    texts/          every text of the screens (pl.tsx), used as T.plan.create
    format.ts       how results are written ("10 × 40 kg")
    hooks.ts        ticking clock, keep-screen-on
    title.ts        title of a page opened inside a tab
    shell.tsx       what a page asks of the frame: "not saved yet", the whole screen, a short note
    planOrder.ts    the chosen order of the lists (all plans, tabs of „Archiwum”), remembered on the phone
    theme.ts        light/dark switch
    styles/
      tokens.css    colors, fonts, sizes, shadows — light and dark
      theme.css     layout and components
```

## The rule

**The UI uses the core only through `src/core/index.ts`.** No screen reads or writes the
database, and no screen implements a rule (progression, queue, records, pause times, what may be
done at a given moment of a workout…).
The core has no screens, styles or JSX. `tests/architecture.test.ts` checks this on every test
run and in CI, so a slip cannot go unnoticed.

What the UI gets from the core:

- **Live data**: `useTrainingHome()`, `useWorkoutScreen(session, now)`, `useWorkoutSummary(id)`,
  `useWeekPlans(date)`, `usePlanEditor(id)`, `useExerciseHistory(id, months)`, `useBody()`, `useBodyGoal()`, `usePhotos()`…
  Each returns plain data ready to show and updates by itself when the data changes
  (`undefined` while loading; `null` when the thing does not exist).
  `useWorkoutScreen` also says what the screen is about (`shown`, `coming`, `upNext`), which main
  action is right now (`mainAction`) and why another one is not possible (`blocked`). Those are codes;
  their texts are in the screen.
- **Actions**: `startWorkout(plan)`, `saveSet(id, result)`, `pauseWorkout(id)`,
  `createPlan(draft)`, `savePlan(id, draft)`, `saveExercise(input)`, `addPhotos(date, photos)`, `exportBackup()`,
  `resetAllData()`, `checkForUpdates()`… What the user can do something about is thrown (or returned) with a
  Polish message (from `core/texts`), ready to show: a `UserError` (`core/domain/errors.ts`). Any other error is technical: screens
  call `errorText(e, 'Nie udało się zapisać')`, which shows the second text then and writes the error to the console.
- **Helpers** for showing values: `formatNumber`, `formatDuration`, `plural`, `WEEKDAY_NAMES`…

The full list, grouped by feature, is in `src/core/index.ts`.

## Changing the look (UI/UX)

| You want to change… | Edit |
| --- | --- |
| Colors, fonts, sizes, shadows, dark theme | `src/ui/styles/tokens.css` |
| Spacing, cards, buttons, layout | `src/ui/styles/theme.css` |
| A screen's layout, order, what is shown | `src/ui/screens/…` |
| Bottom bar, top bar, navigation | `src/ui/App.tsx` |
| Shared controls | `src/ui/components.tsx` |
| Charts' look | `src/ui/charts/` |
| How results are written | `src/ui/format.ts` |
| Words: buttons, titles, questions, notes | `src/ui/texts/pl.tsx` |

None of these can break the data or the rules: the UI can only call the core's actions, which
check everything themselves. A redesign can even replace `src/ui` completely.

## Texts of the screens

**No text is written straight in a screen.** All of them are in `src/ui/texts/pl.tsx`, grouped by where
they are shown, and used as `T.plan.create`. One with a value inside is a function:
`T.plan.changesLost(name)`; one with a bold name inside takes the name as an element. A whole sentence is
one entry, never glued from pieces, as other languages order the words differently. `T.locale` says how
dates are written. English is `en.tsx`, a file of the same shape; `languages.ts` has the few words shown in
every language at once. `tests/uiTexts.test.ts` checks it all.

## Changing a feature or rule

Logic changes go in `src/core` (and its unit tests in `tests/`). If a screen needs something
new — more data or a new action — add it to `src/core/api/…` and export it from
`src/core/index.ts`; then use it in the screen.

## Texts

**No text for the user is written straight in the code.** Those of the core are in `src/core/texts/pl.ts`,
used as `T.plan.nameTaken`; one with a value inside is a function: `T.planFile.unknownDay(day)`. A whole
sentence is one entry, never glued from pieces, as other languages order the words differently. Another
language is another file of the same shape (`en.ts`), added to `texts/index.ts`; `tests/languages.test.ts` checks
that none has a text missing or left in Polish. `src/core/language.ts` keeps the choice; the texts are
taken once, so a change of language opens the app again. `tests/coreTexts.test.ts` checks the code. The words a plan file is
written with (`planMarkdown.ts`) are its format, not texts of the app.

## Tests

- `tests/` — unit tests: rules and data (core), and `architecture.test.ts` (the split).
- `e2e/` — the real app in an iPhone browser: tap through screens like a person. They find
  things by their visible text and role, so a new layout needs test changes only where those
  texts change.
