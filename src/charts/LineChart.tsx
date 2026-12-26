import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatNumber } from '../domain/numbers';
import { linear, nearestIndex, niceTicks } from './scale';

export interface LinePoint {
  id: string;
  /** Timestamp (ms). */
  x: number;
  y: number;
  /** Marked with a diamond (shape, not color) and "rekord" in the readout. */
  record?: boolean;
}

const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
const DATE_LONG = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e!.contentRect.width)));
    ro.observe(el);
    setW(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/**
 * Single-series line chart (dataviz spec): one color, 2px line, ringed dots, hairline grid,
 * selective label (last value), crosshair readout on touch/hover/keyboard. The values are
 * also listed below every chart in the app (table view), so the readout never gates.
 */
export function LineChart({
  points,
  unit,
  title,
  height = 180,
}: {
  points: LinePoint[];
  unit: string;
  title: string;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const sorted = [...points].sort((a, b) => a.x - b.x);

  if (sorted.length === 0) return null;
  const pad = { top: 16, right: 40, bottom: 26, left: 40 };
  const w = Math.max(width, 200);
  const ys = sorted.map((p) => p.y);
  const ticks = niceTicks(Math.min(...ys), Math.max(...ys), 4);
  const x = linear(sorted[0]!.x, sorted[sorted.length - 1]!.x, pad.left, w - pad.right);
  const y = linear(ticks[0]!, ticks[ticks.length - 1]!, height - pad.bottom, pad.top);
  const px = sorted.map((p) => x(p.x));
  const path = sorted.map((p, i) => `${i ? 'L' : 'M'}${px[i]!.toFixed(1)},${y(p.y).toFixed(1)}`).join('');
  const last = sorted[sorted.length - 1]!;
  const fmt = (v: number) => `${formatNumber(v)}${unit ? ` ${unit}` : ''}`;
  const a = active === null ? null : sorted[active]!;

  const pick = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setActive(nearestIndex(px, e.clientX - box.left + pad.left));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') setActive((i) => Math.min(sorted.length - 1, (i ?? -1) + 1));
    else if (e.key === 'ArrowLeft') setActive((i) => Math.max(0, (i ?? sorted.length) - 1));
    else if (e.key === 'Escape') setActive(null);
    else return;
    e.preventDefault();
  };

  return (
    <div className="chart" ref={ref}>
      {width > 0 && (
        <svg width={w} height={height} role="img" aria-label={`${title}: ostatnio ${fmt(last.y)}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line className="grid" x1={pad.left} x2={w - pad.right} y1={y(t)} y2={y(t)} />
              <text className="axis" x={pad.left - 6} y={y(t)} dy="0.32em" textAnchor="end">
                {formatNumber(t)}
              </text>
            </g>
          ))}
          <text className="axis" x={px[0]} y={height - 6} textAnchor={sorted.length > 1 ? 'start' : 'middle'}>
            {DATE.format(sorted[0]!.x)}
          </text>
          {sorted.length > 1 && (
            <text className="axis" x={px[px.length - 1]} y={height - 6} textAnchor="end">
              {DATE.format(last.x)}
            </text>
          )}

          {sorted.length > 1 && <path className="line" d={path} />}
          {a && <line className="crosshair" x1={px[active!]} x2={px[active!]} y1={pad.top} y2={height - pad.bottom} />}
          {sorted.map((p, i) =>
            p.record ? (
              <rect
                key={p.id}
                className="dot record-dot"
                x={px[i]! - 5}
                y={y(p.y) - 5}
                width={10}
                height={10}
                transform={`rotate(45 ${px[i]} ${y(p.y)})`}
              />
            ) : (
              <circle key={p.id} className="dot" cx={px[i]} cy={y(p.y)} r={active === i ? 6 : 4} />
            ),
          )}
          <text className="end-label" x={px[px.length - 1]! + 8} y={y(last.y)} dy="0.32em">
            {formatNumber(last.y)}
          </text>

          <rect
            className="hit"
            x={pad.left - 16}
            y={0}
            width={w - pad.left - pad.right + 32}
            height={height}
            tabIndex={0}
            aria-label={`${title} — strzałki pokazują kolejne wartości`}
            onPointerDown={pick}
            onPointerMove={pick}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
            onKeyDown={onKey}
            onBlur={() => setActive(null)}
          />
        </svg>
      )}
      {a && (
        <div
          className="readout"
          style={{ left: Math.min(Math.max(px[active!]! - 70, 0), w - 140) }}
          role="status"
        >
          <strong>{fmt(a.y)}</strong>
          <span>{DATE_LONG.format(a.x)}</span>
          {a.record && <span className="record">rekord</span>}
        </div>
      )}
    </div>
  );
}
