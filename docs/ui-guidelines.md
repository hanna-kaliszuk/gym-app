# UI guidelines

Decisions about the look, so that every screen stays consistent. Read this before changing or adding a
screen, and add each new decision here. Values live in `src/ui/styles/tokens.css`; this file says when to
use them.

Status: **agreed** = in the app or decided; **proposed** = shown in a mockup, waiting for approval.

## Before showing or building anything

Is it useful? Does it look good? Is it easy to read? Check 390 and 320 px, both themes, long names, no
data yet, and several items at once.

## Alignment

| What | Rule | Status |
| --- | --- | --- |
| Left and right edges | To the pixel, in the whole app. A heading, a label or a note next to a card starts exactly at the edge of the card, never a few pixels inside or outside it. Texts in all cards of a screen start at one line (16 px from the edge of the card). Measure it, do not judge by eye | agreed |
| — in a card | `--card-pad` (16 px) on both sides, also in large cards such as the workout on "Dziś". On the right the arrows, numbers, buttons and switches end in one line. What counts is the drawn icon, not its box: an arrow ends about 17 px from the edge of the card | agreed 2027-01-01 |
| — in a window | 20 px from the edge of the window on both sides, in every window, also the calendar, a day and the sets of an exercise; 16 px in those at the bottom of the screen | agreed 2027-01-01 |
| — an icon without a circle | Alone on the right (the order in "Archiwum", the order of exercises in "Serie i przerwy"), its drawn edge is in line with the cards; the area to tap is wider | agreed 2027-01-01 |
| — the bottom bar | As wide as the cards: 16 px from the sides (`--tab-side`) | agreed 2027-01-01 |
| — exceptions | The names in "Plany" are 24 px from the edge of the card, which leaves room for the dot of today; the arrows there are at 16 px as everywhere | agreed 2027-01-01 |
| — the test | `e2e/alignment.spec.ts` guards the edges of the main screens at 390 and 320 px | agreed 2027-01-01 |

## Windows (dialogs)

| What | Rule | Status |
| --- | --- | --- |
| Place | In the middle of the screen, 16 px from the sides, corners 28 px | agreed |
| — starting a workout, and in a workout | At the bottom of the screen, over its whole width: easy to tap with the thumb, without moving the hand across the screen. They stay there; the middle was considered and dropped. Only their look is that of the other windows. In the code: class `sheet` | agreed |
| Darkening of the page behind | `rgba(0, 0, 0, 0.6)`, the same under every window in the app. Not more: the workout clock has to stay readable | agreed |
| Colour | The window is darker (`--bg`), what can be chosen or filled in on it is lighter (`--surface`), as in "Dodaj kolejną aktywność" on "Dziś". The same in every window; a window all in one light brown was tried and dropped | agreed |
| Two equal choices | Next to each other, as two buttons with an icon, never one under the other | agreed |
| Main action | One orange button; "Anuluj" next to it or under it | agreed |
| Choosing from a list | No "Anuluj": a small round cross at the title closes the window ("Dodaj plan" on the page of a day). Not where a tap only chooses and a button confirms, as in the window for starting a workout | agreed |
| Only information | A green tick in a circle, one sentence in the middle, and the round cross in the top right corner; no other button ("Dane zostały usunięte pomyślnie") | agreed |
| Text field | Always sunken and a little darker than what is around it (`.well-field`: `--field`, `--shadow-well`), never raised like a button; its name above it, like other small headings. While typing: a thin 2 px ring. **In the whole app, on pages as well as in windows.** In the code: `TextField`, or the classes next to `.well-field` in `theme.css`. The number picked in a row of results in a workout is a choice, not a field, and stays orange | agreed |
| Unit of a field | Inside it, on the right, in small muted capitals ("KG", "MIN") | proposed |
| Short fields with numbers | Two next to each other (the limits of an exercise, body measurements); a name always alone | proposed |
| Search | The same sunken field with a magnifier instead of a name above it | proposed |
| List to choose from in a form | Looks like the text fields next to it, with an arrow | proposed |
| Main action not possible yet | Dimmed until what is required is filled in | agreed for "Nowy plan" |
| Hint for one state | Shown only in that state, but its place is always kept, so that the window does not jump; in line with the left edge of the headings | agreed |
| Error of a field in a window | A red edge inside the field, the message in the place of the hint under it, and the cursor in the field. There is always room for two lines, so the buttons do not move | agreed for "Cel" |
| Nothing chosen for the user | A day is selected at the start only if the window was opened from that day | agreed |
| "Anuluj" | A full button, raised like the cards, still calmer than the main action. 48 px high on its own; next to another button as high as that one. A flat, quiet fill was tried and dropped: it looked as if it could not be tapped | agreed |
| — values | Class `cancel`, `--surface` with `--shadow-low`. In a workout and in the windows at the bottom every `raised` button looks like this | agreed |
| Days to choose | Two chosen days next to each other never touch: a circle of at most 38 px (narrower on small screens) with at least 4 px between them, while the whole cell stays tappable. In every window with days | agreed |

## The window for starting a workout

Opened with the round button at the bottom. Mockup: the private canvas, page `mock-a`, boards 1–5, accepted on 2026-12-31. Light theme only there; the dark one comes from the tokens. In the code: `StartSheet`, class `start-sheet`.

| What | Rule | Status |
| --- | --- | --- |
| The window | At the bottom, `--bg`, top corners 28 px, 24 px over the title and 16 px at the sides, the title "Jaki trening?" 22 px | agreed |
| The plans | One raised card (`--surface`, `--shadow-low`, corners 20 px), rows of 68 px with a line of 1.5 px between them: the name 18 px bold, on one line, cut with "…"; under it "5 ćwiczeń · ok. 47 min", 15 px, muted. No time at all before the first finished workout | agreed |
| — the choice | A circle of 28 px on the right, orange with a tick when chosen. The row has no background of its own | agreed |
| — the next one in the queue | An orange dot of 7 px and "NASTĘPNY" in small muted capitals after its name, never cut: the name gives way | agreed |
| — their order | The same plan as on "Dziś" first, and chosen; then the others in the order of their nearest turns, each once; plans without a day last, by name. Only plans with exercises. Replaces "always in the same order" | agreed |
| — more than 3 | On swiped cards with dots (`SwipeCards`, `fixed={3}`). The height is the same on every card, so the buttons never move | agreed |
| The buttons | "Anuluj" (118 px, 96 px on the narrowest phones) on the left, the orange one on the right, both 60 px high. On the orange one "Zacznij trening" and under it the chosen plan, cut with "…", as its card may be out of view | agreed |
| An error | Between the plans and the buttons, which stay in their place | proposed |
| Without plans | "Nie ma jeszcze czego zacząć", "Dodaj plan i jego ćwiczenia w zakładce Plany.", "Anuluj" and the orange "Przejdź do planów" | agreed |

## The active workout

Mockup: the private canvas, page `mock-b`, boards 1–21, accepted on 2026-12-31. Light theme only there; the dark one comes from the tokens. In the code: `ActiveWorkout`, `SetWindow`, `LoadField`, `MoreSheet`; what the screen says and allows comes from `workoutScreen` in the core. No bottom bar, no total time of the workout, no sounds.

