# UI guidelines

Decisions about the look, so that every screen stays consistent. Read this before changing or adding a
screen, and add each new decision here. Values live in `src/ui/styles/tokens.css`; this file says when to
use them.

Status: **agreed** = in the app or decided; **proposed** = shown in a mockup, waiting for approval.

## Before showing or building anything

Is it useful? Does it look good? Is it easy to read? Check 390 and 320 px, both themes, long names, no
data yet, and several items at once.

## Windows (dialogs)

| What | Rule | Status |
| --- | --- | --- |
| Place | In the middle of the screen, 16 px from the sides, corners 28 px | agreed |
| Darkening of the page behind | `rgba(0, 0, 0, 0.6)`, the same under every window in the app. Not more: the workout clock has to stay readable | agreed |
| Colour | The window is darker (`--bg`), what can be chosen or filled in on it is lighter (`--surface`), as in "Dodaj kolejną aktywność" on "Dziś". The same in every window; a window all in one light brown was tried and dropped | agreed |
| Two equal choices | Next to each other, as two buttons with an icon, never one under the other | agreed |
| Main action | One orange button; "Anuluj" next to it or under it | agreed |
| Choosing from a list | No "Anuluj": a small round cross at the title closes the window ("Plany": a day with two plans, "Jaki plan w środę?") | agreed |
| Text field | Its name above it, like other small headings; the field flat or a little sunken (`.well-field`), never raised like a button. First in "Nowy plan"; **! to do after "Plany": the other windows, which still have the old raised fields** | agreed |
| Main action not possible yet | Dimmed until what is required is filled in | agreed for "Nowy plan" |
| Hint for one state | Shown only in that state, but its place is always kept, so that the window does not jump; in line with the left edge of the headings | agreed |
| Nothing chosen for the user | A day is selected at the start only if the window was opened from that day | agreed |
| "Anuluj" | A full button, not bare text, but the quietest one in the window: a fill only a little different from the window, no outline, no shadow. 48 px high on its own; next to another button as high as that one | agreed: quieter than the choices |
| — values | Class `cancel`, fill `--surface-well`. The sheets from the bottom (choosing a workout, saving a set) keep their own | agreed |

## Lists and cards

| What | Rule | Status |
| --- | --- | --- |
| Hierarchy | What matters is raised, the rest is flat and quieter. Not a column of identical cards | agreed |
| Proportions | A row must not outweigh the heading above it: the heading is clearly larger than the text in the rows | agreed |
| — "Plany" | Heading 20 px, rows 16 px; a day with a plan 52 px high, a free day 44 px, corners 16 px | agreed |
| The week in "Plany" | One rounded panel in a quiet colour (`--surface-well`); days with a plan are raised tiles in it, free days flat rows | agreed |
| Shadows of tiles | Medium: clearly raised, but not sticking out of the page. Both extremes were tried and rejected: `--shadow-surface` is too strong here, a 3 px hairline shadow too flat | agreed |
| — values | `--shadow-low`; also for the cards in every window | agreed |
| Name of the plan in a row | Capitals, in a colour close to the name of the day, clearly stronger than free days | agreed |
| — values | `--on-tile` | agreed |
| Two plans on one day | Under each other with a "+" after the first name; one arrow, which opens a window to choose | agreed |
| Rows that open something | A small muted arrow on the right | agreed |
| Rows that add something | A small muted plus in the place of the arrow (a day without a plan) | agreed |
| Nothing to show in a row | Leave it blank, no "BRAK PLANU": the quiet row and the plus say it. Screen readers still get a full label | agreed |
| Plus that adds to the whole screen | In the title row, left of the theme icon, not at the heading of one section ("Plany") | agreed |
| Short labels on the right | Muted small capitals, as "SERIA" in the workout timer | agreed |
| Adding | A small round plus next to the heading of the list | agreed on "Dziś"; in "Plany" it is in the title row |

## Buttons

| What | Rule | Status |
| --- | --- | --- |
| Pressing | Shrinks to 95% (small ones 92%, wide rows 97%) and springs back; no motion with reduced motion | agreed |
| Orange | Only the main action, the chosen item, an active filter | agreed |
| Deleting, in a window | Raised, burgundy in the light theme and pink in the dark one | agreed |
| "Wyzeruj dane" in "Ustawienia" | Transparent with a delicate outline | agreed, to do |
| Updating the app ("Zaktualizuj") | Green instead of orange | agreed, to do |
