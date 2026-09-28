import type { Reminder, ReminderRepeat } from '@/db/types';
import { addDays, addMonths, diffDays, type ISODate } from '@/lib/dates';

export const isReminderActive = (r: Reminder) => !r.deletedAt && r.status === 'active';

/** The moment the reminder should fire: snooze time if snoozed, else date + time (default 09:00). */
export function reminderTriggerAt(r: Reminder): Date {
  if (r.snoozedUntil) return new Date(r.snoozedUntil);
  const [y, m, d] = r.date.split('-').map(Number);
  const [hh, mm] = (r.time ?? '09:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

/** The calendar day the reminder is effectively scheduled on. */
export function reminderDay(r: Reminder): ISODate {
  if (!r.snoozedUntil) return r.date;
  const d = new Date(r.snoozedUntil);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export type ReminderBucket = 'overdue' | 'today' | 'tomorrow' | 'upcoming';

export function reminderBucket(r: Reminder, today: ISODate): ReminderBucket {
  const d = diffDays(reminderDay(r), today);
  if (d < 0) return 'overdue';
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  return 'upcoming';
}

export function nextRepeatDate(date: ISODate, repeat: ReminderRepeat, today: ISODate): ISODate | null {
  if (repeat === 'none') return null;
  const step = (d: ISODate) =>
    repeat === 'daily' ? addDays(d, 1) : repeat === 'weekly' ? addDays(d, 7) : repeat === 'monthly' ? addMonths(d, 1) : addMonths(d, 12);
  let next = step(date);
  let guard = 0;
  while (next <= today && guard++ < 1000) next = step(next);
  return next;
}

/** Relative reminder date: due date minus N days. */
export function relativeReminderDate(dueDate: ISODate, offsetDays: number): ISODate {
  return addDays(dueDate, -Math.max(0, offsetDays));
}
