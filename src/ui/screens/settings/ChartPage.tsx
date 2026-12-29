import { useState } from 'react';
import {
  matchesSearch,
  plural,
  saveCalendarMonths,
  saveChartChoice,
  useCalendarMonths,
  useChartExercises,
  useExerciseChart,
} from '../../../core';
import { CheckIcon, ChevronIcon, Choice, CrossIcon, Dialog, SearchIcon } from '../../components';
import { monthOptions } from '../../format';
import { SwipeCards } from '../../SwipeCards';
import { RoundButton } from '../DayHistory';

/** What Postępy shows: the period of the calendar; the exercise of the chart and its period. */
export function ChartPage() {
  const chart = useExerciseChart();
  const calendar = useCalendarMonths();
  const exercises = useChartExercises();
  const [choosing, setChoosing] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!chart || !calendar || !exercises) return null;

  const save = (saving: Promise<void>) =>
    void saving.then(
      () => setFailed(false),
      () => setFailed(true),
    );

  return (
    <div className="chart-page">
      <section className="setting-card">
        <h2>Kalendarz treningów</h2>
        <Choice label="Okres kalendarza" options={monthOptions([1, 3, 6])} value={calendar} onChange={(months) => save(saveCalendarMonths(months))} />
      </section>
      <section className="setting-card">
        <h2>Wykres ćwiczenia</h2>
        {exercises.length === 0 ? (
          <p className="muted">Nie masz jeszcze ćwiczeń. Dodasz je w „Ustawienia” › „Ćwiczenia”.</p>
        ) : (
          <div className="setting-row">
            <span className="caps">Ćwiczenie</span>
            {/* Only the value is the button: only it moves when pressed. */}
            <button aria-label={`Ćwiczenie: ${chart.exercise?.name ?? 'nie wybrano'}`} onClick={() => setChoosing(true)}>
              {chart.exercise ? <b>{chart.exercise.name}</b> : <span className="muted">nie wybrano</span>}
              <ChevronIcon />
            </button>
          </div>
        )}
        <Choice label="Okres wykresu" options={monthOptions([1, 3, 6, 12])} value={chart.months} onChange={(months) => save(saveChartChoice({ months }))} />
      </section>
      {failed && (
        <p className="error" role="alert">
          Nie udało się zapisać. Spróbuj jeszcze raz.
        </p>
      )}
      {choosing && (
        <ChooseExercise
          exercises={exercises}
          chosenId={chart.exercise?.id}
          onChoose={(exerciseId) => {
            setChoosing(false);
            save(saveChartChoice({ exerciseId }));
          }}
          onClose={() => setChoosing(false)}
        />
      )}
    </div>
  );
}

/** Rows on a card. */
const ROWS = 5;

/** Those done most often first. A tap chooses and closes the window. */
function ChooseExercise({
  exercises,
  chosenId,
  onChoose,
  onClose,
}: {
  exercises: NonNullable<ReturnType<typeof useChartExercises>>;
  chosenId: string | undefined;
  onChoose: (exerciseId: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  // Opens on the card with the chosen one.
  const [card, setCard] = useState(() => Math.max(0, Math.floor(exercises.findIndex((x) => x.exercise.id === chosenId) / ROWS)));
  const shown = exercises.filter((x) => matchesSearch(x.exercise.name, query));
  const title = 'Wybierz ćwiczenie';

  return (
    <Dialog label={title} className="window workouts" onClose={onClose}>
      <div className="workouts-title">
        <div>
          <h2>{title}</h2>
        </div>
        <RoundButton label="Zamknij" onClick={onClose}>
          <CrossIcon />
        </RoundButton>
      </div>
      <label className="search-field">
        <SearchIcon />
        <input
          type="search"
          aria-label="Szukaj ćwiczenia"
          placeholder="Szukaj"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setCard(0);
          }}
        />
      </label>
      {/* As high with few exercises found, so that the window does not jump while typing. */}
      <div className={`choose-list ${exercises.length > ROWS ? 'dotted' : ''}`} role="radiogroup" aria-label="Ćwiczenie">
        {shown.length === 0 ? (
          <p className="muted">Nie ma takich ćwiczeń.</p>
        ) : (
          <SwipeCards
            key={query}
            className="workout-rows"
            items={shown}
            fixed={ROWS}
            card={card}
            onCard={setCard}
            row={({ exercise: e, workouts }) => (
              <li key={e.id} role="none" className={workouts === 0 ? 'left-out' : undefined}>
                <button role="radio" aria-checked={e.id === chosenId} onClick={() => onChoose(e.id)}>
                  <span className="what">
                    <b>{e.name}</b>
                    <span>{workouts === 0 ? 'jeszcze bez treningów' : `${workouts} ${plural(workouts, 'trening', 'treningi', 'treningów')}`}</span>
                  </span>
                  {e.id === chosenId && (
                    <span className="chosen-mark" aria-hidden="true">
                      <CheckIcon />
                    </span>
                  )}
                </button>
              </li>
            )}
          />
        )}
      </div>
    </Dialog>
  );
}
