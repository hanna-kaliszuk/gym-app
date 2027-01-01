import { formatNumber, useExerciseChart, type ChartChange, type ChartMetric, type ChartMonths, type ExerciseChart } from '../../../core';
import { SmallChart } from '../../charts/SmallChart';
import { ChevronIcon } from '../../components';
import { dayOf, LAST_MONTHS } from '../../format';

export const UNIT: Record<ChartMetric, string> = { load: 'kg', assistance: 'kg', seconds: 's', reps: 'powt.' };

/** The exercise chosen in Ustawienia: its last result and how it changed. A tap on them opens the exercise, on the chart a workout. */
export function ExerciseChartCard({ onOpen }: { onOpen: (exerciseId: string) => void }) {
  const data = useExerciseChart();
  if (!data?.exercise || !data.chart) return null;
  const { exercise, chart, months } = data;
  const { metric, last, points, change, start } = chart;
  const from = change && since(points[0]!.date, months);
  const result = last === null ? '' : `${metric === 'assistance' ? 'wspomaganie ' : ''}${formatNumber(last)} ${UNIT[metric]}`;
  const words = change ? `${changeWords(change)} ${from}` : tooLittle(chart, months);

  const label = `${exercise.name}: ${result && `ostatnio ${result}, `}${words}`;
  const head = (
    <div className="head">
      <h2>{exercise.name}</h2>
      {last !== null && (
        <b>
          {metric === 'assistance' && <small>wsp. </small>}
          {formatNumber(last)} <small>{UNIT[metric]}</small>
        </b>
      )}
      <ChevronIcon />
    </div>
  );
  if (!change)
    return (
      <button className="progress-card ex-chart" aria-label={label} onClick={() => onOpen(exercise.id)}>
        {head}
        <p className="too-little">{words}</p>
      </button>
    );
  return (
    <section className="progress-card ex-chart" aria-label={exercise.name}>
      <button className="open" aria-label={label} onClick={() => onOpen(exercise.id)}>
        {head}
        <p>
          {change.is === 'same' ? changeWords(change) : <b className={change.is}>{changeWords(change)}</b>} {from}
        </p>
      </button>
      <SmallChart type={exercise.type} points={points} start={start} whole={metric === 'reps' || metric === 'seconds'} />
    </section>
  );
}

export function changeWords({ percent, is }: ChartChange): string {
  if (is === 'same') return 'bez zmian';
  if (percent === null) return is === 'better' ? 'lepiej' : 'gorzej';
  return `${percent > 0 ? '+' : '−'}${Math.abs(percent)}%`;
}

const DAY_AND_MONTH = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long' });

/** "od 30 listopada" in the last month; otherwise "od października", with the year when it is the present month of an earlier year. */
export function since(date: number, months: ChartMonths): string {
  if (months === 1) return `od ${dayOf(date)}`;
  const day = new Date(date);
  const now = new Date();
  // Only together with a day is the name in the right form.
  const month = DAY_AND_MONTH.formatToParts(day).find((p) => p.type === 'month')!.value;
  const sameName = day.getMonth() === now.getMonth() && day.getFullYear() !== now.getFullYear();
  return `od ${month}${sameName ? ` ${day.getFullYear()}` : ''}`;
}

export function tooLittle({ workouts }: ExerciseChart, months: ChartMonths): string {
  return workouts < 2 ? 'Wykres pojawi się po dwóch treningach.' : `Za mało treningów z ${LAST_MONTHS[months]}, żeby pokazać wykres.`;
}
