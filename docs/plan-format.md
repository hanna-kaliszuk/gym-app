# Plan file format (`.md`)

The app has no built-in plan. A plan is imported from a Markdown file:
**Dziś → „Wczytaj z pliku .md”** (first launch) or **Plany → + → Z pliku .md**.
Before saving, the app shows a preview of the changes.

The file can have three tables. The order and the section headings (`##`) do not matter — a table is
recognized by its column headers. The headers, days and types are written **in Polish**, as below;
upper or lower case and Polish diacritics in them do not matter.

## 1. Plans (required)

| Column | Example | Meaning |
|---|---|---|
| Plan | `Góra` | plan name; rows with the same name make one plan, in the order of the file |
| Ćwiczenie | `Goblet squat (start ok. 16 kg)` | exercise name (in English) + optional notes |
| Serie | `3` | number of sets in this plan, 1 to 20 |
| Limit | `8-12` or `40-60 s` | lower and upper limit of reps (or seconds), at least 1 |
| Skok | `2,5 kg` | progression step, more than 0 |
| Typ | `ciężar` | `ciężar` (weight), `wspomaganie` (assistance), `powtórzenia` (reps, no weight) or `czas` (time) |
| Przerwa | `90 s` | suggested rest: `90 s`, `90`, `2 min` or `2:00`, at most 15 minutes |

Notes in the exercise name (removed from the name):
- `(jednostronne)` — a one-sided exercise,
- `(start ok. 16 kg)` — starting weight, filled in at the first workout.

Other brackets, e.g. `(DL)`, stay part of the name.

An exercise can be in one plan only once. A file with any value out of these limits is not imported: the
app lists the rows to correct.

The same exercise in several plans is **one** exercise with a shared history. The limits and the step
belong to the exercise (the first ones in the file apply), the sets and the rest — to the plan.

## 2. Days (optional)

| Plan | Dzień |
|---|---|
| Góra | poniedziałek |

A plan can have several days: `czwartek, niedziela` in one cell, or one row per day.

Plans with a day form a queue in the order of the weekdays (from Monday, `poniedziałek`). A plan on
several days has a turn on each of them. A plan
without a day can be started by hand and does not move the queue.

## 3. Activities (optional)

| Dzień | Aktywność | Czas |
|---|---|---|
| wtorek | Yoga | 30 min |

Activities to tick off, without a timer. The same activity on several days is one entry with several
days.

## Importing again

- Exercises are matched by name: the history stays, the limits and the step are updated.
- Plans with the same name get the list of exercises from the file. Changes made by hand in such a
  plan (added exercises, sets, rest, order) are lost.
- New plans, exercises and activities are added.
- Exercises in the library, other plans and the workout history are never deleted.

## Full example

A made-up plan: [`tests/fixtures/example-plan.md`](../tests/fixtures/example-plan.md).
