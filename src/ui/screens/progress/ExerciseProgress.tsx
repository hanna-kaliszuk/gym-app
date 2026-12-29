import { useState } from 'react';
import { formatNumber, useExerciseHistory, type ChartMonths, type Exercise, type ExerciseHistoryData } from '../../../core';
import { SmallChart } from '../../charts/SmallChart';
import { BackLink, ChevronIcon, Choice } from '../../components';
import { dayOf, formatResult, formatSets, monthOptions } from '../../format';
import { SwipeCards } from '../../SwipeCards';
import { useTitle } from '../../title';
import { changeWords, since, tooLittle, UNIT } from './ExerciseChartCard';

/** The history of one exercise: how it changed in a period, its record, and its last workouts. */
export function ExerciseProgress({
  exerciseId,
  months,
  onMonths,
  card,
  onCard,
  backLabel,
  onBack,
  onOpenSession,
}: {
  exerciseId: string;
  /** Period of the chart; the record and the workouts are of all time. */
  months: ChartMonths;
  onMonths: (months: ChartMonths) => void;
  /** The card of workouts in view. */
  card: number;
  onCard: (card: number) => void;
  backLabel: string;
  onBack: () => void;
  onOpenSession: (sessionId: string) => void;
}) {
  const data = useExerciseHistory(exerciseId, months);
  useTitle('Historia ćwiczenia');

  if (data === undefined) return null;
  if (data === null) return <BackLink onClick={onBack} />;
  const { exercise, history } = data;

  return (
    <div className="exercise-history" data-fit>
      <BackLink onClick={onBack} label={backLabel} />
      <Choice label="Okres" options={monthOptions([1, 3, 6, 12])} value={months} onChange={onMonths} />
      {/* Another period starts again from the last workout. */}
      <ChartCard key={months} data={data} months={months} />
      {history.length > 0 && (
        <section aria-label="Treningi">
          <h2>Treningi</h2>
          <SwipeCards
            className="workout-rows"
            items={history}
            least={2}
            card={card}
            onCard={onCard}
            row={(h) => <WorkoutRow key={h.sessionId} exercise={exercise} entry={h} onOpen={() => onOpenSession(h.sessionId)} />}
          />
        </section>
      )}
    </div>
  );
}

function WorkoutRow({ exercise, entry: { date, planName, sets }, onOpen }: { exercise: Exercise; entry: ExerciseHistoryData['history'][number]; onOpen: () => void }) {
  return (
    <li>
      <button onClick={onOpen}>
        <span className="what">
          <span>
            {dayOf(date)}
            {sets.some((s) => s.isRecord) && <span className="record">rekord</span>}
          </span>
          <b>{formatSets(exercise.type, sets.map((s) => s.set))}</b>
        </span>
        <span className="caps">{planName}</span>
        <ChevronIcon />
      </button>
    </li>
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
