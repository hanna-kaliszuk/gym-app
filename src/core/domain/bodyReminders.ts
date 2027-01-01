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

export interface ReminderDelay {
  /** Days since the last term that passed: 0 on the day of each one. */
  days: number;
  /** How far it is from that term to the next one: 0 on its day, 1 on the day before the next. */
  share: number;
}

/** How late it is; null before the term. Every next term that passes starts the counting again. */
export function reminderDelay({ weeks, daysLeft, due }: ReminderState): ReminderDelay | null {
  if (!due || weeks === null || daysLeft === null) return null;
  const period = weeks * 7;
  const days = -daysLeft % period;
  // `+ 0`: never -0
  return { days: days + 0, share: days / (period - 1) + 0 };
}
