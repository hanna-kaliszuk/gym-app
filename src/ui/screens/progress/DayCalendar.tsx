import { useState } from 'react';
import { calendarMonth } from '../../../core';
import { Dialog } from '../../components';
import { dateOf, LONG_DATE } from '../../format';
import { MonthHead, Weekdays } from './CalendarWindow';
import { T } from '../../texts';

const monthsAgo = (date: Date, now: Date) => (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth();

/**
 * Chooses a day; those in `days` are marked. Opens on the month of `date`, the day that is shown.
 * `only`: just the marked days can be chosen.
 */
export function DayCalendar({
  days,
  date,
  mark,
  legend,
  only = false,
  onChoose,
  onClose,
}: {
  days: string[];
  date: string;
  /** Said with the date of a marked day. */
  mark: string;
  /** Under the month: what the marked days are. */
  legend: string;
  only?: boolean;
  onChoose: (date: string) => void;
  onClose: () => void;
}) {
  const [back, setBack] = useState(() => Math.max(0, monthsAgo(dateOf(date), new Date())));
  const month = calendarMonth(new Map(), back, new Date());
  const marked = new Set(days);
  return (
    <Dialog label={T.progress.chooseDay} className="window calendar" onClose={onClose}>
      <MonthHead start={month.start} back={back} onBack={setBack} onClose={onClose} />
      <div className="month-days">
        <Weekdays />
        {month.weeks.flat().map((day, i) =>
          day ? (
            <button
              key={day.key}
              className={`month-day ${marked.has(day.key) ? 'marked' : ''} ${day.today ? 'today' : ''} ${day.ahead ? 'ahead' : ''}`}
              disabled={day.ahead || (only && !marked.has(day.key))}
              aria-label={`${LONG_DATE.format(day.date)}${marked.has(day.key) ? `, ${mark}` : ''}`}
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
          <i className="marked" /> {legend}
        </span>
        <span>
          <i className="today" /> {T.progress.today}
        </span>
      </p>
    </Dialog>
  );
}
