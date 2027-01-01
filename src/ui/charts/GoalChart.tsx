import { useId, useRef, type CSSProperties, type PointerEvent } from 'react';
import { formatNumber, type BodyGoalView } from '../../core';
import { dateOf, SHORT_DATE } from '../format';
import { useSize, useTouchedPoint } from '../hooks';
import { BUBBLE, bubblePlace, clearOf, goalTicks, timeMarks, touch, type Box, type Spot } from './goalScale';
import { linear, nearestIndex } from './scale';
import { T } from '../texts';

const LEFT = 16;
/** Under the lowest line: the names of the months. */
const NAMES = 48;
/** The height the places below were drawn for; in a lower card the target comes closer to the top. */
const FULL = 406;
const RINGS = [22, 16, 10.5, 4];
/** The dots of a goal that has ended, about this far from each other. */
const DOTS = 8;
/** Around the target a tap means the target. */
const TARGET_TAP = 30;

interface Point extends Spot {
  value: number;
  date: string | null;
}

/**
 * The way to the goal: the measured part as a line with a fill, dots to the target, and the target at
 * its date and value. A touch shows the nearest measurement in a bubble, a finger moved sideways goes
 * through them. Its height comes from the styles. `ended`: a goal of the past, paler (in the styles); the dots
 * go right up to the target, so that it holds on to the line.
 */
export function GoalChart({ view, unit, label, ended = false }: { view: BodyGoalView; unit: string; label: string; ended?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { width, height } = useSize(ref);
  const id = useId();
  const { start, target, reached, endDate } = view;
  const up = target > start;
  const bottom = height - NAMES;
  const lower = FULL - height;
  // Room for the percent on the left, and for the value of the target: over it, or, going down, under it.
  const high = up ? Math.max(100, 138 - lower / 2) : Math.max(112, 134 - lower / 2);
  const low = up ? bottom : bottom - Math.max(50, 56 - lower / 20);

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
  // Up or down, the line stands on the bottom of the chart: a fill hanging from the start looked upside down.
  const highest = Math.min(...line.map((p) => p.y), bottom - 1);
  // The value of the target, always on the side away from the line. The arrow comes from above, so over it there is
  // more room; in a low card not too close to the note in the corner. A line that goes on past the target may
  // cross that place: then the other side, or beside the target.
  const wide = 10.5 * formatNumber(target).length + 31;
  const place = (y: number, x = goal.x - wide / 2): Box => ({ x, y, width: wide, height: 24 });
  const over = place(reached ? Math.min(goal.y - 60, Math.max(goal.y - 68, 46)) : goal.y - 52);
  const under = place(goal.y + 25);
  const beside = goal.x - RINGS[0]! - 6 - wide;
  const value = clearOf(line, [up ? over : under, up ? under : over, place(goal.y - 10, beside), place(goal.y + 6, beside)]);
  const rings: Box = { x: goal.x - 24, y: goal.y - 24, width: 48, height: 48 };
  // From the edge of the dot to the edge of the target.
  const far = Math.hypot(goal.x - now.x, goal.y - now.y);
  const between = (px: number) => `${(now.x + ((goal.x - now.x) * px) / far).toFixed(1)} ${(now.y + ((goal.y - now.y) * px) / far).toFixed(1)}`;
  const gap = up ? 36 : 55;
  // From the edge of the dot to the edge of the target, wherever the target is; whole steps, so that the last dot is there.
  const [first, last] = [13, far - 25];
  const steps = Math.max(1, Math.round((last - first) / DOTS));
  const way = ended
    ? !reached && last >= first
      ? { path: `M${between(first)}L${between(last + 0.1)}`, dots: `0.1 ${((last - first) / steps - 0.1).toFixed(2)}` }
      : null
    : goal.x > now.x && far > gap + 24
      ? { path: `M${between(16)}L${between(far - gap)}`, dots: undefined }
      : null;

  const near = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    if (Math.hypot(px - goal.x, py - goal.y) < TARGET_TAP) return GOAL;
    // A target among the measurements (its date has passed) has only the place around it.
    return nearestIndex((goal.x > now.x ? all : line.length > 0 ? line : all).map((p) => p.x), px);
  };
  const { chosen, handlers } = useTouchedPoint(ref, near, GOAL);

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
    bubble = bubblePlace(shown, line, { width, bottom, under: !up, avoid: [rings, value] });
    const top = bubble.y > shown.y ? shown.y : bubble.y + BUBBLE.height;
    // Down to the names of the months, but not through the target or its value.
    const stops = [rings, value].filter((b) => b.y > shown.y && shown.x > b.x && shown.x < b.x + b.width).map((b) => b.y - 2);
    const inTarget = touch({ ...shown, width: 0, height: 0 }, rings);
    stem = { top, height: Math.max(0, (inTarget ? shown.y : Math.min(bottom, ...stops)) - top) };
  }

  return (
    <div className="goal-chart" ref={ref}>
      {width > 0 && (
        <>
          <svg width={width} height={height} aria-hidden="true">
            <defs>
              <linearGradient id={`${id}fill`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={highest} y2={bottom}>
                <stop offset="0" stopColor="var(--level)" stopOpacity="0.5" />
                <stop offset="1" stopColor="var(--level)" stopOpacity="0.1" />
              </linearGradient>
              <filter id={`${id}shadow`} x="-40%" y="-40%" width="180%" height="190%">
                <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#28140a" floodOpacity="0.28" />
              </filter>
            </defs>
            {scale.map((t) => (
              <g key={t}>
                <path className="grid" d={`M${LEFT} ${y(t).toFixed(1)}H${gridEnd}`} />
                <text x={right} y={y(t) + 4.5} textAnchor="end">
                  {formatNumber(t)}
                </text>
              </g>
            ))}
            <path className="grid base" d={`M${LEFT} ${bottom}H${gridEnd}`} />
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
            {line.length > 1 && <path className="fill" d={`${path}V${bottom}H${line[0]!.x}Z`} fill={`url(#${id}fill)`} />}
            {way && <path className="way" d={way.path} style={{ strokeDasharray: way.dots }} />}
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
          {/* In the bubble of the target already, or no room was left beside another bubble. */}
          {!isGoal && !(bubble && touch({ ...bubble, ...BUBBLE }, value)) && (
            <b className="target-value" aria-hidden="true" style={{ left: value.x + wide / 2, top: value.y }}>
              {formatNumber(target)}
              <span>{unit}</span>
            </b>
          )}
          <div className="hit" role="img" tabIndex={0} aria-label={label} {...handlers} />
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
                <span>{shown.date ? SHORT_DATE.format(dateOf(shown.date)) : T.dates.none}</span>
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
