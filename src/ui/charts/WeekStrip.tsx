import { dateKey, type WeekDay } from '../../core';
import { CheckIcon, WEEKDAY_SHORT } from '../components';
import { weekDayName } from '../format';
import { T } from '../texts';

/**
 * This week at a glance: a tick = there was a workout, a ring = a training day still ahead (a missed
 * one is not marked: its workout waits in the queue). Today is raised; with a workout to do, it has a
 * dot in place of the ring. A tap opens the day.
 */
export function WeekStrip({ days, onOpen }: { days: WeekDay[]; onOpen: (date: string) => void }) {
  return (
    <div className="week-strip" role="group" aria-label={T.dates.weekdays}>
      {days.map((d, i) => {
        const key = dateKey(d.date);
        return (
          <button
            key={key}
            className={`strip-day ${d.trained ? 'on' : ''} ${d.ahead ? 'ahead' : ''} ${d.today ? 'today' : ''}`}
            aria-current={d.today ? 'date' : undefined}
            aria-label={d.trained ? T.day.trained(weekDayName(key)) : d.ahead ? T.day.planned(weekDayName(key)) : weekDayName(key)}
            onClick={() => onOpen(key)}
          >
            <span className="strip-name">{WEEKDAY_SHORT[i]}</span>
            <span>{d.date.getDate()}</span>
            <span className="strip-mark">{d.trained && <CheckIcon />}</span>
          </button>
        );
      })}
    </div>
  );
}
