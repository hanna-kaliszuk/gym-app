import { recentWeeks, useCalendarMonths, useDaysDone, type CalendarDay, type CalendarMonths } from '../../../core';
import { ChevronIcon, WEEKDAY_SHORT } from '../../components';
import { CalendarWindow, type CalendarView } from './CalendarWindow';

const MONTH = new Intl.DateTimeFormat('pl-PL', { month: 'short' });

const LEGEND = [
  { kind: 'activity', name: 'Aktywność' },
  { kind: 'workout', name: 'Trening' },
  { kind: 'both', name: 'Oba' },
] as const;

/** „Treningi”: the last weeks at a glance, a small square for each day. A tap opens the month. */
export function CalendarCard({
  view,
  onView,
  onOpenWorkout,
  onAddWorkout,
}: {
  /** The open window; null = closed. Kept by the screen, to be the same after coming back from a workout. */
  view: CalendarView | null;
  onView: (view: CalendarView | null) => void;
  onOpenWorkout: (sessionId: string) => void;
  onAddWorkout: (planId: string, date: string) => void;
}) {
  const days = useDaysDone();
  const months = useCalendarMonths();
  if (!days || !months) return null;
  return (
    <>
      <button className="progress-card" aria-label="Treningi: otwórz kalendarz" onClick={() => onView({ back: 0, day: null })}>
        <div className="head">
          <h2>Treningi</h2>
          <ChevronIcon />
        </div>
        <div className={`glance months-${months}`}>
          <Squares weeks={recentWeeks(days, new Date(), months)} months={months} />
          <div className="legend">
            {LEGEND.map(({ kind, name }) => (
              <span key={kind}>
                <i className={`cal-${kind}`} />
                {name}
              </span>
            ))}
          </div>
        </div>
        {days.size === 0 && <p className="hint">Tu zobaczysz dni z treningiem.</p>}
      </button>
      {view && (
        <CalendarWindow
          days={days}
          view={view}
          onView={onView}
          onOpenWorkout={onOpenWorkout}
          onAddWorkout={onAddWorkout}
          onClose={() => onView(null)}
        />
      )}
    </>
  );
}

/**
 * Only to look at: the days themselves are in the month. One month is laid out like a calendar, a
 * week under a week; a longer period has a column for each week.
 */
function Squares({ weeks, months }: { weeks: CalendarDay[][]; months: CalendarMonths }) {
  const square = (d: CalendarDay) => <span key={d.key} className={`square ${d.ahead ? 'ahead' : d.kind ? `cal-${d.kind}` : ''}`} />;
  return (
    <div className="heat" aria-hidden="true">
      {months === 1
        ? [
            ...WEEKDAY_SHORT.map((name) => (
              <span key={name} className="weekday">
                {name}
              </span>
            )),
            ...weeks.flat().map(square),
          ]
        : weeks.map((week) => {
            const first = week.find((d) => d.date.getDate() === 1 && !d.ahead);
            return [
              <span key={`${week[0]!.key} month`} className="month">
                {first && MONTH.format(first.date)}
              </span>,
              ...week.map(square),
            ];
          })}
    </div>
  );
}
