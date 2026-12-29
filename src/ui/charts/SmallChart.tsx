import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatNumber, type ExerciseChartPoint } from '../../core';
import { linear, nearestIndex, roomyTicks } from './scale';

const TOP = 6;
/** Under the chart: the names of the months. */
const NAMES = 22;

const MONTH = new Intl.DateTimeFormat('pl-PL', { month: 'short' });
const DAY = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
/** A shorter period than this has the dates of Mondays instead of the names of months. */
const FEW_DAYS = 45;

/** The first day of every month between two moments. */
function monthStarts(from: Date, to: number): Date[] {
  const list: Date[] = [];
  for (let m = new Date(from.getFullYear(), from.getMonth() + (from.getDate() > 1 ? 1 : 0), 1); m.getTime() <= to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1))
    list.push(m);
  return list;
}

/** Every Monday between two moments. */
function mondays(from: Date, to: number): Date[] {
  const list: Date[] = [];
  const first = new Date(from.getFullYear(), from.getMonth(), from.getDate() + ((8 - from.getDay()) % 7));
  for (let d = first; d.getTime() <= to; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)) list.push(d);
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
 * a dot. A break is a dashed line without the fill. Without `pick` it is only to look at; with it,
 * a tap (or the arrow keys) chooses a point. What the chart says is always written next to it.
 */
export function SmallChart({
  points,
  start,
  whole,
  height: given,
  pick,
}: {
  points: ExerciseChartPoint[];
  start: Date;
  whole: boolean;
  /** Without it the height comes from the styles. */
  height?: number;
  pick?: { label: string; chosen: number | null; onChoose: (index: number | null) => void };
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ width: Math.round(el.clientWidth), height: el.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);
  const fill = useId();
  const bottom = height - NAMES;
  const now = Date.now();
  const values = points.map((p) => p.value);
  const ticks = roomyTicks(Math.min(...values), Math.max(...values), whole);
  const labels = ticks.map((t) => formatNumber(t));
  // In a low chart only every other line has its number.
  const crowded = (bottom - TOP) / (ticks.length - 1) < 14;
  // Room for the longest number; most have two digits.
  const left = Math.max(26, 12 + 7 * Math.max(...labels.map((l) => l.length)));
  // The last dot stays whole at the edge.
  const x = linear(start.getTime(), now, left, width - 6);
  const y = linear(ticks[0]!, ticks.at(-1)!, bottom, TOP);
  const at = (p: ExerciseChartPoint) => `${x(p.date).toFixed(1)} ${y(p.value).toFixed(1)}`;

  const byWeek = now - start.getTime() < FEW_DAYS * 86_400_000;
  const months = monthStarts(start, now);
  const names = byWeek
    ? mondays(start, now).map((d) => ({ time: d.getTime(), text: DAY.format(d), at: Math.min(x(d.getTime()), width - 36) }))
    : months
        .filter((_, i) => months.length <= 7 || i % 2 === 0)
        .map((d) => ({ time: d.getTime(), text: MONTH.format(d), at: x(d.getTime()) }))
        .filter((n) => n.at + 20 <= width);
  const parts = runs(points);
  const chosen = pick?.chosen ?? null;
  const dot = points[chosen ?? points.length - 1]!;

  // A tap anywhere else goes back to the last workout.
  const onChoose = pick?.onChoose;
  useEffect(() => {
    if (chosen === null || !onChoose) return;
    const away = (e: Event) => !ref.current?.contains(e.target as Node) && onChoose(null);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [chosen, onChoose, ref]);
  const onPointer = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onChoose?.(nearestIndex(points.map((p) => x(p.date)), e.clientX - box.left));
  };
  const onKey = (e: KeyboardEvent) => {
    const end = points.length - 1;
    if (e.key === 'ArrowLeft') onChoose?.(Math.max(0, (chosen ?? end) - 1));
    else if (e.key === 'ArrowRight') onChoose?.(Math.min(end, (chosen ?? end) + 1));
    else if (e.key === 'Escape') onChoose?.(null);
    else return;
    e.preventDefault();
  };

  return (
    <div className="small-chart" ref={ref} style={{ height: given }}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden={pick ? undefined : true}>
          <defs>
            <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--chart)" stopOpacity="0.2" />
              <stop offset="1" stopColor="var(--chart)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((t, i) => (
            <g key={t}>
              <path className="grid" d={`M${left} ${y(t)}H${width}`} />
              {(!crowded || i % 2 === 0) && (
                <text x="0" y={y(t) + 4}>
                  {labels[i]}
                </text>
              )}
            </g>
          ))}
          {names.map((n) => (
            <text key={n.time} x={n.at} y={height - 2}>
              {n.text}
            </text>
          ))}
          {parts.map((run, i) => {
            const line = `M${run.map(at).join('L')}`;
            const next = parts[i + 1]?.[0];
            return (
              <g key={run[0]!.sessionId}>
                {run.length > 1 && (
                  <>
                    <path fill={`url(#${fill})`} d={`${line}V${bottom}H${x(run[0]!.date).toFixed(1)}Z`} />
                    <path className="line" d={line} />
                  </>
                )}
                {next && <path className="break" d={`M${at(run.at(-1)!)}L${at(next)}`} />}
              </g>
            );
          })}
          {chosen !== null && <path className="chosen" d={`M${x(dot.date)} 0V${bottom}`} />}
          <circle className="now" cx={x(dot.date)} cy={y(dot.value)} r={chosen === null ? 5 : 6} />
          {pick && (
            <rect
              className="hit"
              width={width}
              height={height}
              tabIndex={0}
              role="img"
              aria-label={pick.label}
              onPointerDown={onPointer}
              onPointerMove={(e) => (e.pointerType !== 'mouse' || e.buttons > 0) && onPointer(e)}
              onKeyDown={onKey}
            />
          )}
        </svg>
      )}
    </div>
  );
}
