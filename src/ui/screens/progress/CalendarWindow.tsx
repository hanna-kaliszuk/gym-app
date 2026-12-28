import { useState } from 'react';
import { calendarMonth, plural, type CalendarDay, type CalendarMonth, type DaysDone } from '../../../core';
import { ChevronIcon, CrossIcon, Dialog, WEEKDAY_SHORT } from '../../components';
import { capital } from '../../format';

const MONTH = new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric' });
const DAY = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });

const KIND = { activity: 'aktywność', workout: 'trening', both: 'trening i aktywność' } as const;

/** A month laid out by weekday, over the page; the arrows go to the other months. */
export function CalendarWindow({ days, onClose }: { days: DaysDone; onClose: () => void }) {
  // How many months before the present one.
  const [back, setBack] = useState(0);
  const month = calendarMonth(days, back, new Date());
  return (
    <Dialog label="Kalendarz" className="window calendar" onClose={onClose}>
      <div className="calendar-head">
        <button className="icon-btn" aria-label="Wcześniejszy miesiąc" onClick={() => setBack(back + 1)}>
          <ChevronIcon back />
        </button>
        <h2 aria-live="polite">{capital(MONTH.format(month.start))}</h2>
        {/* Nothing after the present month; the place stays, so that the name does not jump. */}
        {back > 0 ? (
          <button className="icon-btn" aria-label="Późniejszy miesiąc" onClick={() => setBack(back - 1)}>
            <ChevronIcon />
          </button>
        ) : (
          <span className="icon-btn" />
        )}
        <button className="icon-btn cross" aria-label="Zamknij" onClick={onClose}>
          <span>
            <CrossIcon />
          </span>
        </button>
      </div>
      <Month month={month} />
      <p className="legend">
        <span>
          <b>{month.workouts}</b> {plural(month.workouts, 'trening', 'treningi', 'treningów')}
        </span>
        <span>
          <b>{month.activities}</b> {plural(month.activities, 'aktywność', 'aktywności', 'aktywności')}
        </span>
      </p>
    </Dialog>
  );
}

function Month({ month }: { month: CalendarMonth }) {
  return (
    <div className="month-days">
      {WEEKDAY_SHORT.map((name) => (
        <span key={name} className="weekday" aria-hidden="true">
          {name}
        </span>
      ))}
      {month.weeks.flat().map((day, i) => (day ? <Day key={day.key} day={day} /> : <span key={i} />))}
    </div>
  );
}

function Day({ day }: { day: CalendarDay }) {
  const look = `month-day ${day.kind ? `cal-${day.kind}` : ''} ${day.today ? 'today' : ''} ${day.ahead ? 'ahead' : ''}`;
  return (
    <span className={look} role="img" aria-label={`${DAY.format(day.date)}${day.kind ? `, ${KIND[day.kind]}` : ''}`}>
      {day.date.getDate()}
    </span>
  );
}
