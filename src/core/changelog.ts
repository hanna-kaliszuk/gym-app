/**
 * What changed in each published version, newest first — shown by "Sprawdź aktualizacje".
 * Add an entry (new `version`, in English, user-facing) with every change that gets published.
 * The build copies this into `version.json`, which the installed app compares with its own.
 */
export interface Release {
  /** Unique, increasing: date + number of the release that day. */
  version: string;
  /** 'YYYY-MM-DD' */
  date: string;
  changes: string[];
}

export const CHANGELOG: Release[] = [
  {
    version: '2027-01-01.13',
    date: '2027-01-01',
    changes: [
      'The app is in English too. Change it in „Ustawienia” › „Aplikacja” › „Wersja językowa”; your data stays. A new phone asks for the language on the first launch.',
    ],
  },
  {
    version: '2027-01-01.12',
    date: '2027-01-01',
    changes: ['Nothing new to see: all texts and error messages now live in one place in the code, which makes another language possible later.'],
  },
  {
    version: '2027-01-01.11',
    date: '2027-01-01',
    changes: ['In „Postępy” › „Pomiary” all the measurements are closed at first; the waist no longer opens by itself. A tap shows the chart.'],
  },
  {
    version: '2027-01-01.10',
    date: '2027-01-01',
    changes: ['When something cannot be saved, the message is always a clear one in Polish, never a technical text of the phone.'],
  },
  {
    version: '2027-01-01.9',
    date: '2027-01-01',
    changes: [
      'Everything in line, to the pixel: notes and errors start at the edge of the cards, texts in cards 16 px from it, and arrows, numbers and buttons end in one line, on every screen and in every window.',
      'The bottom bar is as wide as the cards. In „Dodaj aktywność” on the page of a day „Nowa aktywność” has its plus on the right, like the other rows.',
    ],
  },
  {
    version: '2027-01-01.8',
    date: '2027-01-01',
    changes: [
      'The question before archiving a plan looks the same as at an exercise and an activity: „Archiwizuj” is the orange button, as archiving can be undone.',
    ],
  },
  {
    version: '2027-01-01.7',
    date: '2027-01-01',
    changes: [
      'A plan from a file follows the same limits as one made in the app: 1 to 20 sets, a rest of at most 15 minutes, limits from 1, a step above 0, and each exercise once in a plan. Before, such values were let in and then quietly changed when the plan was saved; now the file is not imported and the rows to correct are listed.',
    ],
  },
  {
    version: '2027-01-01.6',
    date: '2027-01-01',
    changes: [
      '„Archiwum celów” in „Ustawienia” › „Progres”: every goal that has ended, the latest first, reached or not. A tap shows its chart, its start and its end; there it can be deleted.',
      'Setting a new goal no longer deletes the one before. The last goal that ended is taken into the archive by itself, also from an older backup.',
    ],
  },
  {
    version: '2027-01-01.5',
    date: '2027-01-01',
    changes: [
      '„Wyzeruj kolejkę” in „Ustawienia” › „Trening”: after missed days the plan of the nearest training day is next again. It first says which workout that will be; plans and history stay as they are.',
    ],
  },
  {
    version: '2027-01-01.4',
    date: '2027-01-01',
    changes: [
      'A tap on the chart of an exercise shows the day and every set of that workout in a bubble, also on the small chart in „Postępy” › „Trening”. There the exercise now opens with a tap on its name.',
      '„Miesiąc” in the calendar of workouts is now the present month, in its real shape and with its name, not the last five weeks.',
    ],
  },
  {
    version: '2027-01-01.3',
    date: '2027-01-01',
    changes: [
      '„Dziś” says at the top when it is time to measure or to take photos; a tap opens adding right there. The colour gets darker with each day of delay.',
      'An exclamation mark at „Postępy” as long as measurements or photos are due.',
      'The days of delay start again at every next term, on „Dziś”, in „Postępy” and in „Ustawienia”.',
    ],
  },
  {
    version: '2027-01-01.2',
    date: '2027-01-01',
    changes: [
      'On „Dziś” a tap on a day of the week opens it: a past day and today show what was done, and a forgotten workout or activity can be added there.',
      'A day ahead shows its plan and activities. After a missed workout it also says from which day the plan was moved.',
      'Without training days the card on „Dziś” points to „Plany”, where the days are set.',
    ],
  },
  {
    version: '2027-01-01.1',
    date: '2027-01-01',
    changes: [
      'Names are in the same order on every list: „Plan 2” before „Plan 10”, and Polish letters in their places.',
    ],
  },
  {
    version: '2026-12-31.11',
    date: '2026-12-31',
    changes: [
      'The page of a plan says how long its workout usually takes, and from how many workouts that comes.',
      'A plan not trained yet no longer shows a made-up 60 minutes.',
    ],
  },
  {
    version: '2026-12-31.10',
    date: '2026-12-31',
    changes: [
      'Several exercises can be added to a plan at once, from the same list as in a new plan, with search and the filter of types.',
      'A new exercise made on the way comes back to that list already chosen.',
    ],
  },
  {
    version: '2026-12-31.9',
    date: '2026-12-31',
    changes: [
      'A new plan is put together with its exercises, sets, rests and order, and saved all at once with „Zapisz plan”.',
      'On the page of a plan nothing changes before „Zapisz zmiany”; leaving with something changed asks first.',
      'During a rest the card of the coming set shows only its load, without the number of repetitions.',
    ],
  },
  {
    version: '2026-12-31.8',
    date: '2026-12-31',
    changes: [
      'A new look of the summary after a workout: the time and the number of sets, the new records with their results, and all exercises on one screen.',
      'On the summary a tap on an exercise opens its sets, the same as in „Historia treningu”: they can be corrected and new ones added, also to an exercise that was left out.',
      '„Dziś” shows the time of a plan only after its first finished workout.',
    ],
  },
  {
    version: '2026-12-31.7',
    date: '2026-12-31',
    changes: ['Saving a set: the chosen number is only orange, without a line under it.'],
  },
  {
    version: '2026-12-31.6',
    date: '2026-12-31',
    changes: [
      'The window for starting a workout has a new look: the next plan in the queue is at the top and chosen at first, the others follow in the order of their turns, and the orange button names the chosen one.',
      'A new look of the active workout: a larger clock and target, and the main button always in one place, also when saving a set.',
      'During a rest one card shows the coming set and its load; a new load changes the target at once. The table of sets stays in view during a set.',
      'Saving a set without a load marks the field instead of opening another window.',
      '„Więcej” is tidier: the list of exercises first, then the rare actions.',
      'Ending a workout with a set not saved yet asks whether to save it first.',
      'The sets of an exercise left in the middle can be corrected as soon as it comes back.',
    ],
  },
  {
    version: '2026-12-31.5',
    date: '2026-12-31',
    changes: [
      'A tap on „Plany” in the bottom bar goes back to the week from the page of a day, a plan or an exercise.',
      'Every question before something is lost for good says so in the same words: „Tej operacji nie da się cofnąć!”.',
    ],
  },
  {
    version: '2026-12-31.4',
    date: '2026-12-31',
    changes: ['„Postępy” › „Zdjęcia”: a tap on the empty place of a photo opens „Dodaj zdjęcia”.'],
  },
  {
    version: '2026-12-31.3',
    date: '2026-12-31',
    changes: [
      '„Postępy” has a fourth tab, „Zdjęcia”: two photos next to each other, with arrows and a calendar to choose the days.',
      '„Dodaj zdjęcia” adds the front, the side and the back at once.',
      'Photos can be cropped, with the earlier photo pale over the new one to line them up. The crop is saved, also in the backup; the whole photo is kept.',
      'A tap on a photo shows all of it; there it can be cropped, corrected or deleted.',
    ],
  },
  {
    version: '2026-12-31.2',
    date: '2026-12-31',
    changes: [
      '„Dziś” says when it is the last day of the goal, when its date has passed and when the goal is reached; a tap opens „Cel”.',
      'Activities on „Dziś” are easier to read: the name first, its time next to it, the circle on the right. „Dodaj aktywność” is now the last row of the list.',
      '„Postępy” › „Cel”: when the goal is reached or its date has passed, a card in place of the chart says so, and there the goal is ended or extended. No more windows about it.',
      'The last day of the goal says what is still missing. An ended goal is easier to read, and „Dodaj pomiary” stays in one place.',
      'With a goal to lose, its value stands under the target and no longer on the line.',
      'With reduced motion turned on in the phone, the chart of the goal no longer moves.',
    ],
  },
  {
    version: '2026-12-31.1',
    date: '2026-12-31',
    changes: [
      '„Postępy” › „Pomiary” has a new look: a large „Dodaj pomiary”, and all results of one day with their changes and charts.',
      'The calendar goes to the measurements of any day; the pencil corrects them, and a whole day can be deleted.',
      '„Dodaj pomiary” in „Cel” opens the window at once.',
      'Own measurements can no longer be added: there are five, body weight, waist, hips, thigh and biceps.',
    ],
  },
  {
    version: '2026-12-30.4',
    date: '2026-12-30',
    changes: [
      '„Ustawienia” has a new group „Progres” with two pages: „Cel” and „Przypomnienia”.',
      'As long as there is no monthly pace of the goal, „Tempo na miesiąc” says when it will show.',
    ],
  },
  {
    version: '2026-12-30.3',
    date: '2026-12-30',
    changes: ['The chart of a goal to lose no longer looks upside down: its fill is under the line, as with a goal to gain.'],
  },
  {
    version: '2026-12-30.2',
    date: '2026-12-30',
    changes: [
      '„Postępy” has three tabs: „Trening”, „Cel” and „Pomiary”. „Pomiary” is the former „Ciało”.',
      'New tab „Cel”: how much of the goal is done, a chart of the way to the target, what is left, and the pace of the last three months against the one that is needed.',
      'Tap the chart to see a measurement with its date; move your finger sideways to go through them. Tap the target to see its value and date.',
      'The app tells you when the goal is reached and when its date has passed: end the goal, extend it, or decide later.',
    ],
  },
  {
    version: '2026-12-30.1',
    date: '2026-12-30',
    changes: [
      'New page „Ustawienia” › „Cel i przypomnienia”: set one goal for a body measurement, with its start, target and optional dates. Its chart in „Postępy” › „Ciało” will come in a later version.',
      'There you also choose how often to measure and take photos, and see when the next time is.',
      'The measurement „Ramię” is now called „Biceps”; its values stay. „Klatka” is removed together with its values.',
    ],
  },
  {
    version: '2026-12-29.6',
    date: '2026-12-29',
    changes: [
      '„Historia treningu”: the pencil corrects the date and the length of a workout, and the round plus adds an exercise from outside the plan.',
      'Tap an exercise there and then „Edytuj” to correct, add and delete its sets in one go; „Pomiń” in the corner leaves out the whole exercise. The question mark opens its details.',
      'Workouts no longer show an hour, only how long they took. You can type in the length also when adding a past workout.',
      'Leaving a window with unsaved changes asks first.',
    ],
  },
  {
    version: '2026-12-29.5',
    date: '2026-12-29',
    changes: [
      'Sets are now written with repetitions first: „10 × 50 kg” instead of „50 kg × 10”, in the whole app.',
      'An exercise in „Ustawienia” › „Ćwiczenia” has two tabs: „Szczegóły”, where a tap on a row changes it, and „Wyniki” with its chart, record and workouts.',
      '„Historia ćwiczenia” looks the same as „Wyniki”: a clearer chart with your record marked, and the workouts in a small table.',
      'The chart shows the load you used in most sets of a workout, not the heaviest one.',
    ],
  },
  {
    version: '2026-12-29.4',
    date: '2026-12-29',
    changes: ['„Postępy” › „Trening” fits on one screen: the calendar and the chart adapt to the height of your phone.'],
  },
  {
    version: '2026-12-29.3',
    date: '2026-12-29',
    changes: [
      'A new page „Historia treningu”: the date, the plan, the time and the exercises of a workout on one screen. Tap an exercise to see its sets.',
      'Sets of a finished workout can be corrected all at once, and new ones added, also to an exercise that was left out.',
      'Long lists fit on the screen: swipe the card sideways for more. In „Plany”, „Historia ćwiczenia” and „Historia treningu”.',
      '„Ustawienia” › „Wykresy” is simpler: the exercise of the chart is chosen in a window, those you do most often first.',
    ],
  },
  {
    version: '2026-12-29.2',
    date: '2026-12-29',
    changes: [
      'A tap on the chart in „Postępy” opens the new page „Historia ćwiczenia”: the change in percent, the record and the last workouts. Tap the chart to see a workout.',
      '„Wszystkie” on that page opens all workouts with the exercise, with numbered pages.',
      'The calendar and the chart in „Postępy” can show a month. Choose the period of each in „Ustawienia” › „Wykresy”.',
      '„Dziś” shows a day without activities as a quiet row.',
      'In the dark theme, the colours of the calendar are easier to tell apart.',
    ],
  },
  {
    version: '2026-12-29.1',
    date: '2026-12-29',
    changes: [
      '„Postępy” has two tabs: „Trening” and „Ciało”.',
      'A new calendar „Treningi”: the last weeks at a glance, with activities too. Tap it for the month, and a day for what you did then.',
      'Past days can be changed: add or delete activities and workouts, also a workout you did not record at the time.',
      'New tiles: the weekly goal, and the streak of weeks in which you met it.',
      'A chart of one exercise with its change in percent. Choose the exercise and the period in „Ustawienia” › „Wykres ćwiczenia”.',
      'The old overview, the list of new records and the list of exercises are gone from „Postępy”.',
    ],
  },
  {
    version: '2026-12-28.9',
    date: '2026-12-28',
    changes: [
      'A new page of a plan: change its name with the pencil, tap an exercise to set its sets and rest, drag exercises to change their order.',
      'Plans can be archived, and restored from „Archiwum” with their days.',
      'In „Archiwum”, swipe a row to the left to restore it.',
      '„Archiwum” has tabs for plans, exercises and activities, a search field, and a page with the details of each. Sort each tab by name, days, time, what you did last or archived last.',
    ],
  },
  {
    version: '2026-12-28.8',
    date: '2026-12-28',
    changes: [
      'A file with a plan can now have up to 5 MB, and a file with many mistakes no longer slows the app down.',
      'Buttons and texts that delete are in neutral colours in the whole app.',
    ],
  },
  {
    version: '2026-12-28.7',
    date: '2026-12-28',
    changes: [
      'A row swiped to the left stays open, with buttons to tap: „Usuń” and, for exercises and activities in „Ustawienia”, „Archiwizuj”.',
      'Activities can be archived and restored from „Archiwum”.',
      'An exercise with history can be deleted, together with all its data. Your past workouts stay.',
      'Before anything is deleted, „Anuluj” is now the button that stands out.',
      'All text fields have a new look, with the name above the field.',
      '„Plany”: clearer words for plans without a day.',
    ],
  },
  {
    version: '2026-12-28.6',
    date: '2026-12-28',
    changes: ['„Dziś” without a plan: a simpler card, without the label „Polecane”.'],
  },
  {
    version: '2026-12-28.5',
    date: '2026-12-28',
    changes: [
      '„Dziś” without a plan has a new look, and you can create your own plan right there.',
      '„Wyzeruj dane” shows when your last backup was made, points out a mistake in the text, and confirms when the data is gone.',
      'The button that deletes the data stays above the keyboard.',
    ],
  },
  {
    version: '2026-12-28.4',
    date: '2026-12-28',
    changes: [
      '„Wyzeruj dane” in „Ustawienia” is now a page: easier to read, with a button to make a backup first.',
      'Text fields there and in „Nowy plan” have a clearer edge.',
    ],
  },
  {
    version: '2026-12-28.3',
    date: '2026-12-28',
    changes: [
      'The button that updates the app is green.',
      'No ring around the filter and sort icons after a tap.',
    ],
  },
  {
    version: '2026-12-28.2',
    date: '2026-12-28',
    changes: [
      '„Plany”: under the week there is now a list of all your plans, also the ones without a day.',
      'With three or more plans, sort them by days, time or name; the app remembers your choice.',
      'A dot marks today in the week: orange, and green after a workout.',
      'The plus that adds a plan is now next to „Wszystkie plany”.',
    ],
  },
  {
    version: '2026-12-28.1',
    date: '2026-12-28',
    changes: [
      '„Plany”: tap a day to see its plans and activities, add to it, or swipe to the left to take something off only that day.',
      'An activity opened from a day can also be deleted from that day with a button in its window.',
      'In windows, „Anuluj” is raised, and chosen days no longer touch each other.',
    ],
  },
  {
    version: '2026-12-27.13',
    date: '2026-12-27',
    changes: [
      '„Plany” shows your week, Monday to Sunday, with the plan of each day; plans without a day are under „Dodatkowe plany”.',
      'Tap a day without a plan to put one of your plans there too, make a new one, or add one from an .md file.',
      'The plus at the top adds a plan: a new one with its days, or „Z pliku .md” (moved here from „Ustawienia”).',
      'Windows: a darker page behind them and a quieter „Anuluj”, the same in the whole app.',
    ],
  },
  {
    version: '2026-12-27.12',
    date: '2026-12-27',
    changes: ['Buttons on every screen shrink a little when pressed.'],
  },
  {
    version: '2026-12-27.11',
    date: '2026-12-27',
    changes: ['„Wyzeruj dane” at the bottom of „Ustawienia” deletes all data in the app, only after typing a phrase. Export a backup first.'],
  },
  {
    version: '2026-12-27.10',
    date: '2026-12-27',
    changes: [
      '„Ćwiczenia” moved from „Plany” to „Ustawienia”: search, choose the type to show, add and edit; an exercise says which plans use it.',
      'Swipe an exercise to the left to archive it. „Archiwum” in „Ustawienia” brings it back; its history stays.',
      '„Dni treningowe” is no longer in „Ustawienia”: choose the days in the plan itself.',
    ],
  },
  {
    version: '2026-12-27.9',
    date: '2026-12-27',
    changes: [
      '„Plan z pliku .md” in the style of „Dziś”: a short preview in a window before anything changes; errors in the file are listed with their lines.',
      '„Aktywności”: a note says where to tick them off, and an empty list says what to do.',
    ],
  },
  {
    version: '2026-12-27.8',
    date: '2026-12-27',
    changes: [
      '„Kopia zapasowa” in the style of „Dziś”: one card says whether you have a recent backup, with large buttons under it.',
      'Before restoring, a window in the middle of the screen shows what is in the backup.',
    ],
  },
  {
    version: '2026-12-27.7',
    date: '2026-12-27',
    changes: [
      '„Ustawienia”: a simpler list in the style of „Dziś”. Only what needs you is marked: no recent backup, or a new version („!”).',
      '„Dni treningowe” in the same style; the days of a plan are chosen in a window in the middle of the screen, also in „Plany”.',
      '„Aktualizacje” in the same style: how things are now is in one card, with a large button under it.',
      'Larger text on „Dziś”, in „Ustawienia” and in the lists of activities.',
    ],
  },
  {
    version: '2026-12-27.6',
    date: '2026-12-27',
    changes: [
      'Activities: new windows in the middle of the screen, in the style of „Dziś”; the list on „Dziś” is headed „Dzisiejsze aktywności”.',
      'Swipe an activity to the left to delete it (the app asks first).',
      'A new version is announced in a window, never during a workout; after „Później” an orange „!” stays at „Ustawienia”.',
    ],
  },
  {
    version: '2026-12-27.5',
    date: '2026-12-27',
    changes: [
      'New look of „Dziś”: raised cards, a green one after the workout and a sand one on a day off; activities are ticked off with a small animation.',
      'The week always shows the dates; today is raised, with a dot while its workout is waiting.',
      'New floating bottom bar; „Postępy” and „Dziś” changed places.',
      'A workout ends only by finishing or discarding it: „Wyjdź bez kończenia” is gone.',
      'Fix: after a workout without any set, today is no longer marked as waiting.',
    ],
  },
  {
    version: '2026-12-27.4',
    date: '2026-12-27',
    changes: [
      'New start screen „Dziś”: one window says if there is a workout today, if it is done, or if it is a day off.',
      'New bottom bar with icons; the round button starts any plan on any day, or returns to the workout.',
      'A workout has the whole screen, without the bottom bar.',
      'The week is counted as done/planned; the chart of the last 8 weeks is in „Postępy”.',
    ],
  },
  {
    version: '2026-12-27.3',
    date: '2026-12-27',
    changes: [
      '„Na dziś”: the plus ticks off an activity on a day it is not planned for; its days stay as they are.',
      '„Dodaj +” under the plus adds a new activity: only for today, or a regular one on chosen days.',
      'The days of activities are changed in „Ustawienia” → „Aktywności”; the calendar icon is gone.',
    ],
  },
  {
    version: '2026-12-27.2',
    date: '2026-12-27',
    changes: [
      'New targets: every set has its own, one rep more than in the same set last time. When all planned sets reach the upper limit, the load grows and reps start from the lower limit.',
      'Different loads in one exercise even out: when at least half of the sets reached the heavier load, it becomes the target for all of them.',
      'Changing the load during a workout changes the target too: first the lower limit, then what you did with that load.',
      '„Więcej” → „Ćwiczenia”: go to any exercise of the plan, e.g. when a machine is taken. The one left comes back later.',
      '„Pomiń ćwiczenie” means not today: it is not proposed again, but can still be chosen from the list.',
      'Settings are no longer under „Więcej”; during a workout they are on the other tabs.',
    ],
  },
  {
    version: '2026-12-27.1',
    date: '2026-12-27',
    changes: [
      '„Trening”: a new start screen that fits without scrolling: this week, the plan to start, the weekly goal and today\'s activities.',
      'Workout: less on the screen. The load of the coming set is chosen during the rest and is not lost when the app is closed.',
      'After „Koniec serii” the rest starts at once and the set is saved in a window from the bottom; „Później” leaves it for a moment.',
      'Reps are picked from a row of numbers with one tap; timed sets take their result from the clock.',
      'One-sided exercises: every set is saved with its side, left (L) or right (P).',
      'The weekly goal counts only workouts with at least one saved set.',
    ],
  },
  {
    version: '2026-12-26.9',
    date: '2026-12-26',
    changes: [
      'Restoring from a backup asks in a window of its own, with „Anuluj” and „Zastąp moje dane”.',
      'A paused workout clock no longer jumps by a second.',
    ],
  },
  {
    version: '2026-12-26.8',
    date: '2026-12-26',
    changes: [
      'The top of the app is no longer blurred on iOS 26 and later. For this the icon has to be added to the home screen again — make a backup first, removing the icon deletes the data.',
      'Backup: a file that is damaged, too big or not from this app is refused before anything changes.',
      '„Postępy”: the calendar opens on the current month; new records show the previous best.',
      '„Ustawienia”: a downloaded update is offered right away; the same names and short days (Pn, Cz) everywhere.',
      'The name of the open page is at the top of the screen, e.g. the exercise.',
    ],
  },
  {
    version: '2026-12-26.7',
    date: '2026-12-26',
    changes: [
      'A plan can be done on several days, e.g. Thursday and Sunday. Each day is its own turn in the queue.',
      'Every plan shows how long it takes, worked out from its last workouts (1 hour until there are any).',
      '„Ustawienia” is now a short list with the current state; each item opens its own page.',
      'Backup: a clear warning when there is none or it is over 30 days old.',
      'Importing a plan again warns which plans will get their list of exercises replaced.',
    ],
  },
  {
    version: '2026-12-26.6',
    date: '2026-12-26',
    changes: [
      'New look: warmer colors, better contrast and bigger buttons, in the light and dark theme.',
      "Workout: the main button always in the same place, faster entry of weight and reps, last time's results next to today's.",
      '„Postępy” opens with an overview: the goal for this week, a calendar, the number of workouts and new records.',
      'Calendar: a week, a month, 3 months or a year. Tap a green day to see the workout.',
      'Exercise details: chart and history for the chosen period.',
      'Switch between the light and dark theme with the icon at the top, next to settings.',
    ],
  },
  {
    version: '2026-12-26.5',
    date: '2026-12-26',
    changes: [
      'Fix: after an update the app could show a blank screen. Now it repairs itself when opened (your data stays), and an incomplete update is not installed.',
    ],
  },
  {
    version: '2026-12-26.4',
    date: '2026-12-26',
    changes: [
      'Photo editing: tap a photo to change its pose or date, replace it or delete it.',
    ],
  },
  {
    version: '2026-12-26.3',
    date: '2026-12-26',
    changes: [
      'Pausing a workout: stops all clocks; the pause does not count towards the workout, sets or rests.',
      "„Ustawienia” → „Sprawdź aktualizacje”: shows what's new and installs the new version.",
    ],
  },
  {
    version: '2026-12-26.2',
    date: '2026-12-26',
    changes: [
      'Deleting a finished workout (e.g. one finished by mistake).',
      '„Postępy” → „Treningi”: a list of all finished workouts.',
    ],
  },
  {
    version: '2026-12-26.1',
    date: '2026-12-26',
    changes: ['First version: plans, workouts, progress, photos, backup, works offline.'],
  },
];

export const CURRENT = CHANGELOG[0]!;

/** Releases newer than `version` (all listed ones if it is unknown), newest first. */
export function changesSince(remote: Release[], version: string): Release[] {
  const i = remote.findIndex((r) => r.version === version);
  return i === -1 ? remote : remote.slice(0, i);
}
