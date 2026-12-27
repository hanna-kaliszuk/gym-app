import { useState } from 'react';
import { plural } from '../../core';
import { linear } from './scale';
import { useWidth } from './LineChart';

const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'numeric' });

/** Column with a 4px rounded top, square at the baseline (dataviz mark spec). */
function columnPath(x: number, w: number, top: number, base: number): string {
  const h = base - top;
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z`;
}

/**
 * Workouts per week, small: bars against a dashed line of the weekly goal. Tapping a week shows
 * its number and date; the current one is written above the chart.
 */
export function WeekBars({
  weeks,
  goal,
  height = 72,
}: {
  weeks: { weekStart: Date; count: number }[];
  /** Workouts planned for a week; 0 = no goal, no line. */
  goal: number;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const last = weeks.length - 1;
  const pad = { top: 18, bottom: 20, left: goal > 0 ? 28 : 0 };
  const w = Math.max(width, 200);
  const slot = (w - pad.left) / weeks.length;
  const barW = Math.min(24, slot * 0.6);
  const base = height - pad.bottom;
  // Never less than the goal: one workout must not look like a full week.
  const y = linear(0, Math.max(1, goal, ...weeks.map((wk) => wk.count)), base, pad.top);
  /** The label at the axis under week `i` would touch the one of the tapped week. */
  const covered = (i: number) => active !== null && active !== i && Math.abs(active - i) < 3;

  return (
    <div className="chart" ref={ref}>
      {width > 0 && (
        <svg width={w} height={height} role="group" aria-label={`Treningi w ostatnich ${weeks.length} tygodniach${goal > 0 ? `, cel: ${goal}` : ''}`}>
          <line className="grid" x1={pad.left} x2={w} y1={base} y2={base} />
          {weeks.map((wk, i) => {
            const cx = pad.left + slot * i + slot / 2;
            return (
              <g key={wk.weekStart.getTime()}>
                {wk.count > 0 && (
                  <path className={`bar ${active === i ? 'on' : ''}`} d={columnPath(cx - barW / 2, barW, y(wk.count), base)} />
                )}
                {active === i && (
                  <text className="end-label" x={cx} y={y(wk.count) - 6} textAnchor="middle">
                    {wk.count}
                  </text>
                )}
                {active === i && i !== last && (
                  <text className="axis" x={i === 0 ? pad.left : cx} y={height - 5} textAnchor={i === 0 ? 'start' : 'middle'}>
                    od {DATE.format(wk.weekStart)}
                  </text>
                )}
              </g>
            );
          })}
          {active !== 0 && !covered(0) && (
            <text className="axis" x={pad.left} y={height - 5}>
              {last} tyg. temu
            </text>
          )}
          {!covered(last) && (
            <text className="axis" x={w} y={height - 5} textAnchor="end">
              teraz
            </text>
          )}
          {goal > 0 && (
            <>
              <line className="goal-line" x1={pad.left} x2={w} y1={y(goal)} y2={y(goal)} />
              <text className="axis" x={0} y={y(goal)} dy="0.32em">
                cel
              </text>
            </>
          )}
          {/* On top, so that the whole column of a week can be tapped. */}
          {weeks.map((wk, i) => (
            <rect
              key={wk.weekStart.getTime()}
              className="hit"
              x={pad.left + slot * i}
              y={0}
              width={slot}
              height={height}
              role="img"
              tabIndex={0}
              aria-label={`Tydzień od ${DATE.format(wk.weekStart)}: ${wk.count} ${plural(wk.count, 'trening', 'treningi', 'treningów')}`}
              onPointerDown={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            />
          ))}
        </svg>
      )}
    </div>
  );
}
