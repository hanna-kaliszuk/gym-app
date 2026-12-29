import { useState, type CSSProperties } from 'react';
import { matchesSearch, plural, type useChartExercises } from '../../../core';
import { CheckIcon, CrossIcon, Dialog, SearchIcon } from '../../components';
import { SwipeCards } from '../../SwipeCards';
import { RoundButton } from '../DayHistory';

/** Rows on a card. */
const ROWS = 5;

/** Those done most often first. A tap chooses and closes the window. */
export function ChooseExercise({
  title = 'Wybierz ćwiczenie',
  exercises,
  chosenId,
  onChoose,
  onClose,
}: {
  title?: string;
  exercises: NonNullable<ReturnType<typeof useChartExercises>>;
  chosenId?: string;
  onChoose: (exerciseId: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  // Opens on the card with the chosen one.
  const [card, setCard] = useState(() => Math.max(0, Math.floor(exercises.findIndex((x) => x.exercise.id === chosenId) / ROWS)));
  const shown = exercises.filter((x) => matchesSearch(x.exercise.name, query));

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
      <div className={`choose-list ${exercises.length > ROWS ? 'dotted' : ''}`} style={{ '--rows': Math.min(ROWS, exercises.length) } as CSSProperties} role="radiogroup" aria-label="Ćwiczenie">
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
