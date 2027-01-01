import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { formatNumber, type Exercise, type ExerciseChartPoint } from '../../core';
import { formatSets, SHORT_DATE } from '../format';
import { useSize, useTouchedPoint } from '../hooks';
import { fitting, overLine } from './overLine';
import { linear, nearestIndex, roomyTicks } from './scale';
import { T } from '../texts';

const TOP = 8;
/** Under the chart: the names of the months. */
const NAMES = 22;

const MONTH = new Intl.DateTimeFormat(T.locale, { month: 'short' });
const DAY = new Intl.DateTimeFormat(T.locale, { day: 'numeric', month: 'short' });
/** A shorter period than this has the dates of Mondays instead of the names of months. */
const FEW_DAYS = 45;
/** Dots closer to each other than this only blur the line. */
const DOT_ROOM = 12;
/** More sets than this go to the next column of the bubble, so that it stays on the screen. */
const IN_COLUMN = 8;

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
 * dashed line without the fill. A touch (or the arrow keys) chooses a workout: a bubble over the line
 * shows its day and its sets. The same workout again, or a tap elsewhere, hides it. `full` = the large
 * chart: every workout has a dot when there is room, the one with the record a diamond.
 */
export function SmallChart({
  type,
  points,
  start,
  whole,
  full = false,
  best: bestSet,
}: {
  type: Exercise['type'];
  points: ExerciseChartPoint[];
  start: Date;
  whole: boolean;
  full?: boolean;
  /** The set with the record. */
  best?: { id: string; sessionId: string } | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { width, height } = useSize(ref);
  const fill = useId();
  const bottom = height - NAMES;
  const now = Date.now();
  const values = points.map((p) => p.value);
  const ticks = roomyTicks(Math.min(...values), Math.max(...values), whole, full);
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
  const last = points.length - 1;
  const near = (e: PointerEvent) => nearestIndex(points.map((p) => x(p.date)), e.clientX - e.currentTarget.getBoundingClientRect().left);
  const { chosen, handlers } = useTouchedPoint(ref, near, last);
  const shown = chosen === null ? null : (points[chosen] ?? null);
  const dots = full && !long && right / points.length >= DOT_ROOM;
  // A workout between two breaks has no line of its own.
  const alone = new Set(parts.filter((run) => run.length === 1).map((run) => run[0]!.sessionId));
  const best = points.find((p) => p.sessionId === bestSet?.sessionId);

  const sets = shown?.lines.length ?? 0;
  const rows = 1 + Math.ceil(sets / Math.ceil(sets / IN_COLUMN)); // the first one for the day
  // As wide and as high as its texts, measured before it is seen.
  const bubble = useRef<HTMLParagraphElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = bubble.current;
    if (el && (el.offsetWidth !== size.width || el.offsetHeight !== size.height)) setSize({ width: el.offsetWidth, height: el.offsetHeight });
  });
  // Three columns with the wide letters of some systems: smaller, never out of the screen.
  const scale = fitting(size.width, width);
  const drawn = { width: size.width * scale, height: size.height * scale };
  const place =
    shown &&
    overLine(
      { x: x(shown.date), y: y(shown.value) },
      points.map((p) => ({ x: x(p.date), y: y(p.value) })),
      drawn,
      width,
    );

  return (
    <div className="small-chart" ref={ref}>
      {width > 0 && (
        <>
          <svg width={width} height={height} aria-hidden="true">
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
            {shown && place && <path className="chosen" d={`M${x(shown.date)} ${place.y + drawn.height}V${bottom}`} />}
            {points.map(
              (p, i) =>
                p !== best &&
                (dots || alone.has(p.sessionId) || i === last) && <circle key={p.sessionId} className="dot" cx={x(p.date)} cy={y(p.value)} r={dots || i !== last ? 3.5 : 5} />,
            )}
            {shown && shown !== best && <circle className="dot now" cx={x(shown.date)} cy={y(shown.value)} r="7" />}
            {best && <path className="best-mark" d={diamond(x(best.date), y(best.value), best === shown ? 9 : 7.5)} />}
          </svg>
          <div className="hit" role="img" tabIndex={0} aria-label={T.progress.chartArrows} {...handlers} />
          <div role="status">
            {shown && place && (
              <p
                className="set-bubble"
                ref={bubble}
                style={{ left: place.x, top: place.y, gridTemplateRows: `repeat(${rows}, auto)`, transform: scale < 1 ? `scale(${scale})` : undefined }}
              >
                <span className="date">{SHORT_DATE.format(shown.date)}</span>
                {shown.lines.map((sets) => (
                  <span key={sets[0]!.id}>
                    {formatSets(type, sets)}
                    {sets.some((set) => set.id === bestSet?.id) && <RecordMark />}
                  </span>
                ))}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
