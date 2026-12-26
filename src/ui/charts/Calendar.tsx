import type { MouseEvent } from 'react';
import { dateKey } from '../../core';
import { WEEKDAY_SHORT } from '../components';
import { weeksOf, type Period } from '../periods';

const MONTH = new Intl.DateTimeFormat('pl-PL', { month: 'short' });
const MONTH_YEAR = new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric' });
const DAY = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** A tap this close (px) to a workout day still opens it: the squares are smaller than a finger. */
const REACH = 22;

/**
 * Days with a workout; tapping one opens it. A week or a month: rows with day numbers. Three
 * months: one column per week. A year: twelve small months, tapping one opens the month (its days
 * are too small for a finger). A workout day is filled, today has a ring.
 */
export function Calendar({
  period,
  active,
  label,
  onPick,
  onPickMonth,
}: {
  period: Period;
  /** Days with a workout, 'YYYY-MM-DD'. */
  active: Set<string>;
  label: string;
  onPick: (day: string) => void;
  /** First day of the month tapped in a year. */
  onPickMonth: (month: Date) => void;
}) {
  const today = dateKey(new Date());
  const cell = (d: Date | null, i: number, { numbers = false, tappable = true } = {}) => {
    if (!d) return <span key={i} className="day outside" />;
    const key = dateKey(d);
    const state = `${active.has(key) ? 'on' : ''} ${key === today ? 'today' : ''} ${key > today ? 'future' : ''}`;
    const text = numbers ? d.getDate() : null;
    if (tappable && active.has(key))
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

  if (period.end.getTime() - period.start.getTime() > 100 * 86_400_000) {
    const year = period.start.getFullYear();
    return (
      <div className="cal-year" role="group" aria-label={label}>
        {Array.from({ length: 12 }, (_, m) => {
          const month = { start: new Date(year, m, 1), end: new Date(year, m + 1, 1) };
          const days = weeksOf(month).flat();
          const count = days.filter((d) => d && active.has(dateKey(d))).length;
          const content = (
            <>
              <span className="cal-label">{MONTH.format(month.start)}</span>
              <span className="cal-mini">{days.map((d, i) => cell(d, i, { tappable: false }))}</span>
            </>
          );
          return count > 0 ? (
            <button
              key={m}
              className="cal-month"
              aria-label={`${MONTH_YEAR.format(month.start)}, dni z treningiem: ${count}`}
              onClick={() => onPickMonth(month.start)}
            >
              {content}
            </button>
          ) : (
            <div key={m} className="cal-month">
              {content}
            </div>
          );
        })}
      </div>
    );
  }

  const weeks = weeksOf(period);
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
        {weeks.flat().map((d, i) => cell(d, i, { numbers: true }))}
      </div>
    );

  return (
    <div
      className="cal-cols"
      role="group"
      aria-label={label}
      style={{ gridTemplateColumns: `20px repeat(${weeks.length}, 1fr)` }}
      onClick={pick}
    >
      <span className="cal-week cal-names">
        <span className="cal-label" />
        {WEEKDAY_SHORT.map((d, i) => (
          <span key={d} className="cal-label">{i % 2 === 0 ? d : ''}</span>
        ))}
      </span>
      {weeks.map((days, w) => {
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
  );
}
