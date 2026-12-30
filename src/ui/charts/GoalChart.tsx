import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { formatNumber, type BodyGoalView } from '../../core';
import { dateOf, SHORT_DATE } from '../format';
import { useSize } from '../hooks';
import { BUBBLE, bubblePlace, goalTicks, timeMarks, type Spot } from './goalScale';
import { linear, nearestIndex } from './scale';

const LEFT = 16;
/** Under the lowest line: the names of the months. */
const NAMES = 48;
/** The height the places below were drawn for; in a lower card the target comes closer to the top. */
const FULL = 406;
const RINGS = [22, 16, 10.5, 4];
/** Around the target a tap means the target. */
const TARGET_TAP = 30;

interface Point extends Spot {
  value: number;
  date: string | null;
}

/**
 * The way to the goal: the measured part as a line with a fill, dots to the target, and the target at
 * its date and value. A touch shows the nearest measurement in a bubble, a finger moved sideways goes
 * through them. Takes the whole card; its height comes from the styles.
 */
export function GoalChart({ view, unit, label }: { view: BodyGoalView; unit: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { width, height } = useSize(ref);
  const id = useId();
  const [chosen, setChosen] = useState<number | null>(null);

  // A tap anywhere else hides the bubble.
  useEffect(() => {
    if (chosen === null) return;
    const away = (e: Event) => !ref.current?.contains(e.target as Node) && setChosen(null);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [chosen]);

  const { start, target, reached, late, endDate } = view;
  const up = target > start;
  const bottom = height - NAMES;
  const lower = FULL - height;
  // Room for the percent on the left, and for the value of the target over it.
  const high = up ? Math.max(100, 138 - lower / 2) : Math.max(112, 134 - lower / 2);
  const low = up ? bottom : bottom - 36;

  const values = [start, target, ...view.points.map((p) => p.value)];
  const [min, max] = [Math.min(...values), Math.max(...values)];
  const y = linear(min, max, low, high);
  const ticks = goalTicks(min, max, target, low - high).filter((t) => t === start || Math.abs(y(t) - y(start)) >= 16);
  const scale = ticks.includes(start) ? ticks : [...ticks, start];
  const right = width - LEFT;
  const gridEnd = right - 4 - Math.max(26, ...scale.map((t) => 7.5 * formatNumber(t).length));
  const end = gridEnd - RINGS[0]!;

  // Without an end date the target stands at the right, and the days up to now take two thirds.
  const today = endDate ? end : LEFT + ((end - LEFT) * 2) / 3;
  const time = linear(dateOf(view.from).getTime(), dateOf(view.to).getTime(), LEFT, today);
  const x = (date: string) => time(dateOf(date).getTime());
  const line: Point[] = view.points.map((p) => ({ ...p, x: x(p.date), y: y(p.value) }));
  const goal: Point = { x: endDate ? x(endDate) : end, y: y(target), value: target, date: endDate };
  const all = [...line, goal];
  const GOAL = line.length;
  const now: Spot = line.at(-1) ?? { x: LEFT, y: y(start) };
  const marks = timeMarks(dateOf(view.from), dateOf(view.to), today - LEFT);

  const path = `M${line.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`;
  const highest = Math.min(y(start), ...line.map((p) => p.y));
  const lowest = Math.max(y(start), ...line.map((p) => p.y));
  // From the edge of the dot to the edge of the target.
  const far = Math.hypot(goal.x - now.x, goal.y - now.y);
  const between = (px: number) => `${(now.x + ((goal.x - now.x) * px) / far).toFixed(1)} ${(now.y + ((goal.y - now.y) * px) / far).toFixed(1)}`;
  // Going down, the dots come from the side of its value.
  const gap = up ? 36 : 58;
  const way = !late && goal.x > now.x && far > gap + 24 ? `M${between(16)}L${between(far - gap)}` : null;

  const near = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    if (Math.hypot(px - goal.x, py - goal.y) < TARGET_TAP) return GOAL;
    // A target among the measurements (its date has passed) has only the place around it.
    return nearestIndex((goal.x > now.x ? all : line.length > 0 ? line : all).map((p) => p.x), px);
  };
  const onDown = (e: PointerEvent) => {
    const i = near(e);
    setChosen(i === chosen ? null : i);
  };
  const onMove = (e: PointerEvent) => {
    if (chosen !== null && (e.pointerType !== 'mouse' || e.buttons > 0)) setChosen(near(e));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') setChosen(Math.max(0, (chosen ?? GOAL) - 1));
    else if (e.key === 'ArrowRight') setChosen(Math.min(GOAL, (chosen ?? GOAL - 1) + 1));
    else if (e.key === 'Escape') setChosen(null);
    else return;
    e.preventDefault();
  };

  // A measurement may be gone since it was chosen.
  const at = chosen === null ? null : Math.min(chosen, GOAL);
  const shown = at === null ? null : all[at]!;
  const isGoal = at === GOAL;
  let bubble: Spot | null = null;
  let stem: CSSProperties = {};
  if (shown && isGoal) {
    bubble = { x: Math.min(Math.max(shown.x - BUBBLE.width / 2, 10), width - BUBBLE.width - 10), y: Math.max(6, shown.y - RINGS[0]! - 16 - BUBBLE.height) };
    stem = { top: bubble.y + BUBBLE.height, height: Math.max(0, shown.y - RINGS[0]! - bubble.y - BUBBLE.height) };
  } else if (shown) {
    bubble = bubblePlace(shown, line, { width, bottom, under: !up });
    const top = bubble.y > shown.y ? shown.y : bubble.y + BUBBLE.height;
    stem = { top, height: bottom - top };
  }

  return (
    <div className="goal-chart" ref={ref}>
      {width > 0 && (
        <>
          <svg width={width} height={height} aria-hidden="true">
            <defs>
              <linearGradient id={`${id}fill`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={highest} y2={Math.max(lowest, highest + 1)}>
                <stop offset="0" stopColor="var(--level)" stopOpacity={up ? 0.5 : 0.12} />
                <stop offset="1" stopColor="var(--level)" stopOpacity={up ? 0.1 : 0.5} />
              </linearGradient>
              <filter id={`${id}shadow`} x="-40%" y="-40%" width="180%" height="190%">
                <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#28140a" floodOpacity="0.28" />
              </filter>
            </defs>
            <path className="grid" d={`M${LEFT} ${bottom}H${gridEnd}`} />
            {scale.map((t) => (
              <g key={t}>
                <path className={t === start ? 'grid base' : 'grid'} d={`M${LEFT} ${y(t).toFixed(1)}H${gridEnd}`} />
                <text x={right} y={y(t) + 4.5} textAnchor="end">
                  {formatNumber(t)}
                </text>
              </g>
            ))}
            {marks.map((m) => {
              const place = m.first ? LEFT : time(m.date.getTime());
              return (
                <g key={m.date.getTime()}>
                  <path className="grid base" d={`M${place.toFixed(1)} ${bottom}v5`} />
                  <text x={place} y={height - 19} textAnchor={m.first ? 'start' : 'middle'}>
                    {m.text}
                  </text>
                </g>
              );
            })}
            {line.length > 1 && <path className="fill" d={`${path}V${y(start)}H${line[0]!.x}Z`} fill={`url(#${id}fill)`} />}
            {way && <path className="way" d={way} />}
            {line.length > 1 && <path className="line" pathLength="1" d={path} />}
            <circle className="now" cx={now.x} cy={now.y} r="9" />
            <g className="target" filter={`url(#${id}shadow)`}>
              {RINGS.map((r, i) => (
                <circle key={r} className={i % 2 === 0 ? 'ring' : 'gap'} cx={goal.x} cy={goal.y} r={r} />
              ))}
            </g>
            {reached && (
              <g className="arrow" transform={`translate(${goal.x} ${goal.y})`}>
                <path className="edge" d="M0 0L-27 -27" />
                <path d="M0 0L-27 -27M-20 -20v-9M-20 -20h-9M-26 -26v-8M-26 -26h-8" />
              </g>
            )}
          </svg>
          {!isGoal && (
            // The arrow comes from above, so the value goes over it.
            <b className="target-value" aria-hidden="true" style={{ left: goal.x, top: goal.y - (reached ? 68 : 52) }}>
              {formatNumber(target)}
              <span>{unit}</span>
            </b>
          )}
          <div className="hit" role="img" tabIndex={0} aria-label={label} onPointerDown={onDown} onPointerMove={onMove} onKeyDown={onKey} />
          {shown && bubble && (
            <>
              <div className="stem" style={{ left: shown.x - 1, ...stem }} />
              {!isGoal && <div className="picked" style={{ left: shown.x - 9, top: shown.y - 9 }} />}
            </>
          )}
          <div role="status">
            {shown && bubble && (
              <p className="bubble" style={{ left: bubble.x, top: bubble.y, width: BUBBLE.width, height: BUBBLE.height }}>
                <b>
                  {formatNumber(shown.value)}
                  <span>{unit}</span>
                </b>{' '}
                <span>{shown.date ? SHORT_DATE.format(dateOf(shown.date)) : 'bez daty'}</span>
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
