import { calendarMonth, plural, type CalendarDay, type CalendarMonth, type DaysDone } from '../../../core';
import { ChevronIcon, CrossIcon, Dialog, WEEKDAY_SHORT } from '../../components';
import { capital } from '../../format';
import { DayHistory, dayName, RoundButton } from '../DayHistory';

const MONTH = new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric' });
const MONTH_NAME = new Intl.DateTimeFormat('pl-PL', { month: 'long' });
const DAY = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });

const KIND = { activity: 'aktywność', workout: 'trening', both: 'trening i aktywność' } as const;

/** What the window shows. */
export interface CalendarView {
  /** How many months before the present one. */
  back: number;
  /** An open day of that month, 'YYYY-MM-DD'; null = the whole month. */
  day: string | null;
}

/** A month, or one of its days in the same window. */
export function CalendarWindow({
  days,
  view: { back, day },
  onView,
  onOpenWorkout,
  onAddWorkout,
  onClose,
}: {
  days: DaysDone;
  view: CalendarView;
  onView: (view: CalendarView) => void;
  onOpenWorkout: (sessionId: string) => void;
  onAddWorkout: (planId: string, date: string) => void;
  onClose: () => void;
}) {
  const month = calendarMonth(days, back, new Date());
  return (
    <Dialog label={day ? dayName(day) : 'Kalendarz'} className="window calendar" onClose={onClose}>
      {day ? (
        <>
          <div className="calendar-head">
            <button className="to-month" onClick={() => onView({ back, day: null })}>
              <ChevronIcon back />
              {capital(MONTH_NAME.format(month.start))}
            </button>
            <RoundButton label="Zamknij" onClick={onClose}>
              <CrossIcon />
            </RoundButton>
          </div>
          <DayHistory key={day} date={day} onOpenWorkout={onOpenWorkout} onAddWorkout={(planId) => onAddWorkout(planId, day)} />
        </>
      ) : (
        <MonthView month={month} back={back} onView={onView} onClose={onClose} />
      )}
    </Dialog>
  );
}

/** Laid out by weekday; the arrows go to the other months. */
function MonthView({
  month,
  back,
  onView,
  onClose,
}: {
  month: CalendarMonth;
  back: number;
  onView: (view: CalendarView) => void;
  onClose: () => void;
}) {
  const goTo = (months: number) => onView({ back: months, day: null });
  return (
    <>
      <MonthHead start={month.start} back={back} onBack={goTo} onClose={onClose} />
      <Days month={month} onOpen={(day) => onView({ back, day })} />
      <p className="legend">
        <span>
          <b>{month.workouts}</b> {plural(month.workouts, 'trening', 'treningi', 'treningów')}
        </span>
        <span>
          <b>{month.activities}</b> {plural(month.activities, 'aktywność', 'aktywności', 'aktywności')}
        </span>
      </p>
    </>
  );
}

/** The name of the month and the arrows to the others; `back` = how many months before the present one. */
export function MonthHead({ start, back, onBack, onClose }: { start: Date; back: number; onBack: (back: number) => void; onClose: () => void }) {
  return (
    <div className="calendar-head">
      <button className="icon-btn" aria-label="Wcześniejszy miesiąc" onClick={() => onBack(back + 1)}>
        <ChevronIcon back />
      </button>
      <h2 aria-live="polite">{capital(MONTH.format(start))}</h2>
      {/* Nothing after the present month; the place stays, so that the name does not jump. */}
      {back > 0 ? (
        <button className="icon-btn" aria-label="Późniejszy miesiąc" onClick={() => onBack(back - 1)}>
          <ChevronIcon />
        </button>
      ) : (
        <span className="icon-btn" />
      )}
      <RoundButton label="Zamknij" onClick={onClose}>
        <CrossIcon />
      </RoundButton>
    </div>
  );
}

/** The names of the days over their columns. */
export const Weekdays = () =>
  WEEKDAY_SHORT.map((name) => (
    <span key={name} className="weekday" aria-hidden="true">
      {name}
    </span>
  ));

function Days({ month, onOpen }: { month: CalendarMonth; onOpen: (day: string) => void }) {
  return (
    <div className="month-days">
      <Weekdays />
      {month.weeks.flat().map((day, i) => (day ? <Day key={day.key} day={day} onOpen={onOpen} /> : <span key={i} />))}
    </div>
  );
}

/** A day still to come is not a button. */
function Day({ day, onOpen }: { day: CalendarDay; onOpen: (day: string) => void }) {
  const look = `month-day ${day.kind ? `cal-${day.kind}` : ''} ${day.today ? 'today' : ''} ${day.ahead ? 'ahead' : ''}`;
  const name = `${DAY.format(day.date)}${day.kind ? `, ${KIND[day.kind]}` : ''}`;
  if (day.ahead)
    return (
      <span className={look} role="img" aria-label={name}>
        {day.date.getDate()}
      </span>
    );
  return (
    <button className={look} aria-label={name} onClick={() => onOpen(day.key)}>
      {day.date.getDate()}
    </button>
  );
}
