import { useState } from 'react';
import {
  saveCalendarMonths,
  saveChartChoice,
  useCalendarMonths,
  useChartExercises,
  useExerciseChart,
} from '../../../core';
import { ChevronIcon, Choice } from '../../components';
import { monthOptions } from '../../format';
import { ChooseExercise } from '../exercises/ChooseExercise';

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
