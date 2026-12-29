import { useState } from 'react';
import { formatNumber, plural, setRanges, type ChartMonths, type Exercise, type ExerciseHistoryData } from '../../../core';
import { RecordMark, SmallChart } from '../../charts/SmallChart';
import { ChevronIcon } from '../../components';
import { DOT_DATE, formatResult, formatSets } from '../../format';
import { SwipeCards } from '../../SwipeCards';
import { changeWords, since, tooLittle, UNIT } from './ExerciseChartCard';

const PERIODS: [ChartMonths, string][] = [
  [1, 'Miesiąc'],
  [3, '3 miesiące'],
  [6, '6 miesięcy'],
  [12, 'Rok'],
];

/** How one exercise went: a chart of a period, the record, and all workouts in a small table. */
export function ExerciseResults({
  data,
  named = false,
  months,
  onMonths,
  card,
  onCard,
  onOpenSession,
}: {
  data: ExerciseHistoryData;
  /** With the name of the exercise, when it is not the title of the page. */
  named?: boolean;
  /** Period of the chart; the record and the workouts are of all time. */
  months: ChartMonths;
  onMonths: (months: ChartMonths) => void;
  /** The card of workouts in view. */
  card: number;
  onCard: (card: number) => void;
  onOpenSession: (sessionId: string) => void;
}) {
  const { exercise, history } = data;
  if (history.length === 0)
    return (
      <section className="progress-card no-results">
        <h2>{named ? exercise.name : 'Jeszcze bez wyników'}</h2>
        <p className="muted">Wykres, rekord i historia pojawią się po pierwszym treningu z tym ćwiczeniem.</p>
      </section>
    );

  const seconds = exercise.type === 'time';
  const loaded = exercise.type === 'weight' || exercise.type === 'assisted' || history.some((h) => h.sets.some((s) => (s.set.load ?? 0) > 0));
  return (
    <>
      {/* Another period starts again from the last workout. */}
      <ChartCard key={months} data={data} named={named} months={months} onMonths={onMonths} />
      <section aria-label="Treningi">
        <h2>Treningi</h2>
        <SwipeCards
          className={`workout-rows results ${loaded ? '' : 'no-load'} ${seconds ? 'seconds' : ''}`}
          items={history}
          least={2}
          card={card}
          onCard={onCard}
          head={
            <li className="table-head" aria-hidden="true">
              <span>Data</span>
              <span>Serie</span>
              <span>{seconds ? 'Czas' : 'Powt.'}</span>
              {loaded && <span>{exercise.type === 'assisted' ? 'Wspomaganie' : 'Ciężar'}</span>}
            </li>
          }
          row={(h) => <WorkoutRow key={h.sessionId} exercise={exercise} entry={h} loaded={loaded} onOpen={() => onOpenSession(h.sessionId)} />}
        />
      </section>
    </>
  );
}

/** "10–12", or "10" when both are the same. */
const range = ([from, to]: [number, number]): string => (from === to ? formatNumber(from) : `${formatNumber(from)}–${formatNumber(to)}`);

function WorkoutRow({
  exercise,
  entry: { date, sets },
  loaded,
  onOpen,
}: {
  exercise: Exercise;
  entry: ExerciseHistoryData['history'][number];
  loaded: boolean;
  onOpen: () => void;
}) {
  const { sets: count, values, loads } = setRanges(sets.map((s) => s.set));
  const seconds = exercise.type === 'time';
  const day = DOT_DATE.format(date);
  const result = seconds ? `${range(values)} s` : range(values);
  const load = loads && `${range(loads)} kg`;
  const words = [
    `${count} ${plural(count, 'seria', 'serie', 'serii')}`,
    seconds ? result : `powtórzenia: ${result}`,
    ...(load ? [`${exercise.type === 'assisted' ? 'wspomaganie ' : ''}${load}`] : []),
  ];
  return (
    <li>
      <button aria-label={`${day}: ${words.join(', ')}`} onClick={onOpen}>
        <span>{day}</span>
        <span>{count}</span>
        <span>{result}</span>
        {loaded && <span>{load ?? '–'}</span>}
        <ChevronIcon />
      </button>
    </li>
  );
}

function ChartCard({
  data: { exercise, best, history, chart },
  named,
  months,
  onMonths,
}: {
  data: ExerciseHistoryData;
  named: boolean;
  months: ChartMonths;
  onMonths: (months: ChartMonths) => void;
}) {
  const [chosen, setChosen] = useState<number | null>(null);
  const { metric, points, change, last } = chart;
  const point = chosen === null ? undefined : points[chosen];
  const value = point?.value ?? last;
  const sets = point && history.find((h) => h.sessionId === point.sessionId)?.sets.map((s) => s.set);

  return (
    <section className="progress-card ex-chart full" aria-label={exercise.name}>
      {named && <h2>{exercise.name}</h2>}
      <div className="head">
        {value !== null && (
          <b>
            {metric === 'assistance' && <small>wsp. </small>}
            {formatNumber(value)} <small>{UNIT[metric]}</small>
          </b>
        )}
        <Period value={months} onChange={onMonths} />
      </div>
      <p className="under" role="status">
        {point && sets ? (
          `${DOT_DATE.format(point.date)} · ${setsInShort(exercise, sets)}`
        ) : change ? (
          <>
            {change.is === 'same' ? changeWords(change) : <b className={change.is}>{changeWords(change)}</b>} {since(points[0]!.date, months)}
          </>
        ) : (
          'ostatni trening'
        )}
      </p>
      {change ? (
        <SmallChart
          points={points}
          start={chart.start}
          whole={metric === 'reps' || metric === 'seconds'}
          record={best?.sessionId}
          pick={{ label: 'Wykres: strzałki pokazują kolejne treningi', chosen, onChoose: setChosen }}
        />
      ) : (
        <p className="too-little">{tooLittle(chart, months)}</p>
      )}
      {best && (
        <p className="best">
          <RecordMark />
          <span>Rekord</span>
          <b>{formatResult(exercise.type, best)}</b>
        </p>
      )}
    </section>
  );
}

/** "10, 9, 8 powt.": the load is above already, unless it was not the same in all sets. */
function setsInShort(exercise: Exercise, sets: ExerciseHistoryData['history'][number]['sets'][number]['set'][]): string {
  const oneLoad = sets.every((s) => s.load === sets[0]!.load);
  return formatSets(exercise.type === 'time' ? 'time' : 'bodyweight', oneLoad ? sets.map((s) => ({ ...s, load: 0 })) : sets);
}

/** The phone's own list opens over the words. */
function Period({ value, onChange }: { value: ChartMonths; onChange: (months: ChartMonths) => void }) {
  return (
    <span className="period">
      {PERIODS.find(([months]) => months === value)![1]}
      <ChevronIcon />
      <select aria-label="Okres" value={value} onChange={(e) => onChange(Number(e.target.value) as ChartMonths)}>
        {PERIODS.map(([months, label]) => (
          <option key={months} value={months}>
            {label}
          </option>
        ))}
      </select>
    </span>
  );
}
