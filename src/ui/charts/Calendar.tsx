import { dateKey } from '../../core';
import { WEEKDAY_SHORT } from '../components';
import { weekDays } from '../periods';

const MONTH = new Intl.DateTimeFormat('pl-PL', { month: 'short' });

/**
 * Days with a workout, view only. Up to 5 weeks: rows with day numbers. Longer: one column per
 * week (a year in two halves), months on top. A workout day is filled, today has a ring.
 */
export function Calendar({ weeks, active, label }: { weeks: Date[]; active: Set<string>; label: string }) {
  const today = dateKey(new Date());
  const cell = (d: Date) => {
    const key = dateKey(d);
    return `day ${active.has(key) ? 'on' : ''} ${key === today ? 'today' : ''} ${key > today ? 'future' : ''}`;
  };

  if (weeks.length <= 5)
    return (
      <div className="cal-rows" role="img" aria-label={label}>
        {WEEKDAY_SHORT.map((d) => (
          <span key={d} className="cal-label">{d}</span>
        ))}
        {weeks.flatMap(weekDays).map((d) => (
          <span key={dateKey(d)} className={cell(d)}>{d.getDate()}</span>
        ))}
      </div>
    );

  const perBlock = weeks.length > 26 ? 26 : weeks.length;
  const blocks = Array.from({ length: Math.ceil(weeks.length / perBlock) }, (_, i) => weeks.slice(i * perBlock, (i + 1) * perBlock));
  // Room for weekday names only while the cells are big enough.
  const names = blocks.length === 1;
  return (
    <div role="img" aria-label={label}>
      {blocks.map((block) => (
        <div key={dateKey(block[0]!)} className="cal-cols" style={{ gridTemplateColumns: `${names ? '20px ' : ''}repeat(${block.length}, 1fr)` }}>
          {names && (
            <span className="cal-week cal-names">
              <span className="cal-label" />
              {WEEKDAY_SHORT.map((d, i) => (
                <span key={d} className="cal-label">{i % 2 === 0 ? d : ''}</span>
              ))}
            </span>
          )}
          {block.map((monday, i) => {
            // Name a month above the first week that starts in it (not at the very edge: no room).
            const first = i > 0 && i < block.length - 1 && monday.getMonth() !== block[i - 1]!.getMonth();
            return (
              <span key={dateKey(monday)} className="cal-week">
                <span className="cal-label">{first ? MONTH.format(monday) : ''}</span>
                {weekDays(monday).map((d) => (
                  <span key={dateKey(d)} className={cell(d)} />
                ))}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
