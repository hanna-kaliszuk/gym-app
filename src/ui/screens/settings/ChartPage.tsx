import { useState } from 'react';
import {
  saveCalendarMonths,
  saveChartChoice,
  useCalendarMonths,
  useChartExercises,
  useExerciseChart,
} from '../../../core';
import { Choice } from '../../components';
import { monthOptions } from '../../format';
import { ChooseExercise } from '../exercises/ChooseExercise';
import { SettingRow } from './SettingRow';
import { T } from '../../texts';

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
        <h2>{T.settings.workoutCalendar}</h2>
        <Choice label={T.settings.calendarPeriod} options={monthOptions([1, 3, 6])} value={calendar} onChange={(months) => save(saveCalendarMonths(months))} />
      </section>
      <section className="setting-card">
        <h2>{T.settings.exerciseChart}</h2>
        {exercises.length === 0 ? (
          <p className="muted">{T.settings.noExercises}</p>
        ) : (
          <SettingRow name={T.settings.exercise} value={chart.exercise?.name ?? T.settings.notChosen} quiet={!chart.exercise} onClick={() => setChoosing(true)} />
        )}
        <Choice label={T.settings.chartPeriod} options={monthOptions([1, 3, 6, 12])} value={chart.months} onChange={(months) => save(saveChartChoice({ months }))} />
      </section>
      {failed && (
        <p className="error" role="alert">
          {T.common.notSavedRetry}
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