| What | Rule | Status |
| --- | --- | --- |
| The clock | 84 px (64 px on low phones), over it the name (22 px) and "PRZERWA · SERIA 2/3" (18 px). An hour makes the digits smaller, never cut. 104 px was dropped as out of proportion | agreed |
| — the target | Only during a set, under the clock: a small "CEL" and "11 × 40 kg", 24 px, semibold, without a line above it | agreed |
| — after the end of a rest | Only "+0:28": no other colour, no more words. "Start serii" turns orange; while the rest counts down it is light | agreed |
| — paused | Grey digits (`--clock-paused`), "PAUZA" in the line over them, "Wznów trening" over the whole width | agreed |
| — after the last set | A green tick and "Wszystko zrobione" in place of the clock, the name of the last exercise over its sets, "Zakończ trening" | agreed |
| The main button | Always in one place and 80 px high (64 px only on phones under 600 px), also "Zapisz serię" and "Zapisz" in the windows (`--main-h`, `--dock-bottom`). On the left, the pause as an icon on the right; the other way round looked crooked. With a lot of sets the content scrolls under it | agreed |
| "Następna seria" | One card in a rest, only with the load of the coming set: "[40 KG] − +", the number 24 px. The number of repetitions ("10 ×") was dropped; the target shows once the set starts, and follows the load. No word "Ciężar"; only "WSPOMAGANIE", "OBCIĄŻENIE" or "NA STRONĘ" on the right | agreed |
| — the unit | "KG" in the same small muted capitals as "SERIA", also in the windows for saving and correcting a set | agreed for the rest, the windows proposed |
| The table of sets | "SERIA", "OSTATNIO", "DZIŚ", in view during a set too. Only the results of today are bold; the current row has a fill (`--row-current`) | agreed |
| Saving a set | One card: the load as text with a pencil, the numbers to pick with "CEL 11" on the right. The picked number is only orange; a tap on it still opens the keyboard. A short line under it was dropped | agreed |
| — without a load | No other window: a red edge and "Wpisz ciężar" in the line of the field's name, and the cursor in the field | agreed |
| "Popraw serię" | The same window with the load open; "POPRAW SERIĘ 3" next to the name of the exercise | agreed |
| "Więcej" | The list of exercises on a card of its own, under it skipping, an extra set and correcting the last one; what is not possible now is not shown. "Odrzuć trening" flat, "Zakończ trening" raised | agreed |
| — the list | Rows of 56 px: name, "3/3" or "TERAZ · 0/3", a grey arrow or a green tick | agreed |
| Ending with a set not saved | "Zapisać tę serię?": "Zapisz i zakończ" opens the window for saving, and the workout ends only once the set is saved; "Później" there calls the ending off. "Wróć" and "Zakończ bez niej" under it | agreed; what "Później" does is proposed |
| Discarding | "Wróć" is orange, "Odrzuć" raised, "Tej operacji nie da się cofnąć!" bold in a line of its own | agreed |

## The summary after a workout

Mockup: the private canvas, page `mock-c`, accepted on 2026-12-31. Light theme only there; the dark one comes from the tokens. In the code: `WorkoutSummary`, class `workout-summary`; the rows and windows of exercises are those of "Historia treningu" (`WorkoutExercises`, `DeleteWorkout`). No bottom bar, no title at the top, no time of the warm-up or of pauses.

| What | Rule | Status |
| --- | --- | --- |
| Top card | A green tick (52 px), "Trening zapisany" 26 px, the plan under it on one line, cut with "…"; under a line the time ("47 min", without pauses) and the number of sets side by side, 22 px, semibold | agreed |
| — ended early | "Zakończony wcześniej" on a line of its own and "4 z 17" at the sets. Only sets of the plan count there, without extra ones | agreed; the extra ones are proposed |
| "Nowe rekordy" | One: "Nowy rekord". A heading over the card, like "Ćwiczenia" (18 px), without an icon. In a row only the name (at most two lines) and the new result; nothing to tap. One record of an exercise, its best. Without records neither the heading nor the card | agreed |
| — many | Up to 4 in view, more are swiped by 4, with dots | agreed |
| — values | Rows of 54 px; from 4 records on 46 px and 8 px between the sections, or two exercises would not fit under them | proposed |
| "Ćwiczenia" | No number at the heading, no mark of a record in the rows. As many on a card as fit over the buttons, at least 2, the others swiped (`SwipeCards`) | agreed |
| Scrolling down | None at 390 × 844, also with many records; only on small phones | agreed |
| A tap on an exercise | The window from "Historia treningu", with "Edytuj", without "?" | agreed |
| The buttons | Always in view: the orange "Gotowe" 60 px, 20 px under it the flat "Usuń trening" 48 px, which asks as in "Historia treningu" | agreed |

## Lists and cards

| What | Rule | Status |
| --- | --- | --- |
| Hierarchy | What matters is raised, the rest is flat and quieter. Not a column of identical cards | agreed |
| Proportions | A row must not outweigh the heading above it: the heading is clearly larger than the text in the rows | agreed |
| — "Plany" | Heading 20 px, rows 16 px; a day with a plan 52 px high, a free day 44 px, corners 16 px | agreed |
| The week in "Plany" | One rounded panel in a quiet colour (`--surface-well`); days with a plan are raised tiles in it, free days flat rows | agreed |
| Edge of a window | In the dark theme a thin light line around it (`--window-edge`): a dark window on a darkened page had no visible edge. None in the light one | agreed |
| Shadows of tiles | Medium: clearly raised, but not sticking out of the page. Both extremes were tried and rejected: `--shadow-surface` is too strong here, a 3 px hairline shadow too flat | agreed |
| — values | `--shadow-low`; also for the cards in every window | agreed |
| Name of the plan in a row | Capitals, in a colour close to the name of the day, clearly stronger than free days | agreed |
| — values | `--on-tile` | agreed |
| Two plans on one day | Under each other with a "+" after the first name; one arrow, which opens the page of the day | agreed |
| Rows that open something | A small muted arrow on the right, on every day of the week, also one without a plan | agreed |
| Rows that add something | A small muted plus in the place of the arrow ("Dodaj plan" on the page of a day, a plan in the window it opens; its title is the same, "Dodaj plan", not a question about the day) | agreed |
| Nothing to show in a row | Leave it blank, no "BRAK PLANU": the quiet row says it. Screen readers still get a full label | agreed |
| Plus that adds | A small round plus at the heading of the list it adds to, on the right edge ("Plany", the page of a day). In "Plany" it was in the title row before. Not on "Dziś": its list has no heading, so the last row adds | agreed |
| Empty section of a page | No "Brak…": one flat row over the full width (`--surface-well`) that adds the first thing, with a plus on the right ("Dodaj plan"). The round plus at the heading appears only when the section has something in it. On "Dziś" the card then has only its last row, "Dodaj aktywność" | agreed for the page of a day and "Plany" |
| "Dziś" without any plan | One raised card in the middle of the free space, as large as the workout card: the recommended way ("Wczytaj z pliku .md") orange, without a label "Polecane" (tried and dropped: the colour says it), "Stwórz własny plan" raised and neutral under it | agreed |
| Short labels on the right | Muted small capitals, as "SERIA" in the workout timer | agreed |
| All plans ("Plany") | One raised card of rows under the week: name on the left, days on the right ("PN, PT"), "BEZ DNIA" without one. Names start on the same line as the names of the days, 24 px from the edge of the card | agreed |
| Today in the week | Only a 7 px dot left of the name: orange, green after a workout. The label "DZIŚ", a bold name and an all-orange tile were tried and dropped | agreed |
| Sorting | A quiet grey icon without a circle, left of the plus, only with more than two plans; it opens the phone's own list. Never orange: nothing is hidden. A tap changes nothing in its look. The filter of the exercises only changes its colour, to orange, while a type is chosen; neither has a ring. The choice is remembered | agreed |
| Sorted by time | The rows show the time in place of the days; a plan without a finished workout has "BRAK CZASU" and is last | agreed |

