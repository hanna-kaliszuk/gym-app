import type { MouseEvent } from 'react';
import { dateKey } from '../../core';
import { WEEKDAY_SHORT } from '../components';
import { weeksOf, type Period } from '../periods';

const MONTH = new Intl.DateTimeFormat('pl-PL', { month: 'short' });
/** Columns in one half of a year. */
const HALF = 27;
const DAY = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** A tap this close (px) to a workout day still opens it: the squares are smaller than a finger. */
const REACH = 22;

/**
 * Days with a workout; tapping one opens it. A week or a month: rows with day numbers. Longer: one column
 * per week (a year in two halves), months on top. A workout day is filled, today has a ring.
 */
export function Calendar({
  period,
  active,
  label,
  onPick,
}: {
  period: Period;
  /** Days with a workout, 'YYYY-MM-DD'. */
  active: Set<string>;
  label: string;
  onPick: (day: string) => void;
}) {
  const weeks = weeksOf(period);
  const today = dateKey(new Date());
  const cell = (d: Date | null, i: number, numbers = false) => {
    if (!d) return <span key={i} className="day outside" />;
    const key = dateKey(d);
    const state = `${active.has(key) ? 'on' : ''} ${key === today ? 'today' : ''} ${key > today ? 'future' : ''}`;
    const text = numbers ? d.getDate() : null;
    if (active.has(key))
      return (
        <button key={i} className={`day ${state}`} data-day={key} aria-label={`Trening: ${DAY.format(d)}`}>
          {text}
        </button>
      );
    return (
      <span key={i} className={`day ${state}`} aria-hidden="true">
        {text}
      </span>
    );
  };

  // One handler for the whole grid: the tapped day, or the nearest workout day within reach.
  const pick = (e: MouseEvent<HTMLElement>) => {
    const hit = (e.target as HTMLElement).closest<HTMLElement>('[data-day]');
    if (hit) return onPick(hit.dataset.day!);
    let best: string | null = null;
    let bestDistance = REACH;
    for (const el of e.currentTarget.querySelectorAll<HTMLElement>('[data-day]')) {
      const r = el.getBoundingClientRect();
      const distance = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      if (distance < bestDistance) [best, bestDistance] = [el.dataset.day!, distance];
    }
    if (best) onPick(best);
  };

  if (weeks.length <= 6)
    return (
      <div className="cal-rows" role="group" aria-label={label} onClick={pick}>
        {WEEKDAY_SHORT.map((d) => (
          <span key={d} className="cal-label">{d}</span>
        ))}
        {weeks.flat().map((d, i) => cell(d, i, true))}
      </div>
    );

  const blocks = weeks.length > HALF ? [weeks.slice(0, HALF), weeks.slice(HALF)] : [weeks];
  // Room for weekday names only while the cells are big enough.
  const names = blocks.length === 1;
  const columns = names ? `20px repeat(${weeks.length}, 1fr)` : `repeat(${HALF}, 1fr)`;
  return (
    <div role="group" aria-label={label} onClick={pick}>
      {blocks.map((block, b) => (
        <div key={b} className="cal-cols" style={{ gridTemplateColumns: columns }}>
          {names && (
            <span className="cal-week cal-names">
              <span className="cal-label" />
              {WEEKDAY_SHORT.map((d, i) => (
                <span key={d} className="cal-label">{i % 2 === 0 ? d : ''}</span>
              ))}
            </span>
          )}
          {block.map((days, w) => {
            // A month is named above the week with its first day.
            const first = days.find((d) => d?.getDate() === 1);
            return (
              <span key={w} className="cal-week">
                <span className="cal-label">{first ? MONTH.format(first) : ''}</span>
                {days.map((d, i) => cell(d, i))}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
