import { useLayoutEffect, useRef } from 'react';
import { dateKey, daysBetween } from '../../core';
import { CrossIcon, Dialog } from '../components';
import { weekDayName } from '../format';
import { DayAhead } from './DayAhead';
import { DayHistory, dayName, RoundButton } from './DayHistory';
import { T } from '../texts';

/** One day of the week strip on „Dziś”, 'YYYY-MM-DD': what was done on it, or what is planned for it. */
export function DayWindow({
  date,
  onOpenWorkout,
  onAddWorkout,
  onClose,
}: {
  date: string;
  onOpenWorkout: (sessionId: string) => void;
  onAddWorkout: (planId: string) => void;
  onClose: () => void;
}) {
  const head = useRef<HTMLDivElement>(null);
  const days = daysBetween(dateKey(new Date()), date);

  // In the middle when it opens, with the day in it; then its top edge stays, so that the buttons
  // do not move under the finger when something is added or deleted.
  useLayoutEffect(() => {
    const body = head.current!.parentElement!;
    const dialog = body.parentElement!;
    const observer = new ResizeObserver(() => {
      if (!body.querySelector('.day-history')) return; // still loading
      observer.disconnect();
      dialog.style.setProperty('--top', `${Math.round(dialog.getBoundingClientRect().top - parseFloat(getComputedStyle(dialog).top))}px`);
      dialog.dataset.placed = '';
    });
    observer.observe(body);
    return () => observer.disconnect();
  }, []);

  return (
    <Dialog label={days > 0 ? weekDayName(date) : dayName(date)} className="window day" onClose={onClose}>
      <div className="calendar-head" ref={head}>
        <span className="day-when">{whenName(days)}</span>
        <RoundButton label={T.common.close} onClick={onClose}>
          <CrossIcon />
        </RoundButton>
      </div>
      {days > 0 ? <DayAhead date={date} /> : <DayHistory date={date} onOpenWorkout={onOpenWorkout} onAddWorkout={onAddWorkout} />}
    </Dialog>
  );
}

/** Only for days of one week, so „dni” is always right. */
function whenName(days: number): string {
  if (days === 0) return T.dates.today;
  if (days === -1) return T.dates.yesterday;
  if (days === 1) return T.dates.tomorrow;
  return days < 0 ? T.dates.daysAgo(-days) : T.dates.inDays(days);
}