## "Dziś"

Mockup: the private canvas, page "Dziś", accepted on 2026-12-31. "Zacznij" stays the one strong point of the screen; the rest is information.

| What | Rule | Status |
| --- | --- | --- |
| Order | The reminders (when due), the week, the workout card, the line about the backup (when due), the activities, the goal. 24 px between them, 12 px over the backup line; 16 px on low phones (up to 700 px) | agreed |
| Reminders | "Pora na pomiary" and "Pora na zdjęcia", over the week, measurements first. 60 px, two at once 52 px each, 8 px apart. An icon in a dark circle, the name, the days at the right edge on the line of the name ("DZIŚ", "OD 3 DNI"), a plus. Mockup: the private canvas, page "Dziś: przypomnienia", accepted on 2027-01-01. In the code: `Reminders` | agreed |
| — the colour | From sand towards burgundy, a step a day, until the next term; then the colour and the days start again. Stretched over the chosen period (1, 2 or 4 weeks). In the second half the text is light; the middle, where no text would reach 4.5:1, is jumped over. Tokens `--due-*`, `--overdue-*` | agreed |
| — a tap | Opens adding right there, without going to "Postępy" | agreed |
| — when it goes away | After adding, or when turned off in "Ustawienia". No cross. It stays on the last day of the goal too: the goal card may be under the bar | agreed |
| — the mark at "Postępy" | The orange exclamation mark, as at "Ustawienia", on every tab as long as anything is due | agreed |
| — dropped | A neutral card under the activities (easy to miss, looked like one more activity), a window at the first opening of the app | agreed |
| A tap on a day of the week strip | Opens a window in the middle, also for today and the days ahead. The strip has no new marks for it: a day only shrinks when pressed. Mockup: the private canvas, page "Dziś: dzień w pasku", accepted on 2027-01-01. In the code: `DayWindow`, `DayAhead` | agreed |
| — its top | In the line of the cross, where "Postępy" has "‹ Grudzień": "Wczoraj", "2 dni temu", "Dziś", "Jutro", "Za 2 dni". Under it the date | agreed |
| — a past day and today | The same view as in "Postępy", with the pencil; today also before anything is done | agreed |
| — a day ahead | Plans and activities only to look at: no arrow, circle or pencil. No year in the date. With nothing planned one sentence, "Nic w planie." | agreed |
| — its plan | The one whose turn comes that day in the queue, as in "Następny: …" on the card, not the one from "Plany". If it is not on its own day, "PRZESUNIĘTY ZE ŚRODY" right after the name, in small muted capitals, never broken into two lines. Under the name of the plan, as one more line, was dropped | agreed |
| — its place | In the middle when it opens; then the top edge stays, so that nothing moves under the finger while the day is edited | proposed |
| The workout card | Its time ("ok. 45 min") only after the first finished workout of the plan, as in the window for starting one; before it only the number of exercises | agreed |
| Activities | No visible heading and no round plus; the name "Dzisiejsze aktywności" stays for screen readers | agreed |
| — a row | 56 px: the name at the left edge, 10 px, its time in small muted capitals, the circle at the right edge. Without a time just the name, without a gap or an indent. A long name takes two lines, the time and the circle keep their places. The same in the window "Dodaj kolejną aktywność" (`.activity-list`). The time before the name was dropped | agreed |
| — between rows | A line of 1.5 px (`--surface-line`), 16 px from both edges of the card | agreed |
| — the last row | "+ Dodaj aktywność" in the middle, muted, normal weight. Without activities the card has only this row, no "Brak aktywności" | agreed |
| — the last row of the window | "+ Nowa aktywność" in the same look | proposed |
| — a swiped row | The name and the time stay in their place, the time fades; the circle gives way to "Usuń" | agreed |
| The goal | The last card, neutral, 84 px high (72 px on low phones), with an arrow; only the target (56 px, 48 px) has the colour of the goal. A tap opens "Postępy" › "Cel". With many activities it goes partly under the bar | agreed |
| — on the last day | "Dziś termin celu", "Udo: brakuje 8 cm", and in the text colour "Dodaj dziś pomiar" | agreed |
| — after the date | "Termin celu minął", "Udo: zabrakło 8 cm", for 3 days, or until the goal is ended or extended. | agreed |
| — reached | "Cel zrealizowany", "Udo: 85,5 cm", an arrow in the target. For 3 days from the day of the measurement that reached it, also when the goal is ended. More than the target counts too | agreed |
| — dropped | Windows about the goal over a darkened page, a small row over the activities, a coloured tile at the top | agreed |

## "Postępy": tab "Trening"

The whole tab was accepted on mockups on 2026-12-28. Built; the old overview and the list "Ćwiczenia" are gone. Mockups: the private canvas "Postępy: układ A i C", page "Postępy: Trening, finalne".

