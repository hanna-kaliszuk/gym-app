import { daysBetween, daysLater } from './dates';

/* Reminders to measure and to take photos. Only inside the app: no notifications. */

/** Every so many weeks; null = never. */
export type ReminderWeeks = 1 | 2 | 4 | null;

export interface BodyReminders {
  measurements: ReminderWeeks;
  photos: ReminderWeeks;
}

export const DEFAULT_REMINDERS: BodyReminders = { measurements: 2, photos: 4 };

export interface ReminderState {
  weeks: ReminderWeeks;
  /** The next day, counted from the last entry; null when turned off or before the first entry. */
  next: string | null;
  /** Days left; 0 = today, negative = overdue. */
  daysLeft: number | null;
  due: boolean;
}

export function reminderState(weeks: ReminderWeeks, lastDate: string | null, today: string): ReminderState {
  if (weeks === null || lastDate === null) return { weeks, next: null, daysLeft: null, due: false };
  const next = daysLater(lastDate, weeks * 7);
  const daysLeft = daysBetween(today, next);
  return { weeks, next, daysLeft, due: daysLeft <= 0 };
}
