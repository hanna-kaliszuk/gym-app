import { calendarMonth, recentWeeks, useCalendarMonths, useDaysDone, type CalendarDay } from '../../../core';
import { ChevronIcon, WEEKDAY_SHORT } from '../../components';
import { CalendarWindow, type CalendarView } from './CalendarWindow';
import { T } from '../../texts';

const MONTH = new Intl.DateTimeFormat(T.locale, { month: 'short' });
const MONTH_NAME = new Intl.DateTimeFormat(T.locale, { month: 'long' });

const LEGEND = [
  { kind: 'activity', name: T.progress.legend.activity },
  { kind: 'workout', name: T.progress.legend.workout },
  { kind: 'both', name: T.progress.legend.both },
] as const;

/** „Treningi”: the present month or the last weeks at a glance, a small square for each day. A tap opens the month. */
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
  const now = new Date();
  const month = months === 1 ? calendarMonth(days, 0, now) : null;
  const name = month && MONTH_NAME.format(month.start);
  return (
    <>
      <button className="progress-card" aria-label={name ? T.progress.openCalendarOf(name) : T.progress.openCalendar} onClick={() => onView({ back: 0, day: null })}>
        <div className="head">
          <h2>{T.progress.workouts}</h2>
          {name && <span className="when">{name}</span>}
          <ChevronIcon />
        </div>
        <div className={`glance months-${months} ${month ? `weeks-${month.weeks.length}` : ''}`}>
          {months === 1 ? <Month weeks={month!.weeks} /> : <Weeks weeks={recentWeeks(days, now, months)} />}
          <div className="legend">
            {LEGEND.map(({ kind, name }) => (
              <span key={kind}>
                <i className={`cal-${kind}`} />
                {name}
              </span>
            ))}
          </div>
        </div>
        {days.size === 0 && <p className="hint">{T.progress.daysHere}</p>}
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

const square = (d: CalendarDay) => <span key={d.key} className={`square ${d.ahead ? 'ahead' : d.kind ? `cal-${d.kind}` : ''}`} />;

/* Both only to look at: the days themselves are in the window. */

/** The present month, a week under a week; nothing in the place of the days of other months. */
function Month({ weeks }: { weeks: (CalendarDay | null)[][] }) {
  return (
    <div className="heat" aria-hidden="true">
      {WEEKDAY_SHORT.map((name) => (
        <span key={name} className="weekday">
          {name}
        </span>
      ))}
      {weeks.flat().map((d, i) => (d ? square(d) : <span key={i} />))}
    </div>
  );
}

/** A longer period: a column for each week, the names of the months above. */
function Weeks({ weeks }: { weeks: CalendarDay[][] }) {
  return (
    <div className="heat" aria-hidden="true">
      {weeks.map((week) => {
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
