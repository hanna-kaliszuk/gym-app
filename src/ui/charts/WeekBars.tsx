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
 * Workouts per week, small: no scale, the current week carries its number and any other week shows
 * its own when tapped.
 */
export function WeekBars({ weeks, height = 76 }: { weeks: { weekStart: Date; count: number }[]; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const pad = { top: 18, bottom: 20 };
  const w = Math.max(width, 200);
  const slot = w / weeks.length;
  const barW = Math.min(24, slot * 0.6);
  const base = height - pad.bottom;
  const y = linear(0, Math.max(1, ...weeks.map((wk) => wk.count)), base, pad.top);

  return (
    <div className="chart" ref={ref}>
      {width > 0 && (
        <svg width={w} height={height} role="group" aria-label={`Treningi w ostatnich ${weeks.length} tygodniach`}>
          <line className="grid" x1={0} x2={w} y1={base} y2={base} />
          {weeks.map((wk, i) => {
            const cx = slot * i + slot / 2;
            const current = i === weeks.length - 1;
            return (
              <g key={wk.weekStart.getTime()}>
                {wk.count > 0 && (
                  <path className={`bar ${active === i ? 'on' : ''}`} d={columnPath(cx - barW / 2, barW, y(wk.count), base)} />
                )}
                {(current || active === i) && (
                  <text className="end-label" x={cx} y={y(wk.count) - 6} textAnchor="middle">
                    {wk.count}
                  </text>
                )}
                {(i === 0 || current || active === i) && (
                  <text className="axis" x={cx} y={height - 5} textAnchor="middle">
                    {current ? 'teraz' : DATE.format(wk.weekStart)}
                  </text>
                )}
                <rect
                  className="hit"
                  x={cx - slot / 2}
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
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
