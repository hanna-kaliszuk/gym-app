import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatNumber, type ExerciseChartPoint } from '../../core';
import { linear, nearestIndex, roomyTicks } from './scale';

const TOP = 8;
/** Under the chart: the names of the months. */
const NAMES = 22;

const MONTH = new Intl.DateTimeFormat('pl-PL', { month: 'short' });
const DAY = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
/** A shorter period than this has the dates of Mondays instead of the names of months. */
const FEW_DAYS = 45;
/** Dots closer to each other than this only blur the line. */
const DOT_ROOM = 12;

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

const diamond = (x: number, y: number, r: number) => `M${x} ${y - r}l${r} ${r}l${-r} ${r}l${-r} ${-r}Z`;

/** The mark of the record, on the chart and next to its name. */
export function RecordMark() {
  return (
    <svg className="record-mark" width="13" height="13" viewBox="0 0 13 13" aria-hidden="true">
      <path d="M6.5 .5l6 6l-6 6l-6-6Z" />
    </svg>
  );
}

/**
 * A line with a pale fill, a scale of values on the right and the names of the months. A break is a
 * dashed line without the fill. Without `pick` it is only to look at, with a dot at the last point;
 * with it, every workout has a dot when there is room, the one with the record a diamond, and a tap
 * (or the arrow keys) chooses one. What the chart says is always written next to it.
 */
export function SmallChart({
  points,
  start,
  whole,
  height: given,
  pick,
  record,
}: {
  points: ExerciseChartPoint[];
  start: Date;
  whole: boolean;
  /** Without it the height comes from the styles. */
  height?: number;
  pick?: { label: string; chosen: number | null; onChoose: (index: number | null) => void };
  /** Id of the workout with the record. */
  record?: string;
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
  const ticks = roomyTicks(Math.min(...values), Math.max(...values), whole, !!pick);
  const labels = ticks.map((t) => formatNumber(t));
  // In a low chart only every other line has its number.
  const crowded = (bottom - TOP) / (ticks.length - 1) < 14;
  // Room for the longest number; most have two digits.
  const right = width - Math.max(26, 12 + 7 * Math.max(...labels.map((l) => l.length)));
  // The first and the last dot stay whole at the edges.
  const x = linear(start.getTime(), now, 4, right - 6);
  const y = linear(ticks[0]!, ticks.at(-1)!, bottom, TOP);
  const at = (p: ExerciseChartPoint) => `${x(p.date).toFixed(1)} ${y(p.value).toFixed(1)}`;

  const byWeek = now - start.getTime() < FEW_DAYS * 86_400_000;
  const months = monthStarts(start, now);
  const marks = byWeek ? mondays(start, now) : months;
  const long = !byWeek && months.length > 7;
  const names = byWeek
    ? marks.map((d) => ({ time: d.getTime(), text: DAY.format(d), at: Math.min(x(d.getTime()) + 5, width - 36) }))
    : marks
        .filter((_, i) => !long || i % 2 === 0)
        .map((d) => ({ time: d.getTime(), text: MONTH.format(d), at: x(d.getTime()) + (long ? 0 : 5) }))
        .filter((n) => n.at + 20 <= width);
  const parts = runs(points);
  const chosen = pick?.chosen ?? null;
  const last = points.length - 1;
  const dot = points[chosen ?? last]!;
  const dots = !!pick && !long && right / points.length >= DOT_ROOM;
  // A workout between two breaks has no line of its own.
  const alone = new Set(parts.filter((run) => run.length === 1).map((run) => run[0]!.sessionId));
  const best = points.find((p) => p.sessionId === record);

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
              <stop offset="0" stopColor="var(--chart)" stopOpacity="0.14" />
              <stop offset="1" stopColor="var(--chart)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((t, i) => (
            <g key={t}>
              <path className={i === 0 ? 'grid base' : 'grid'} d={`M0 ${y(t)}H${right}`} />
              {(!crowded || i % 2 === 0) && (
                <text x={width} y={y(t) + 4} textAnchor="end">
                  {labels[i]}
                </text>
              )}
            </g>
          ))}
          {marks.map((d) => (
            <path key={d.getTime()} className="tick" d={`M${x(d.getTime()).toFixed(1)} ${bottom}v5`} />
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
          {points.map(
            (p, i) =>
              p !== best &&
              (dots || alone.has(p.sessionId) || i === last) && <circle key={p.sessionId} className="dot" cx={x(p.date)} cy={y(p.value)} r={dots || i !== last ? 3.5 : 5} />,
          )}
          {chosen !== null && dot !== best && <circle className="dot now" cx={x(dot.date)} cy={y(dot.value)} r="7" />}
          {best && <path className="best-mark" d={diamond(x(best.date), y(best.value), best === dot && chosen !== null ? 9 : 7.5)} />}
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
