import { useId } from 'react';
import { formatNumber, type ExerciseChartPoint } from '../../core';
import { useWidth } from './LineChart';
import { linear, roomyTicks } from './scale';

const HEIGHT = 122;
const TOP = 6;
const BOTTOM = 100;

const MONTH = new Intl.DateTimeFormat('pl-PL', { month: 'short' });

/** The first day of every month between two moments. */
function monthStarts(from: Date, to: number): Date[] {
  const list: Date[] = [];
  for (let m = new Date(from.getFullYear(), from.getMonth() + (from.getDate() > 1 ? 1 : 0), 1); m.getTime() <= to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1))
    list.push(m);
  return list;
}

/** Points without a break between them, together. */
function runs(points: ExerciseChartPoint[]): ExerciseChartPoint[][] {
  const list: ExerciseChartPoint[][] = [];
  for (const p of points) {
    if (p.afterBreak || !list.length) list.push([p]);
    else list.at(-1)!.push(p);
  }
  return list;
}

/**
 * A line with a pale fill, a scale of values and the names of the months; only the last point has
 * a dot. A break is a dashed line without the fill. Only to look at: what it says is next to it.
 */
export function SmallChart({ points, start, whole }: { points: ExerciseChartPoint[]; start: Date; whole: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const fill = useId();
  const now = Date.now();
  const values = points.map((p) => p.value);
  const ticks = roomyTicks(Math.min(...values), Math.max(...values), whole);
  const labels = ticks.map((t) => formatNumber(t));
  // Room for the longest number; most have two digits.
  const left = Math.max(26, 12 + 7 * Math.max(...labels.map((l) => l.length)));
  // The last dot stays whole at the edge.
  const x = linear(start.getTime(), now, left, width - 6);
  const y = linear(ticks[0]!, ticks.at(-1)!, BOTTOM, TOP);
  const at = (p: ExerciseChartPoint) => `${x(p.date).toFixed(1)} ${y(p.value).toFixed(1)}`;

  const months = monthStarts(start, now);
  const shown = months.filter((_, i) => months.length <= 7 || i % 2 === 0);
  const parts = runs(points);
  const last = points.at(-1)!;

  return (
    <div className="small-chart" ref={ref}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          <defs>
            <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--chart)" stopOpacity="0.2" />
              <stop offset="1" stopColor="var(--chart)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((t, i) => (
            <g key={t}>
              <path className="grid" d={`M${left} ${y(t)}H${width}`} />
              <text x="0" y={y(t) + 4}>
                {labels[i]}
              </text>
            </g>
          ))}
          {shown.map((m) => {
            const from = x(m.getTime());
            return (
              from + 20 <= width && (
                <text key={m.getTime()} x={from} y={HEIGHT - 2}>
                  {MONTH.format(m)}
                </text>
              )
            );
          })}
          {parts.map((run, i) => {
            const line = `M${run.map(at).join('L')}`;
            const next = parts[i + 1]?.[0];
            return (
              <g key={run[0]!.sessionId}>
                {run.length > 1 && (
                  <>
                    <path fill={`url(#${fill})`} d={`${line}V${BOTTOM}H${x(run[0]!.date).toFixed(1)}Z`} />
                    <path className="line" d={line} />
                  </>
                )}
                {next && <path className="break" d={`M${at(run.at(-1)!)}L${at(next)}`} />}
              </g>
            );
          })}
          <circle className="now" cx={x(last.date)} cy={y(last.value)} r="5" />
        </svg>
      )}
    </div>
  );
}
