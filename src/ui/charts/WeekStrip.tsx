import { dateKey, WEEKDAY_NAMES, type Weekday } from '../../core';
import { CheckIcon, WEEKDAY_SHORT } from '../components';
import { periodOf, weeksOf } from '../periods';

/**
 * This week at a glance, only to look at: a tick = there was a workout, a ring = a training day
 * still ahead (a missed one is not marked: its workout waits in the queue). Today is raised; with
 * a workout to do, it has a dot in place of the ring.
 */
export function WeekStrip({ trained, planned, now }: { trained: Set<string>; planned: Set<Weekday>; now: Date }) {
  const today = dateKey(now);
  const days = weeksOf(periodOf({ range: 'week', back: 0 }, now))[0]!.map((d, i) => {
    const key = dateKey(d!);
    const on = trained.has(key);
    return { date: d!, on, ahead: !on && key >= today && planned.has(i as Weekday), today: key === today };
  });
  const names = (which: 'on' | 'ahead') => WEEKDAY_NAMES.filter((_, i) => days[i]![which]).join(', ') || 'brak';
  return (
    <div className="week-strip" role="img" aria-label={`Ten tydzień. Treningi: ${names('on')}. Zaplanowane: ${names('ahead')}.`}>
      {days.map((d, i) => (
        <span key={i} className={`strip-day ${d.on ? 'on' : ''} ${d.ahead ? 'ahead' : ''} ${d.today ? 'today' : ''}`}>
          <span className="strip-name">{WEEKDAY_SHORT[i]}</span>
          <span>{d.date.getDate()}</span>
          <span className="strip-mark">{d.on && <CheckIcon />}</span>
        </span>
      ))}
    </div>
  );
}
