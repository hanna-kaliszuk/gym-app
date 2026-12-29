import { recentWeeks, useDaysDone, type CalendarDay } from '../../../core';
import { ChevronIcon } from '../../components';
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
  if (!days) return null;
  return (
    <>
      <button className="progress-card" aria-label="Treningi: otwórz kalendarz" onClick={() => onView({ back: 0, day: null })}>
        <div className="head">
          <h2>Treningi</h2>
          <ChevronIcon />
        </div>
        <Squares weeks={recentWeeks(days, new Date(), 3)} />
        <div className="legend">
          {LEGEND.map(({ kind, name }) => (
            <span key={kind}>
              <i className={`cal-${kind}`} />
              {name}
            </span>
          ))}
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
