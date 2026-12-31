import { plural, type ReminderState } from '../../../core';
import { DAY_MONTH, dateOf } from '../../format';

/** When to measure or take photos next; nothing when the reminder is turned off. */
export function NextTime({ next: name, due: dueName, reminder: { next, daysLeft, due } }: { next: string; due: string; reminder: ReminderState }) {
  if (next === null || daysLeft === null) return null;
  if (!due)
    return (
      <p>
        {name} <b>{DAY_MONTH.format(dateOf(next))}</b>
      </p>
    );
  return (
    <p>
      <b>{dueName}</b> {daysLeft < 0 ? `od ${-daysLeft} ${plural(-daysLeft, 'dnia', 'dni', 'dni')}` : 'dziś'}
    </p>
  );
}
