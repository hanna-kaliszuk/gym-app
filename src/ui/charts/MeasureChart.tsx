import { useId, useRef, type PointerEvent } from 'react';
import { formatNumber, type DayValue } from '../../core';
import { dateOf, SHORT_DATE } from '../format';
import { useSize, useTouchedPoint } from '../hooks';
import { freePlace, SMALL_BUBBLE } from './freePlace';
import { timeMarks } from './goalScale';
import { linear, nearestIndex, roomyTicks } from './scale';

const LEFT = 12;
const TOP = 12;
/** Under the lowest line: the names of the months. */
const NAMES = 36;

/** One measurement until the day that is shown. A touch works as on the chart of the goal. At least two points. */
export function MeasureChart({ points, unit, label }: { points: DayValue[]; unit: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { width, height } = useSize(ref);
  const fill = useId();
  const bottom = height - NAMES;

  const values = points.map((p) => p.value);
  const ticks = roomyTicks(Math.min(...values), Math.max(...values), false, true);
  const labels = ticks.length > 3 ? [ticks[0]!, ticks.at(-1)!] : ticks;
  const right = width - LEFT;
  const end = right - 10 - Math.max(24, ...labels.map((t) => 7.5 * formatNumber(t).length));
  const [first, last] = [dateOf(points[0]!.date), dateOf(points.at(-1)!.date)];
  const time = linear(first.getTime(), last.getTime(), LEFT, end - 6);
  const y = linear(ticks[0]!, ticks.at(-1)!, bottom, TOP);
  const line = points.map((p) => ({ ...p, x: time(dateOf(p.date).getTime()), y: y(p.value) }));
  const now = line.at(-1)!;
  const path = `M${line.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`;

  const near = (e: PointerEvent) => nearestIndex(line.map((p) => p.x), e.clientX - e.currentTarget.getBoundingClientRect().left);
  const { chosen, handlers } = useTouchedPoint(ref, near, line.length - 1);
  const shown = chosen === null ? null : (line[chosen] ?? null);
  const bubble = shown && freePlace(shown, line, { width, height: height - 6, right: end, bottom });

  return (
    <div className="measure-chart" ref={ref}>
      {width > 0 && (
        <>
          <svg width={width} height={height} aria-hidden="true">
            <defs>
              <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--text)" stopOpacity="0.22" />
                <stop offset="1" stopColor="var(--text)" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {labels.map((t, i) => (
              <g key={t}>
                <path className={i === 0 ? 'grid base' : 'grid'} d={`M${LEFT} ${y(t).toFixed(1)}H${end}`} />
                <text x={right} y={y(t) + (i === 0 ? 0 : 4.5)} textAnchor="end">
                  {formatNumber(t)}
                </text>
              </g>
            ))}
            {timeMarks(first, last, end - LEFT).map((m) => {
              const place = time(m.date.getTime());
              const atEdge = place < LEFT + 30;
              return (
                <text key={m.date.getTime()} x={atEdge ? LEFT : place} y={bottom + 20} textAnchor={atEdge ? 'start' : 'middle'}>
                  {m.text}
                </text>
              );
            })}
            <path className="fill" d={`${path}V${bottom}H${LEFT}Z`} fill={`url(#${fill})`} />
            <path className="line" pathLength="1" d={path} />
            <circle className="now" cx={now.x} cy={now.y} r="6" />
          </svg>
          <div className="hit" role="img" tabIndex={0} aria-label={label} {...handlers} />
          {shown && (
            <>
              <div className="stem" style={{ left: shown.x - 1, top: shown.y, height: bottom - shown.y }} />
              <div className="picked" style={{ left: shown.x - 8, top: shown.y - 8 }} />
            </>
          )}
          <div role="status">
            {shown && bubble && (
              <p className="bubble" style={{ left: bubble.x, top: bubble.y, ...SMALL_BUBBLE }}>
                <b>
                  {formatNumber(shown.value)}
                  <span>{unit}</span>
                </b>{' '}
                <span>{SHORT_DATE.format(dateOf(shown.date))}</span>
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