| What | Rule | Status |
| --- | --- | --- |
| Tabs | "Trening", "Cel", "Pomiary" and "Zdjęcia" (the look of `.kinds`) | agreed |
| Calendar, at first glance | A card "Treningi" with small squares only: one column per week, one row per day of the week, 3 months (14 weeks) at first; the period is chosen in "Ustawienia". No numbers, no frames, no count of workouts per week. The whole card opens the month | agreed |
| — colours | Three shades of green, for an activity, a workout and both. Light: `#6d9f4b`, `#307209`, `#163f03`, darker with more done. Dark: `#5c8829`, `#7ebd30`, `#b4ff61`: one hue (OKLCH 131°), brighter with more done, with even steps (contrast 1.84 and 1.89 between neighbours). Dropped: `#608748`, `#76c246`, `#9bf961` (minty, a workout hard to tell from "both"), and olive, green and lime (easy to tell apart, but not one colour). In the month all numbers on filled days have one colour: white in the light theme, `#0a1004` in the dark one. No colours from outside the palette (violet and brown were dropped) | agreed |
| — under the squares | Only the legend of the colours, in small muted capitals like "SERIA" in a workout: "AKTYWNOŚĆ", "TRENING", "OBA" | agreed |
| — periods | A month, 3 or 6 months (a year does not fit: squares of 5 px). Tried and dropped for the month: small squares on the left with the legend next to them (looked small and not aligned), the last five weeks counted back from today (not the shape of a month) | agreed |
| — a month, its shape | The present month from the calendar, a week under a week over the whole width, with its name in muted text left of the arrow. The days to come are there from the first day, paler than the past ones without anything (`--cal-ahead`), so a month just begun has its shape and is not an empty card. Nothing in the place of the days of other months. No numbers, no frames: outlines around the days to come looked like a net | agreed 2027-01-01 |
| — a month, its height | All days together are equally high with 4, 5 or 6 weeks, so the tiles and the chart under them never move from month to month | agreed 2027-01-01 |
| — a month, dropped | The pale last days of the month before: the shape was less clear, and no help when a month begins on a Monday | agreed 2027-01-01 |
| — the month | A window with the days laid out by weekday. Only days with something are filled, the rest are plain numbers; a ring on today. Under it only the counts, in the same small capitals: "13 TRENINGÓW", "4 AKTYWNOŚCI". They start exactly at the left edge of the card with the days. A day with both counts in both | agreed |
| — its place | The top edge stays where it is for every month: with a window centred each time, the arrows would move under the finger whenever a month has one week more | agreed |
| — what is counted | Every activity on its own: a day with two counts as 2 | agreed |
| — a tap on a day in the month | Opens the history of that day: its workouts and activities. The same view as after a tap on a past day in the week strip on "Dziś" | agreed |
| — days ahead | Cannot be tapped here (in the week strip on "Dziś" they can): dimmed, and not buttons at all, also for a screen reader; no arrow to a later month than the present one | agreed |
| — changing a past day | A pencil on the right of the date turns on editing: a plus at "Trening" and "Aktywności", a bin at each row, "Gotowe" in the place of the pencil. Deleting a workout asks first (its sets are lost); an activity goes at once, only from that day. Any past day, without a limit. An empty day has no pencil: it shows the flat rows "Dodaj trening" and "Dodaj aktywność" at once | agreed |
| — adding a past workout | Choose a plan, then a page with its length and a list of its exercises, each row with its results in short ("9, 9, 8 × 55 kg"), filled in from the time before that day. A tap on an exercise opens a window with its sets (result and load of each, a cross that removes a set, "+ Seria", "Pomiń »" in the corner, "Anuluj" and "Zapisz"; the same form as in "Historia treningu"). All sets on one page were dropped: too long and hard to read. "Czas trwania" is optional (an empty field says "brak"); no times of sets or rests. It counts for the calendar, the goal, the streak, the chart and the records, and moves the queue only if it was that plan's turn | agreed |
| — its details | An exercise never done before says "brak wyników" and is saved as skipped if left so; its window starts with as many empty sets as the plan has. "+ Seria" copies the last one. Going back after a change asks "Wyjść bez zapisywania?". "Historia treningu" says "CZAS nieznany" and shows no durations; without the hour the day shows only the number of sets | agreed |
| — adding a past activity | "Dodaj aktywność" lists those in use and not yet done that day, and "Nowa aktywność", which is then only for that day | agreed |
| — how it opens | In the same window, in the place of the month: "‹ Grudzień" goes back to it, the cross closes the window. The date as the title, then "TRENING" (plan, time, number of sets; the hour of a workout is shown nowhere; a tap opens the summary) and "AKTYWNOŚCI" (name and minutes, only to look at). A part with nothing is left out. Past days and today can be tapped, also empty ones (something can be added there) | agreed |
| — nothing yet | Empty squares, the legend and "Tu zobaczysz dni z treningiem." | agreed |
| One screen | The whole tab is seen without scrolling. The days of the calendar and the chart share the height that is left (`--day-h`, `--chart-h`): the days up to squares, the chart from 56 to 122 px. On low phones (667 px) the days are flatter and the chart is only a line; only the smallest ones (568 px) scroll | agreed |
| Weekly goal and streak | Two tiles under the calendar (114 px high, 100 px on low phones), 2:1 wide, together as wide as the calendar. The numbers in both have the same size (26 px), and the number with its bar is centred on the height of the ring | agreed |
| — "Cel tygodniowy" | "1 z 3" and a bar cut into one piece per planned workout: a smooth bar would pretend to be more exact than it is | agreed |
| — "Streak" | The number of weeks in a row with the goal met, "TYG." under it, inside a ring with one mark for each week of the year. A mark is orange when that week's goal was met. The streak goes on over New Year, the marks start again. The number is in the text colour. Tried and dropped: a thick ring, a plain thin one, a filled circle, arcs only for the weeks of the streak, burgundy and green | agreed |
| — no planned days | Both tiles are hidden | agreed |
| — which weeks count | The goal of a week is saved with it, so a change of plans does not change the past; weeks from before that have the first saved goal. A week without planned days neither adds to the streak nor breaks it | agreed |
| Chart of one exercise | One card of full width under the tiles, the last thing on the tab, with no heading above it: the name, the load of the last workout and a line. No estimated max, no change in kg, no dots except the last one, a pale fill under the line. A tap on the head of the card (name, load, change, arrow) opens the exercise, a tap on the chart shows a workout in a bubble (see "Results of an exercise"). Dropped: goals of exercises, "Co poszło w górę", two charts | agreed |
| — growth | In percent, from the first workout in the chosen period to the last one, under the name: "+15% od października" in green, "bez zmian od października" in the neutral colour, "−9% od października" in the colour of deleting (`--danger`) | agreed |
| — less help is better | With assistance the sign follows the number and the colour what it means: "wsp. 22,5 kg", "−25%" in green | agreed |
| — little or no data | With one workout, "Wykres pojawi się po dwóch treningach." in place of the chart. Where the exercise was not done for more than 3 weeks, the line is densely dashed (3 px on, 2.5 px off), with no fill under it | agreed |
| — too few in the period | "Za mało treningów z ostatnich 3 miesięcy, żeby pokazać wykres."; the period is counted back from today. With nothing done and nothing chosen there is no card | agreed |
| — what the line shows | The load of most sets of each workout, the smaller one when two occur equally often (before: the heaviest). The most repetitions or seconds for the other types of exercises | agreed |
| — no list "Ćwiczenia" | The list of all exercises is gone from this tab | agreed |
| — history of the other exercises | From "Ustawienia" › "Ćwiczenia" › the exercise, its tab "Wyniki" (see "The page of an exercise"). A row "Historia i rekordy" was dropped | agreed |
| — every chart, also a small one | Has a scale of values on the right with thin lines, a tick and a name at the start of a month under it, and the line starts at the edge of the texts. The scale fits the results and does not start at zero | agreed |
| — which exercise and period | Both chosen in "Ustawienia", not on the tab | agreed |
| — the setting | "Ustawienia" › "Trening" › "Wykresy": two raised cards on one screen. "Kalendarz treningów": its period. "Wykres ćwiczenia": a row "ĆWICZENIE Lat pulldown ›" and the period (a month, 3 months, 6 months, a year). The name with its arrow (not the whole row) is the button, and only it moves when pressed; it opens the window "Wybierz ćwiczenie": search, five exercises on a swiped card, done most often first with the number of workouts, those without any dimmed at the end. A tap chooses and closes. The list on the page itself, with a filter of types, was dropped: it took half of the page and hid what was chosen. Until something is chosen: 3 months and the exercise done most often | agreed |

### Results of an exercise

One part (`ExerciseResults`) in two places, always with the same look: the page "Historia ćwiczenia" behind the chart in "Postępy", and the tab "Wyniki" of an exercise in "Ustawienia".

| What | Rule | Status |
| --- | --- | --- |
| Title | "Historia ćwiczenia", with the name of the exercise in the card. In "Ustawienia" the name is the title, so it is not in the card | agreed |
| Head of the card | On the left the last load and under it the change, "+25% od października"; on the right the period, "3 miesiące ⌄", quiet, opening the phone's own list (a month, 3, 6 months, a year). No word "Okres", no title of the chart, no "ostatnio" | agreed |
| Period | Opens with the one from "Ustawienia"; a change here is only for this visit. A month has the dates of Mondays under the chart | agreed |
| Chart | A small dot for every workout, none in a year or when they would touch. A break of more than 3 weeks: a dashed line without the fill. The scale is tight around the results | agreed |
| — a touch | A bubble with the day and under it every set in its own line, "10 × 50 kg", without "seria 1"; without a load "16 powt.", on time "45 s". Both sides of a one-sided exercise are one line, "L 11, P 10 × 20 kg". More than 8 lines go to the next column. The same on the small chart in "Trening" | agreed 2027-01-01 |
| — its place | Always over the line, never on it, over the head of the card (on the small chart also over the tiles), with a thin line down to the workout; at the edges it stays inside the card. In the code: `overLine` | agreed 2027-01-01 |
| — the head meanwhile | Stays as it is, with the last load and the change, only pale (30%), so that the texts do not mix. The date and the sets are not written there any more | agreed 2027-01-01 |
| — closing | As in "Cel": the same workout again, a tap elsewhere, Escape; a finger moved sideways goes through the workouts | agreed 2027-01-01 |
| — the record in it | The same diamond after its set, only on the large chart: the small one has no row "Rekord" to explain it | agreed 2027-01-01 |
| Record | A diamond on the chart, burgundy in the light theme and pink in the dark one (`--danger`), and the same one at the row under it: "Rekord 11 × 50 kg", no date. It always lies on the line, also when the record set had another load than most sets. A record from before the period has no diamond. A repeated record is marked where it was first set | agreed; the last is proposed |
| "Treningi" | A small table: "Data", "Serie", "Powt." (or "Czas"), "Ciężar" (or "Wspomaganie"), ranges like "8–10" and "45–50 kg", every column in the middle under its heading, "kg" in every row, one text colour. No load column when nothing was ever added. All workouts, on swiped cards. Rows with all the results written out were dropped: unreadable with many sets | agreed |
| Without workouts | A card "Jeszcze bez wyników" | agreed |

