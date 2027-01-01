import { formatNumber, useExerciseChart, type ChartChange, type ChartMetric, type ChartMonths, type ExerciseChart } from '../../../core';
import { SmallChart } from '../../charts/SmallChart';
import { ChevronIcon } from '../../components';
import { dayOf, LAST_MONTHS } from '../../format';
import { T } from '../../texts';

export const UNIT: Record<ChartMetric, string> = { load: T.units.kg, assistance: T.units.kg, seconds: T.units.seconds, reps: T.units.reps };

/** The exercise chosen in Ustawienia: its last result and how it changed. A tap on them opens the exercise, on the chart a workout. */
export function ExerciseChartCard({ onOpen }: { onOpen: (exerciseId: string) => void }) {
  const data = useExerciseChart();
  if (!data?.exercise || !data.chart) return null;
  const { exercise, chart, months } = data;
  const { metric, last, points, change, start } = chart;
  const from = change && since(points[0]!.date, months);
  const amount = last === null ? null : `${formatNumber(last)} ${UNIT[metric]}`;
  const words = change ? `${changeWords(change)} ${from}` : tooLittle(chart, months);

  const label = amount === null ? T.progress.noResult(exercise.name, words) : T.progress.lastResult(exercise.name, metric === 'assistance' ? T.progress.assistanceOf(amount) : amount, words);
  const head = (
    <div className="head">
      <h2>{exercise.name}</h2>
      {last !== null && (
        <b>
          {metric === 'assistance' && <small>{T.results.assistanceShort} </small>}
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
  if (is === 'same') return T.progress.same;
  if (percent === null) return is === 'better' ? T.progress.better : T.progress.worse;
  return `${percent > 0 ? '+' : '−'}${Math.abs(percent)}%`;
}

const DAY_AND_MONTH = new Intl.DateTimeFormat(T.locale, { day: 'numeric', month: 'long' });

/** "od 30 listopada" in the last month; otherwise "od października", with the year when it is the present month of an earlier year. */
export function since(date: number, months: ChartMonths): string {
  if (months === 1) return T.progress.since(dayOf(date));
  const day = new Date(date);
  const now = new Date();
  // Only together with a day is the name in the right form.
  const month = DAY_AND_MONTH.formatToParts(day).find((p) => p.type === 'month')!.value;
  const sameName = day.getMonth() === now.getMonth() && day.getFullYear() !== now.getFullYear();
  return T.progress.since(sameName ? `${month} ${day.getFullYear()}` : month);
}

export function tooLittle({ workouts }: ExerciseChart, months: ChartMonths): string {
  return workouts < 2 ? T.progress.chartAfterTwo : T.progress.tooFew(LAST_MONTHS[months]);
}
