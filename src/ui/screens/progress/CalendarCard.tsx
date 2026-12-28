import { recentWeeks, useDaysDone, type CalendarDay } from '../../../core';

const MONTH = new Intl.DateTimeFormat('pl-PL', { month: 'short' });

const LEGEND = [
  { kind: 'activity', name: 'Aktywność' },
  { kind: 'workout', name: 'Trening' },
  { kind: 'both', name: 'Oba' },
] as const;

/** „Treningi”: the last weeks at a glance, a small square for each day. */
export function CalendarCard() {
  const days = useDaysDone();
  if (!days) return null;
  return (
    <section className="progress-card" aria-label="Treningi">
      <div className="head">
        <h2>Treningi</h2>
      </div>
      <Squares weeks={recentWeeks(days, new Date())} />
      <div className="legend">
        {LEGEND.map(({ kind, name }) => (
          <span key={kind}>
            <i className={`cal-${kind}`} />
            {name}
          </span>
        ))}
      </div>
      {days.size === 0 && <p className="hint">Tu zobaczysz dni z treningiem.</p>}
    </section>
  );
}

/** Only to look at: the days themselves are in the month. */
function Squares({ weeks }: { weeks: CalendarDay[][] }) {
  return (
    <div className="heat" aria-hidden="true">
      {weeks.map((week) => {
        const first = week.find((d) => d.date.getDate() === 1 && !d.ahead);
        return [
          <span key={`${week[0]!.key} month`} className="month">
            {first && MONTH.format(first.date)}
          </span>,
          ...week.map((d) => <span key={d.key} className={`square ${d.ahead ? 'ahead' : d.kind ? `cal-${d.kind}` : ''}`} />),
        ];
      })}
    </div>
  );
}