### The page of an exercise

| What | Rule | Status |
| --- | --- | --- |
| Two tabs | "Szczegóły" (opens on it) and "Wyniki"; the name is the title, with a pencil. The same page from "Ustawienia" and from a plan | agreed |
| "Szczegóły" | One card of rows with values in normal text, not capitals; each opens a window with "Anuluj" and "Zapisz" that saves by itself. "W planach" only says which plans. At the bottom "Usuń ćwiczenie" and "Archiwizuj", flat, side by side, as at a plan | agreed |
| A new exercise | Still one form, without tabs | agreed |

### "Historia treningu"

One finished workout, opened from the calendar or from the history of an exercise. There is no history of a whole plan.

| What | Rule | Status |
| --- | --- | --- |
| Top card | Only three rows: "DATA 28.12.2026", "PLAN Góra", "CZAS 47 min" ("nieznany" for a workout added later). The hour, the number of sets, warm-up, pauses and records were dropped: too much at once | agreed |
| "Ćwiczenia" | A row for each: its name, a mark of a record, the results. No times in the list. A left out one is dimmed | agreed |
| A tap on an exercise | A window with its sets, the times of sets and rests, and under them a raised button "Edytuj". A round "?" next to the cross opens exactly the page of the exercise from "Ustawienia". "Edytuj" turns the sets into fields, all at once, as when a past workout is added; "+ Seria" adds one like the last, without times. A left out exercise has a muted plus in the place of the arrow and opens at adding, with as many rows as planned. While editing each set has a cross at the end of its row; for a saved one it asks first, for one not saved yet it does not | agreed |
| — saving | Nothing changes before "Zapisz", also a set taken off. "Anuluj" goes back to "Historia treningu", with no window left; with something changed it asks "Wyjść bez zapisywania?" first. A wrong field has a red edge and the cursor. "Anuluj" and "Zapisz" stay in view, only the sets scroll | agreed |
| — "Pomiń »" | In the top right corner of the window, away from "+ Seria"; asks, then takes off all sets at once. At an exercise from outside the plan it is "Usuń" | agreed |
| A round plus at "Ćwiczenia" | Like the pencil above it: adds an exercise from outside the plan, chosen from a list with search | agreed |
| The pencil over the top card | A window "Data i czas" with two small fields next to their names: "Data" and "Czas trwania" in minutes. At every workout, also one added later without a time. "Anuluj" with something changed asks, as at the sets | agreed |
| "Usuń trening" | Flat and neutral, always in view under the cards; asks first | agreed |
| Going back | Always to the page it was opened from, as it was: the same card, period and window | agreed |

## "Postępy": tab "Cel"

The way to the one goal of the body, set in "Ustawienia". Mockup: the private canvas, page "Postępy: Cel", boards 1–16 and 5b.

| What | Rule | Status |
| --- | --- | --- |
| The goal card | Neutral like the other cards; colour only in the percent, the line with its fill, and the target. The name in muted capitals, always whole, under it the percent (56 px). No present value, no table of start and goal, no plus, no arrow | agreed |
| — colour by what is done | `--goal-1` brick under 25%, `--goal-2` ochre from 25%, `--goal-3` olive from 50%, `--goal-4` green from 75% | agreed |
| — the chart | From the line of the texts to the target: a line of 5 px with a fill under it, down to the bottom of the chart, a full dot at the latest measurement, then only dots. The target (rings) stands at its value and date, its value over it. Round values on the right, months under it, the year where it changes. At 100% an arrow in the target | agreed |
| — losing and gaining | A goal to lose goes down: from the start at the top left to the target at the bottom right, with its value UNDER the target. A goal to gain goes up. The fill is under the line both ways; one hanging from the start line was dropped, the chart looked upside down | agreed |
| — nothing on top of each other | When the line goes on past the target, across the place of its value, the value moves to the other side or beside the target. The bubble and its vertical line keep off the target and its value; on low phones, where there is no other place, the bubble covers them and the value hides | proposed |
| — on opening | The line draws itself, then the fill, the dot, the dots and the target. With reduced motion nothing in the chart moves (one rule with `!important`, stronger than every single part) | agreed |
| — a touch | A bubble with the value and the date of the nearest measurement, a vertical line and a ringed dot; a finger moved sideways goes through them; the same point again, or a tap elsewhere, hides it. On the target: its value and date, in place of the label. Never on the line, nothing by itself on opening | agreed |
| — without an end date | The measured part takes two thirds, the target stands at the right; its bubble says "bez daty" | agreed |
| Small texts | Like the name, only smaller: capitals, bold, `--muted`, letter-spacing 0.05em. 18 px: the line under the title of a large card. 15 px: "ZREALIZOWANY" / "ZAKOŃCZONY" in the corner, the unit at the value of the goal and in the bubble. 12.5 px: units in the tiles and "BRAKUJE". On phones under 375 px the ones in the corner and in the tiles are smaller. Only in "Cel": "Dziś" and "Pomiary" keep "cm" | agreed |
| "Dodaj pomiary" in one place | In every state, on every phone. So a card without tiles is as high as the chart with them (`--goal-whole`, counted from the same variables, never a number), and its buttons are inside: 56 px high, 16 px from the sides and the bottom, two of them equal, 12 px apart | agreed |
| "Zostało" | Days on the left, cm or kg on the right, under them always 25 bars, one for every 4% of the way, in the colour of the goal. Without a date only the cm or kg | agreed |
| "Tempo na miesiąc" | The change in a month, from the last 3 months, and a dial whose right end is the pace that is needed; that figure is not shown. Brick under 50% of it, ochre from 50%, olive from 80%, green from 95%. Towards the goal without a sign, away from it with a minus, brick and the needle at the left end | agreed |
| — no pace yet | Words in place of the number and the dial, when the values are less than 14 days apart: "pokaże się po pomiarze od 12 sty"; "po nowym pomiarze" when any new one is enough; "po dwóch pomiarach" with none. The user's idea; "–" with an empty dial was dropped | agreed |
| — when it cannot be judged | Without a date "bez daty celu" in place of the dial; on the last day the dial is empty, without the arc and the needle | agreed |
| The last day | The usual chart. "Zostało" becomes "Ostatni dzień", under it "BRAKUJE" and "8 CM". "Dodaj pomiary" is orange, on this day only. Dropped: "Zostało: dziś", "0 dni" | agreed |
| "Dodaj pomiary" | Over the whole width; opens the window right here, so the goal is up to date after saving | agreed |
| Large cards | In place of the chart and the tiles: a target of 192 px, a title of 28 px, one line, the buttons. Only the target gives way on low phones. The state of the goal alone decides which one shows, not what was tapped before | agreed |
| — reached | An arrow in the target, "Cel zrealizowany", "60 → 85,5 CM" (start and now), one orange "Zakończ cel", which ends at once. It stays until the goal is ended, and goes away by itself when the measurement is corrected | agreed |
| — the date has passed | The target in the colour of the goal, "Termin celu minął", "ZABRAKŁO 8 Z 25 CM", "Zakończ" (neutral, left) and "Przedłuż" (orange, right; the window "Data celu") | agreed |
| — its line in rare cases | Never measured: "BEZ POMIARÓW". Further from the target than at the start: "ZABRAKŁO 27 CM", without the whole way | proposed |
| — before ending | "Zakończ" after the date asks in the same card: "Zakończyć cel?", "Potem nie można go już przedłużyć.", "Anuluj" on the left, where "Zakończ" was, so a double tap never ends the goal, and "Zakończ" orange on the right | agreed |
| — not saved | "Nie udało się zapisać. Spróbuj jeszcze raz." between the line and the buttons | agreed |
| — the focus | When the tapped button goes away with its card, the new card takes the focus, so a screen reader says it | agreed |
| No goal | A large card with a hollow target: "Nie masz teraz celu", "Ustaw cel" (orange), which opens the page in "Ustawienia". Only the measurement chosen: "Cel nie jest gotowy", "Dokończ ustawianie". No start and nothing measured: "Dodaj pierwszy pomiar", without a button of its own | agreed |
| An ended goal | The chart, the percent in `--muted`, the note in the corner, "Ustaw nowy cel" (orange) in the card. Paler than a goal that goes on, but readable: the fill at half, the scale and the months in full `--muted`, the line, the dots and the target at `--goal-pale` of their colour (at least 3:1 on the card) | agreed |
| — ended without reaching it | No arrow; dots of 4 px go from the last point right up to the target, so that the target holds on to the line. Dropped: a line across the chart at the value of the goal, no target at all, a hollow dot | agreed |
| No windows | Nothing about the goal opens over a darkened page. Dropped: the windows "Cel osiągnięty" and "Termin celu minął", "Jeszcze nie", a cross that puts the decision off | agreed |
| One screen | Only the chart gives way (406 px, down to 250); on low phones the tiles are 92 px. Only the smallest phones (568 px) scroll | agreed |

