import { formatNumber, setRanges, type ChartMonths, type Exercise, type ExerciseHistoryData } from '../../../core';
import { RecordMark, SmallChart } from '../../charts/SmallChart';
import { ChevronIcon } from '../../components';
import { DOT_DATE, formatResult } from '../../format';
import { SwipeCards } from '../../SwipeCards';
import { changeWords, since, tooLittle, UNIT } from './ExerciseChartCard';
import { T } from '../../texts';

const PERIODS: [ChartMonths, string][] = [
  [1, T.progress.periods[1]],
  [3, T.progress.periods[3]],
  [6, T.progress.periods[6]],
  [12, T.progress.periods[12]],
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
        <h2>{named ? exercise.name : T.progress.noResultsYet}</h2>
        <p className="muted">{T.progress.afterFirst}</p>
      </section>
    );

  const seconds = exercise.type === 'time';
  const loaded = exercise.type === 'weight' || exercise.type === 'assisted' || history.some((h) => h.sets.some((s) => (s.set.load ?? 0) > 0));
  return (
    <>
      {/* Another period starts again from the last workout. */}
      <ChartCard key={months} data={data} named={named} months={months} onMonths={onMonths} />
      <section aria-label={T.progress.workouts}>
        <h2>{T.progress.workouts}</h2>
        <SwipeCards
          className={`workout-rows results ${loaded ? '' : 'no-load'} ${seconds ? 'seconds' : ''}`}
          items={history}
          least={2}
          card={card}
          onCard={onCard}
          head={
            <li className="table-head" aria-hidden="true">
              <span>{T.common.date}</span>
              <span>{T.progress.sets}</span>
              <span>{seconds ? T.common.time : T.progress.repsShort}</span>
              {loaded && <span>{exercise.type === 'assisted' ? T.progress.assistance : T.progress.weight}</span>}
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
  const result = seconds ? T.units.inSeconds(range(values)) : range(values);
  const load = loads && T.units.inKg(range(loads));
  const words = [
    T.progress.setCount(count),
    seconds ? result : T.progress.repsOf(result),
    ...(load ? [exercise.type === 'assisted' ? T.progress.assistanceOf(load) : load] : []),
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
  data: { exercise, best, chart },
  named,
  months,
  onMonths,
}: {
  data: ExerciseHistoryData;
  named: boolean;
  months: ChartMonths;
  onMonths: (months: ChartMonths) => void;
}) {
  const { metric, points, change, last } = chart;

  return (
    <section className="progress-card ex-chart full" aria-label={exercise.name}>
      {named && <h2>{exercise.name}</h2>}
      <div className="head">
        {last !== null && (
          <b>
            {metric === 'assistance' && <small>{T.results.assistanceShort} </small>}
            {formatNumber(last)} <small>{UNIT[metric]}</small>
          </b>
        )}
        <Period value={months} onChange={onMonths} />
      </div>
      <p className="under">
        {change ? (
          <>
            {change.is === 'same' ? changeWords(change) : <b className={change.is}>{changeWords(change)}</b>} {since(points[0]!.date, months)}
          </>
        ) : (
          T.progress.lastWorkout
        )}
      </p>
      {change ? (
        <SmallChart full type={exercise.type} points={points} start={chart.start} whole={metric === 'reps' || metric === 'seconds'} best={best} />
      ) : (
        <p className="too-little">{tooLittle(chart, months)}</p>
      )}
      {best && (
        <p className="best">
          <RecordMark />
          <span>{T.progress.record}</span>
          <b>{formatResult(exercise.type, best)}</b>
        </p>
      )}
    </section>
  );
}

/** The phone's own list opens over the words. */
function Period({ value, onChange }: { value: ChartMonths; onChange: (months: ChartMonths) => void }) {
  return (
    <span className="period">
      {PERIODS.find(([months]) => months === value)![1]}
      <ChevronIcon />
      <select aria-label={T.progress.period} value={value} onChange={(e) => onChange(Number(e.target.value) as ChartMonths)}>
        {PERIODS.map(([months, label]) => (
          <option key={months} value={months}>
            {label}
          </option>
        ))}
      </select>
    </span>
  );
}
