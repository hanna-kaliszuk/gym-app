import { useState } from 'react';
import { calendarMonth } from '../../../core';
import { Dialog } from '../../components';
import { dateOf, LONG_DATE } from '../../format';
import { MonthHead, Weekdays } from './CalendarWindow';

const monthsAgo = (date: Date, now: Date) => (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth();

/** Goes to the measurements of a chosen day; opens on the month of the one that is shown. */
export function MeasureCalendar({ days, date, onChoose, onClose }: { days: string[]; date: string; onChoose: (date: string) => void; onClose: () => void }) {
  const [back, setBack] = useState(() => Math.max(0, monthsAgo(dateOf(date), new Date())));
  const month = calendarMonth(new Map(), back, new Date());
  const measured = new Set(days);
  return (
    <Dialog label="Wybierz dzień" className="window calendar" onClose={onClose}>
      <MonthHead start={month.start} back={back} onBack={setBack} onClose={onClose} />
      <div className="month-days">
        <Weekdays />
        {month.weeks.flat().map((day, i) =>
          day ? (
            <button
              key={day.key}
              className={`month-day ${measured.has(day.key) ? 'measured' : ''} ${day.today ? 'today' : ''} ${day.ahead ? 'ahead' : ''}`}
              disabled={day.ahead}
              aria-label={`${LONG_DATE.format(day.date)}${measured.has(day.key) ? ', pomiary' : ''}`}
              onClick={() => onChoose(day.key)}
            >
              {day.date.getDate()}
            </button>
          ) : (
            <span key={i} />
          ),
        )}
      </div>
      <p className="day-marks">
        <span>
          <i className="measured" /> dni z&nbsp;pomiarami
        </span>
        <span>
          <i className="today" /> dziś
        </span>
      </p>
    </Dialog>
  );
}
