import { reminderDelay, type ReminderState } from '../../../core';
import { DAY_MONTH, dateOf, sinceTerm } from '../../format';

/** When to measure or take photos next; nothing when the reminder is turned off. */
export function NextTime({ next: name, due: dueName, reminder }: { next: string; due: string; reminder: ReminderState }) {
  const delay = reminderDelay(reminder);
  if (reminder.next === null) return null;
  if (!delay)
    return (
      <p>
        {name} <b>{DAY_MONTH.format(dateOf(reminder.next))}</b>
      </p>
    );
  return (
    <p>
      <b>{dueName}</b> {sinceTerm(delay.days)}
    </p>
  );
}