## "Postępy": tab "Pomiary"

Mockup: the private canvas, page "Postępy: Pomiary". Five measurements, no own ones.

| What | Rule | Status |
| --- | --- | --- |
| Adding | The most important thing here: a card on top with the next day and the large orange "Dodaj pomiary". Overdue: "Pora na pomiary", "od 3 dni". Without the reminder only the button | agreed |
| Text | Two sizes under the title, 20 px (the day, the results, the main button) and 16 px, and two colours. 13 px only in the chart. No pills around the changes | agreed |
| One day | The last one with measurements; its date with a pencil, the calendar on the right. A day without any says "Brak pomiarów" and leads to the nearest one | agreed |
| The list | A quiet hollow of rows without lines: name, result, change, arrow. Only the open one is a raised card with its chart; one at a time, at first none, a tap opens and closes it. "Nie zmierzone: …" at the end | agreed |
| — the change | From the first point of the chart, never from another day: "Zmiana od 6 lipca" under the list, "Zmiana od początku wykresu" when they begin on different days. The first value ever: "pierwszy" | agreed |
| — the chart | Neutral, in the colour of text: green means workouts, the colours of the goal belong to "Cel". It ends on the day that is shown; its period is "Wyświetlanie pomiarów" or the start of the goal. A touch as in "Cel"; the bubble never on the line, it may cover the names of the months. One value: "Wykres pojawi się po dwóch pomiarach." | agreed |
| The calendar | All days with measurements look the same, a ring only on today; both are named under it. A tap goes to that day | agreed |
| "Dodaj pomiary" | The last results in empty fields, muted. A day that has some already is filled in, so nothing is lost | agreed |
| "Popraw pomiary" | The date is fixed. A cross beside each field, not in it, clears it; then it says "brak". "Usuń pomiary z tego dnia" at the bottom asks first | agreed |
| — leaving | "Anuluj" after a change asks "Wyjść bez zapisywania?", in both windows; without a change it just closes | agreed |

## "Postępy": tab "Zdjęcia"

Mockup: the private canvas, page "Postępy: Zdjęcia".

| What | Rule | Status |
| --- | --- | --- |
| Two photos | Next to each other, as large as the screen allows, 1:2, corners 20 px, 12 px apart. The earlier one is always on the left; chosen the other way round, they swap. At first the latest one and the one nearest to 3 months before | agreed |
| The pose | "Przód", "Bok", "Tył" in line with "Porównanie". No hollow behind them, so that they are quieter than the tabs above | agreed |
| The day | Under each photo, bold text with nothing behind it (a white background was distracting), between two arrows that go to the earlier and the later photo. An arrow that leads nowhere is pale | agreed |
| — the calendar | A tap on the day. The one of "Pomiary", with the days that have a photo of this pose; only they can be chosen | agreed |
| Adding | A card under the photos: "Następne zdjęcia" with the day, and the large orange "Dodaj zdjęcia". Overdue: "Pora na zdjęcia", "od 3 dni". Without the reminder only the button | agreed |
| "Dodaj zdjęcia" | One day, three fields; empty ones are not saved. A chosen picture is cropped at once, a tap on a filled field crops it again, a cross takes it out | agreed |
| "Kadruj zdjęcie" | The frame has the shape of the photos in the tab, the rest is dimmed. One finger moves, two enlarge. The earlier photo of the pose lies pale over it, to line the body up. The whole picture is kept, so the crop can always be changed | agreed |
| One photo | A tap opens the whole picture in a window, with "Kadruj", "Popraw" and "Usuń" | agreed |
| "Popraw zdjęcie" | The day, the picture and the pose, saved together. A new picture is cropped anew | agreed |
| — leaving | As in "Pomiary": "Wyjść bez zapisywania?" only after a change | agreed |
| Nothing to show | One photo: on the right a hollow, "Tu pojawi się następne zdjęcie". A pose without photos: "Brak zdjęć z tyłu". A tap on either hollow opens "Dodaj zdjęcia"; the camera in it says so. None at all: a card that says they stay on this phone | agreed |

## "Ustawienia" › "Progres": "Cel" and "Przypomnienia"

A group of the list in "Ustawienia", between "Trening" and "Aplikacja", with two rows; each opens its own page. Mockups: the private canvas, page "Postępy: Ciało", boards 4–37.

