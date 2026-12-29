import { useState } from 'react';
import { matchesSearch, saveCalendarMonths, saveChartChoice, useCalendarMonths, useExerciseChart, useExerciseLibrary, type ExerciseType } from '../../../core';
import { CheckIcon, Choice, SearchIcon, StatusCard } from '../../components';
import { monthOptions } from '../../format';
import { SwipeCards } from '../../SwipeCards';
import { TYPE_LABEL } from '../exercises/ExerciseForm';
import { TypeFilter } from '../exercises/TypeFilter';

/** What Postępy shows: the period of the calendar; the period and the exercise of the chart. The chosen exercise is always the first on the list. */
export function ChartPage() {
  const library = useExerciseLibrary();
  const chart = useExerciseChart();
  const calendar = useCalendarMonths();
  const [query, setQuery] = useState('');
  const [type, setType] = useState<ExerciseType | ''>(''); // '' = all
  const [card, setCard] = useState(0);
  const [failed, setFailed] = useState(false);
  if (!library || !chart || !calendar) return null;

  const save = (saving: Promise<void>) =>
    saving.then(
      () => setFailed(false),
      () => setFailed(true),
    );

  function choose(exerciseId: string) {
    void save(saveChartChoice({ exerciseId }));
    // It goes to the top of the list, so that is where to look.
    setCard(0);
    window.scrollTo(0, 0);
  }

  // Another list starts from its first card.
  function search(words: string, of: ExerciseType | '') {
    setQuery(words);
    setType(of);
    setCard(0);
  }

  const chosenId = chart.exercise?.id;
  const all = library.exercises.filter((e) => !e.archived);
  const shown = all
    .filter((e) => (!type || e.type === type) && matchesSearch(e.name, query))
    .sort((a, b) => Number(b.id === chosenId) - Number(a.id === chosenId));

  return (
    <div className="chart-page" data-fit>
      <h2>Kalendarz treningów</h2>
      <Choice label="Okres kalendarza" options={monthOptions([1, 3, 6])} value={calendar} onChange={(months) => void save(saveCalendarMonths(months))} />
      <h2>Wykres ćwiczenia</h2>
      <h3>Okres</h3>
      <Choice label="Okres wykresu" options={monthOptions([1, 3, 6, 12])} value={chart.months} onChange={(months) => void save(saveChartChoice({ months }))} />
      {failed && (
        <p className="error" role="alert">
          Nie udało się zapisać. Spróbuj jeszcze raz.
        </p>
      )}
      <h3>Ćwiczenie</h3>
      {all.length === 0 ? (
        <StatusCard title="Brak ćwiczeń">Dodaj je w „Ustawienia” › „Ćwiczenia”.</StatusCard>
      ) : (
        <>
          <div className="find-row">
            <label className="search-field">
              <SearchIcon />
              <input type="search" aria-label="Szukaj ćwiczenia" placeholder="Szukaj" value={query} onChange={(e) => search(e.target.value, type)} />
            </label>
            <TypeFilter value={type} onChange={(t) => search(query, t)} />
          </div>
          {shown.length === 0 ? (
            <p className="muted page-note">Nie ma takich ćwiczeń.</p>
          ) : (
            <div role="radiogroup" aria-label="Ćwiczenie">
              <SwipeCards
                key={`${query} ${type} ${chosenId}`}
                className="list surface-list link-list"
                items={shown}
                least={2}
                card={card}
                onCard={setCard}
                row={(e) => (
                  <li key={e.id} className="tap-row" role="none">
                    <button role="radio" aria-checked={e.id === chosenId} onClick={() => choose(e.id)}>
                      <span className="activity-name">
                        {e.name}
                        <span className="muted small">{TYPE_LABEL[e.type]}</span>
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
            </div>
          )}
        </>
      )}
    </div>
  );
}
