import { useState } from 'react';
import { formatNumber, useExerciseHistory, type ChartMonths, type ExerciseHistoryData } from '../../../core';
import { SmallChart } from '../../charts/SmallChart';
import { BackLink, Choice } from '../../components';
import { dayOf, formatResult, formatSets, monthOptions } from '../../format';
import { useTitle } from '../../title';
import { changeWords, since, tooLittle, UNIT } from './ExerciseChartCard';
import { ExerciseWorkouts } from './ExerciseWorkouts';

/** The history of one exercise: how it changed in a period, its record, and its last workouts. */
export function ExerciseProgress({
  exerciseId,
  months,
  onMonths,
  allPage,
  onAllPage,
  onBack,
  onOpenSession,
}: {
  exerciseId: string;
  /** Period of the chart; the record and the workouts are of all time. */
  months: ChartMonths;
  onMonths: (months: ChartMonths) => void;
  /** Open page of the window with all workouts; null = closed. */
  allPage: number | null;
  onAllPage: (page: number | null) => void;
  onBack: () => void;
  onOpenSession: (sessionId: string) => void;
}) {
  const data = useExerciseHistory(exerciseId, months);
  useTitle('Historia ćwiczenia');

  if (data === undefined) return null;
  if (data === null) return <BackLink onClick={onBack} />;
  const { exercise, history, best } = data;

  return (
    <div className="exercise-history">
      <BackLink onClick={onBack} label="Postępy" />
      <Choice label="Okres" options={monthOptions([1, 3, 6, 12])} value={months} onChange={onMonths} />
      {/* Another period starts again from the last workout. */}
      <ChartCard key={months} data={data} months={months} />
      {best && history.length > 0 && (
        <ExerciseWorkouts key={`${months} ${history.length}`} exercise={exercise} history={history} page={allPage} onPage={onAllPage} onOpen={onOpenSession} />
      )}
    </div>
  );
}

function ChartCard({ data: { exercise, best, history, chart }, months }: { data: ExerciseHistoryData; months: ChartMonths }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const { metric, points, change, last } = chart;
  const point = chosen === null ? undefined : points[chosen];
  const value = point?.value ?? last;
  const sets = point && history.find((h) => h.sessionId === point.sessionId)?.sets.map((s) => s.set);
  // The load is in the corner already, unless it was not the same in all sets.
  const oneLoad = (metric === 'load' || metric === 'assistance') && sets?.every((s) => s.load === sets[0]!.load);

  return (
    <section className="progress-card ex-chart full" aria-label={exercise.name}>
      <div className="head">
        <h2>{exercise.name}</h2>
        {value !== null && (
          <b>
            {metric === 'assistance' && <small>wsp. </small>}
            {formatNumber(value)} <small>{UNIT[metric]}</small>
          </b>
        )}
      </div>
      <p className="under" role="status">
        {point && sets ? (
          <>
            <span>
              {oneLoad ? `powtórzenia: ${sets.map((s) => `${s.side ? `${s.side} ` : ''}${s.value}`).join(', ')}` : formatSets(exercise.type, sets)}
            </span>
            <span>{dayOf(point.date)}</span>
          </>
        ) : (
          <>
            <span>
              {change && (
                <>
                  {change.is === 'same' ? changeWords(change) : <b className={change.is}>{changeWords(change)}</b>} {since(points[0]!.date, months)}
                </>
              )}
            </span>
            {last !== null && <span>ostatnio</span>}
          </>
        )}
      </p>
      {change ? (
        <SmallChart
          points={points}
          start={chart.start}
          whole={metric === 'reps' || metric === 'seconds'}
          height={150}
          pick={{ label: 'Wykres: strzałki pokazują kolejne treningi', chosen, onChoose: setChosen }}
        />
      ) : (
        <p className="too-little">{history.length === 0 ? 'Brak zakończonych treningów z tym ćwiczeniem.' : tooLittle(chart, months)}</p>
      )}
      {best && (
        <p className="best">
          <span className="caps">Rekord</span>
          <b>{formatResult(exercise.type, best)}</b>
          <span>{dayOf(best.endedAt)}</span>
        </p>
      )}
    </section>
  );
}