| What | Rule | Status |
| --- | --- | --- |
| Two pages | "Cel" and "Przypomnienia", each a row of "Progres". One page "Cel i przypomnienia" with two tabs, a row of "Trening", was dropped | agreed |
| One goal at a time | A card of rows, in this order: "POMIAR", "START", "CEL", "DATA STARTU", "DATA CELU". The value with its arrow is the button, as in "Wykresy". What is not set is muted ("bez daty", "pierwszy pomiar") | agreed |
| — step by step | Without a goal only "POMIAR" can be tapped, the others show "–", over them "Zacznij od wybrania pomiaru."; then "Teraz wpisz cel." | agreed |
| — another measurement | Deletes the goal, so it asks first ("Zmienić pomiar?") and says how to keep the chart. Without a target and dates there is nothing to lose and it does not ask | agreed |
| — its windows | One field each. "Bez daty" is a small raised button next to the name of the field; it only empties the field, "Zapisz" saves it | agreed |
| — a start date from the past | After it is saved the window "Start" opens with the measurement from that day, if it differs from the start | agreed |
| — an end date that has passed | "minęła 5 lip 2027" in its row | agreed |
| "Wyświetlanie pomiarów" | The period of the charts of the body: a month, 3 months, 6 months, a year. Also without a goal; hidden with a start date, as everything counts from it. A card; where it does not fit, one more row, which opens the phone's own list | agreed |
| "Usuń cel" and "Zakończ cel" | Side by side at the bottom: deleting flat, ending raised. Both ask. Ending takes nothing away, so "Zakończ" is orange there. No "Zakończ cel" before there is a target | agreed |
| One screen | The rows are 56 px high and get lower, down to 44 px, before the page scrolls. Only the smallest phones (568 px) scroll | agreed |
| "Archiwum celów" | The last row of "Progres". Every goal that has ended, reached or not, the latest first; no search and no sorting. Many of them on swiped cards (`SwipeCards`), so a row is not swiped to delete it. Nothing can be brought back. Empty: "Archiwum jest puste", "Tu trafiają zakończone cele." Dropped: a history icon in "Cel", a fourth tab in "Archiwum" | agreed 2027-01-01 |
| — a row | A small target (24 px) in the colour of the goal, with an arrow when it was reached; the measurement, under it "60 → 85,5 cm, 12 gru 2026" | agreed 2027-01-01 |
| — the page of a goal | As in "Archiwum": the title is the measurement; the chart of an ended goal, with its bubbles, how it ended in the place of the name; "Start", "Cel", "Koniec" with value and date; at the bottom only "Usuń", which asks. The chart gives way (down to 250 px), so that it fits on one screen | agreed 2027-01-01 |
| — and "Cel" | The chart of the last goal stays there until the next one is set; it is in the archive from the moment it ends, and deleted there it is gone from "Cel" too | agreed 2027-01-01 |
| Reminders | Two cards, "Następny pomiar" and "Następne zdjęcia": the day in large text, "za 6 dni" on the right, and how often (every week, 2 weeks, 4 weeks, never). Overdue: "teraz", "8 dni po terminie"; at the next term again "dziś", as on "Dziś" and in "Pomiary" and "Zdjęcia". Before the first entry: "jeszcze bez pomiarów", "jeszcze bez zdjęć" | agreed |
| — on the day, and turned off | "dziś"; "bez przypomnień" | proposed |

### Lists that fit on the screen

| What | Rule | Status |
| --- | --- | --- |
| Swiped cards (`SwipeCards`) | As many rows as end above the bottom bar, the others on the next cards, swiped sideways. Used for the exercises of a workout, the workouts of an exercise, all plans in "Plany" and, five on a card, the exercises to choose from in "Wykresy" and the measurements of a goal, and, three on a card, the plans in the window for starting a workout | agreed |
| — the look | Every card as wide as the others on the page; the next one does not show at the edge, or the first would have to be narrower. Under them a dot for each card; with more than 6 cards "3 z 17" | agreed |
| — small phones | At least 2 rows on a card (3 exercises of a workout), then the page scrolls | agreed |
| — sorting and search | Start again from the first card | agreed |

## "Ustawienia" › "Trening": "Wyzeruj kolejkę"

Mockup: a private canvas of its own, boards 1–7, accepted on 2027-01-01. In the code: `ResetQueue`, class `queue-turns`; the rules are in `core/domain/queue.ts` (`queueReset`).

| What | Rule | Status |
| --- | --- | --- |
| What it does | The plan of the nearest training day is next, so the queue agrees with the calendar again; today counts until there is a workout. Not the first plan of the week. Plans and history do not change | agreed |
| The row | The last one of "Trening", always there. Under it what is next now: "następny: Plan A", on one line, cut with "…"; without training days "żaden plan nie ma dnia" | agreed |
| The question | "Wyzerować kolejkę?", a card with two parts: "TERAZ NASTĘPNY" with the plan and its day ("Z WTORKU") in muted text, "PO WYZEROWANIU" with the plan in bold and when it is ("DZIŚ", "JUTRO", "CZWARTEK"). The day is in the line of the small capitals: next to a long name it squeezed it. A name takes at most two lines | agreed |
| — its buttons | "Wyzeruj" is orange although it cannot be undone: nothing is deleted. No way to undo it | agreed |
| — afterwards | The note "Kolejka wyzerowana", and the new plan under the row | agreed |
| Nothing to reset | Only information, closed with the cross: "Kolejka zgadza się z kalendarzem" with the green tick and what is next; "Nie ma jeszcze kolejki"; "Najpierw zakończ trening" | agreed |

## Buttons

| What | Rule | Status |
| --- | --- | --- |
| Pressing | Shrinks to 95% (small ones 92%, wide rows 97%) and springs back; no motion with reduced motion | agreed |
| Deleting: two ways | Everywhere a row can be swiped to the left to delete it, there is also a visible button that does the same, on the page or in the window of that thing: a gesture alone cannot be found, or used with a screen reader | agreed for the whole app, except activities on "Dziś": there only the swipe, the button is in "Ustawienia" (2027-01-01) |
| Swiping a row to the left | The row stays open with raised buttons under it (80 px wide, icon over the word): "Usuń" (neutral), then "Archiwizuj" at the edge, in the colour of deleting; the user swapped both the order and the colours. Only "Usuń" on "Dziś" and on the page of a day, neutral there too. Nothing happens until one is tapped, and then a window asks first. At most one row is open; a tap anywhere else, a swipe back or "Anuluj" closes it. The name stays in view, cut off softly; the arrow and the minutes give way | agreed |
| Archiving | Can be undone, so its question has the orange main action, not the colour of deleting, and says that the thing comes back from "Archiwum". The same at a plan, an exercise and an activity: "Archiwizuj" is orange, "Anuluj" neutral | agreed 2027-01-01 |
| Deleting an exercise | Always possible, also with history: the question then says that all its data goes too (sets, history, records) and that it cannot be undone. Past workouts stay and still count, without this exercise. Not during a workout with it | agreed; the last two are proposed |
| What cannot be undone | The question ends with "Tej operacji nie da się cofnąć!", bold, in a line of its own; the same words everywhere, also when a workout is discarded, before a backup replaces the data and as the heading of "Wyzeruj dane". Not where it can be undone: archiving, taking off one of several days | agreed |
| Deleting from one day | The button and the question name the day ("Usuń z czwartku"), and the question says that it goes only from that day, and what stays | agreed |
| Orange | Only the main action, the chosen item, an active filter. One exception: the marks of the ring "Streak" | agreed |
| What deletes, before the question | Text and buttons in the normal text colour ("Usuń ćwiczenie", "Usuń na zawsze", "Odrzuć trening"), not burgundy | agreed |
| Deleting, when the app asks first | In the whole app, also in a workout ("Odrzuć trening"), "Postępy" and before a backup replaces the data: "Anuluj" ("Wróć") comes first and stands out, as the orange main action; "Usuń" next to it is neutral, raised like the cards (class `neutral`). Burgundy was dropped here | agreed; the orange is proposed |
| "Wyzeruj dane" in "Ustawienia" | The last row of "Aplikacja", like "Kopia zapasowa" and "Aktualizacje", in neutral colours: a button of its own, also only outlined, drew too much attention. It opens a page like the other rows, not a window: a card with the title "TEGO NIE DA SIĘ COFNĄĆ" in capitals, on a pale tint of the colour of deleting (`--danger-surface`, title `--on-danger-surface`; the full colour was dropped: it drew too much attention, and the green one was lost on it), what will be deleted, the phrase to type, and a raised neutral button. All text there is in the normal text colour, not muted; the card says when the last backup was made; a phrase of full length with a mistake gets "Tekst się nie zgadza." in a place always kept for it; with the keyboard open the button stands on it; afterwards "Dziś" opens with a window "Dane zostały usunięte pomyślnie". Until the phrase is typed the button is pale and flat, without a shadow, so that it looks neither ready nor like the field. Only the exact phrase counts. A raised green button in the card (`update-btn`, 52 px) leads to "Kopia zapasowa": a flat row did not look like a button | agreed |
| Updating the app ("Zaktualizuj") | Green (`--done`, class `update-btn`) instead of orange, in the window about a new version and in "Aktualizacje" | agreed |

