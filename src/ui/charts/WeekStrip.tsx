import { dateKey, type WeekDay } from '../../core';
import { CheckIcon, WEEKDAY_SHORT } from '../components';
import { weekDayName } from '../format';

/**
 * This week at a glance: a tick = there was a workout, a ring = a training day still ahead (a missed
 * one is not marked: its workout waits in the queue). Today is raised; with a workout to do, it has a
 * dot in place of the ring. A tap opens the day.
 */
export function WeekStrip({ days, onOpen }: { days: WeekDay[]; onOpen: (date: string) => void }) {
  const todayIndex = days.findIndex((d) => d.today);
  return (
    <div className="week-strip" role="group" aria-label="Dni tygodnia">
      {days.map((d, i) => {
        const key = dateKey(d.date);
        const look = `strip-day ${d.trained ? 'on' : ''} ${d.ahead ? 'ahead' : ''} ${d.today ? 'today' : ''}`;
        const content = (
          <>
            <span className="strip-name">{WEEKDAY_SHORT[i]}</span>
            <span>{d.date.getDate()}</span>
            <span className="strip-mark">{d.trained && <CheckIcon />}</span>
          </>
        );
        if (i > todayIndex)
          return (
            <span key={key} className={look}>
              {content}
            </span>
          );
        return (
          <button
            key={key}
            className={look}
            aria-current={d.today ? 'date' : undefined}
            aria-label={`${weekDayName(key)}${d.trained ? ', trening zrobiony' : d.ahead ? ', trening zaplanowany' : ''}`}
            onClick={() => onOpen(key)}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
