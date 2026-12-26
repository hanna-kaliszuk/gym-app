import { useState } from 'react';
import { plural } from '../domain/numbers';
import { linear, niceTicks } from './scale';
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
 * Workouts per week (one series → one color). The current week carries its value as a label;
 * every week's value is in the readout on tap and in the table below.
 */
export function WeekBars({ weeks, height = 120 }: { weeks: { weekStart: Date; count: number }[]; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const pad = { top: 18, bottom: 22, left: 24, right: 4 };
  const w = Math.max(width, 200);
  // Whole-number count axis (0, 1, 2… or 0, 2, 4…): counts are never fractional.
  const ticks = niceTicks(0, Math.max(1, ...weeks.map((wk) => wk.count)), 4).filter(Number.isInteger);
  const max = ticks[ticks.length - 1]!;
  const slot = (w - pad.left - pad.right) / weeks.length;
  const barW = Math.min(24, slot * 0.6);
  const y = linear(0, max, height - pad.bottom, pad.top);
  const base = height - pad.bottom;

  return (
    <div className="chart" ref={ref}>
      {width > 0 && (
        <svg width={w} height={height} role="img" aria-label={`Treningi w ostatnich ${weeks.length} tygodniach`}>
          {ticks.map((t) => (
            <g key={t}>
              <line className="grid" x1={pad.left} x2={w - pad.right} y1={y(t)} y2={y(t)} />
              <text className="axis" x={pad.left - 6} y={y(t)} dy="0.32em" textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {weeks.map((wk, i) => {
            const cx = pad.left + slot * i + slot / 2;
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
                {(i === 0 || current) && (
                  <text className="axis" x={cx} y={height - 6} textAnchor="middle">
                    {current ? 'ten tydz.' : DATE.format(wk.weekStart)}
                  </text>
                )}
                <rect
                  className="hit"
                  x={cx - slot / 2}
                  y={0}
                  width={slot}
                  height={height}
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
      <details className="table-view">
        <summary>Tabela</summary>
        <table>
          <thead>
            <tr>
              <th>Tydzień od</th>
              <th>Treningi</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((wk) => (
              <tr key={wk.weekStart.getTime()}>
                <td>{DATE.format(wk.weekStart)}</td>
                <td>{wk.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
