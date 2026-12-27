import { WEEKDAY_NAMES, type WeekDay } from '../../core';
import { CheckIcon, WEEKDAY_SHORT } from '../components';

/**
 * This week at a glance, only to look at: a tick = there was a workout, a ring = a training day
 * still ahead (a missed one is not marked: its workout waits in the queue). Today is raised; with
 * a workout to do, it has a dot in place of the ring.
 */
export function WeekStrip({ days }: { days: WeekDay[] }) {
  const names = (which: 'trained' | 'ahead') => WEEKDAY_NAMES.filter((_, i) => days[i]![which]).join(', ') || 'brak';
  return (
    <div className="week-strip" role="img" aria-label={`Ten tydzień. Treningi: ${names('trained')}. Zaplanowane: ${names('ahead')}.`}>
      {days.map((d, i) => (
        <span key={i} className={`strip-day ${d.trained ? 'on' : ''} ${d.ahead ? 'ahead' : ''} ${d.today ? 'today' : ''}`}>
          <span className="strip-name">{WEEKDAY_SHORT[i]}</span>
          <span>{d.date.getDate()}</span>
          <span className="strip-mark">{d.trained && <CheckIcon />}</span>
        </span>
      ))}
    </div>
  );
}