## Names

| What | Rule | Status |
| --- | --- | --- |
| One word, one meaning | The same word is not used for a tab, a section and a link back on one screen | agreed |
| Page of a day ("Plany") | Title: the day. Back: "‹ Tydzień". Sections: "Trening" ("Treningi" with two or more plans) and "Aktywności" | agreed |
| Page of a plan | Title: the plan's name, not "Plany", with a pencil next to it that opens a window to change the name; no field with the name on the page. Back: the page it was opened from, e.g. "‹ Poniedziałek" | agreed |
| — days | The first row, "Dni treningowe" (days on the right in small capitals), opens a window with that title. There is no "Usuń z poniedziałku": unticking the day does it | agreed |
| — time of a workout | The second row of the same card, "Czas treningu" with "ok. 45 min" on the right and, under the name, where it comes from ("z 5 ostatnich treningów", "z ostatniego treningu"). No arrow: it cannot be tapped. Before the first workout done to the end: "po pierwszym treningu". Never a made-up time: elsewhere such a plan has only the number of exercises | agreed |
| — saving | Nothing changes before the orange "Zapisz zmiany" (60 px), which saves the name, days, exercises, sets and order at once. It takes the place of "Usuń plan" and "Archiwizuj" after the first change; they come back after saving, or when everything is put back as it was. The windows opened from the page end with "OK", not "Zapisz". Every way out (back, a tab, the round button) asks "Wyjść bez zapisywania?" | agreed |
| — exercises | Rows of 64 px: number, name, "3 × 8–12 · przerwa 2:00", an arrow. A tap opens a window with sets, rest and a row "Limity" that leads to the exercise (what was set stays on the page of the plan, not saved yet); under "Anuluj" and "OK" a flat "Usuń z planu" | agreed |
| — taking an exercise off | The one place where a swiped row, or "Usuń z planu", does not ask: nothing is gone before "Zapisz zmiany" | agreed |
| — their order | An icon left of the plus, its own one, not the one for sorting. Then every row has a grip to drag (or arrow keys on it) and only a small raised "Gotowe" is left at the heading. Not during a workout with this plan | agreed |
| — without exercises | The orange "Dodaj ćwiczenie" instead of a flat row: it is the one thing to do there. When the last exercise was just taken off, it is raised and neutral, as "Zapisz zmiany" is the orange one | agreed |
| — adding exercises | The page "Dodaj ćwiczenia", with the list of a new plan (below): the whole screen, no cross, back to the plan. Those already in the plan are muted, "w planie" in the place of the circle. "Dodaj 2 ćwiczenia" puts them at the end, where they wait for "Zapisz zmiany"; the numbers go on from the plan. Going back without adding keeps what was chosen | agreed; the last one is proposed |
| A new plan | A window with the name and days ("Dalej"), then two pages: "Ćwiczenia" ("Dalej: 3 ćwiczenia") and "Serie i przerwy" ("Zapisz plan"). The plan does not exist before "Zapisz plan", and cannot be without an exercise. After it the app is back where it was started, with the note "Plan zapisany" | agreed |
| — its pages | No bar at the bottom; a raised round cross in the title row, in the place of the theme icon, which asks once something is typed in. Going back keeps everything. The main button is always in view | agreed |
| — "Ćwiczenia" | Only names, A to Z, 54 px, on swiped cards; search, filter of types and a plus as in "Ustawienia". A tap chooses: the number in the orange circle is the place in the plan. A new exercise opens the full form (with the name searched for) and comes back already chosen | agreed |
| — "Serie i przerwy" | The rows and the changing of the order are those of the page of a plan; the window has only sets and rest | agreed |
| A note that something is done | A dark pill with a green tick (44 px, `.note`) over the bar at the bottom, on the page of a plan over its buttons; goes away by itself after 3 s, nothing to tap | agreed for a new plan; proposed for "Zmiany zapisane" |
| Deleting and archiving a plan | "Usuń plan" and "Archiwizuj" side by side at the bottom of the screen, flat and neutral (`--surface-well`, no shadow, 52 px, class `flat`). What they do is said in their questions, not on the page. An archived plan leaves the days, the lists and "Dziś", and comes back from "Archiwum" with its days | agreed |
| "Archiwum" | Tabs "Plany", "Ćwiczenia", "Aktywności" (the look of `.kinds`). It opens on the first one with something in it; with nothing at all, on the middle one, with a plain text, not a card | agreed |
| — search | A field under the tabs, always when there is something in the open tab. It searches only the open tab; the text stays when the tab changes. A plan is also found by the exercises in it now ("ma: **Lat** pulldown"). The matching part is bold. At the exercises there is always the filter of types too; when it hides everything, the text says "Spróbuj zmienić filtry.", without a button | agreed |
| — page of one thing | A row opens it. An exercise: a card with the record, then rows. "Usuń" (flat) and "Przywróć" (orange) at the bottom of the screen, like on the page of a plan; both ask first. The question about an exercise says that it comes back only to the list of exercises | agreed |
| — sorting | The same quiet icon and choices as at "Wszystkie plany", next to the search field, always when the tab has something. Each tab has its own order, remembered; by name at first. Also "Ostatnio robione" and "Ostatnio zarchiwizowane", the newest first. Exercises have neither days nor a time to sort by. The line under the name shows what the list is sorted by: the time, "ostatnio 12 gru 2026", "w archiwum od 28 gru 2026"; what has none is last ("brak czasu", "jeszcze ani razu", "brak daty") | agreed; the words are proposed |
| — restoring from the list | A row swiped to the left has one button under it, "Przywróć": green (`--done`), with an arrow going back. It opens the same question as the button on the page | agreed; the colour is proposed |
| A set, in the whole app | Repetitions first, then the load: "10 × 50 kg", several sets "10, 9, 8 × 47,5 kg". With assistance "6 × wsp. 25 kg", with time "40 s × 5 kg". One way of writing everywhere: the workout, targets, "Postępy", history, records, "Archiwum" | agreed |
| Rows with facts | The name on the left in bold, the value on the right in small muted capitals, like "SERIA" in a workout. One thing in a row, never two lines of different things | agreed |
| The first launch | Before anything else the question about the language, alone on the screen: the icon, "Wybierz język" and quieter "Choose your language", two equal raised buttons, a note that it can be changed in "Ustawienia". The language of the phone comes first. An app already in use does not ask | agreed |
| "Wersja językowa" | A row in "Ustawienia" › "Aplikacja" with the present language under its name; a window with the two languages and a green tick at the present one. A tap on the other one opens the app again in it. The names of the languages are never translated | agreed |
