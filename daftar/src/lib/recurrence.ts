import { addDays, addMonths, type ISODate } from './dates';

export type Frequency =
  | 'daily'
  | 'every_2_days'
  | 'every_3_days'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'custom';

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  daily: 'روزانه',
  every_2_days: 'هر ۲ روز',
  every_3_days: 'هر ۳ روز',
  weekly: 'هفتگی',
  biweekly: 'هر ۲ هفته',
  monthly: 'ماهانه',
  custom: 'بازه دلخواه (روز)',
};

export interface Recurrence {
  frequency: Frequency;
  /** Only used for `custom`: number of days between occurrences. */
  intervalDays?: number | null;
}

/** Next date after `date` according to the recurrence (one step). */
export function stepRecurrence(date: ISODate, r: Recurrence): ISODate {
  switch (r.frequency) {
    case 'daily':
      return addDays(date, 1);
    case 'every_2_days':
      return addDays(date, 2);
    case 'every_3_days':
      return addDays(date, 3);
    case 'weekly':
      return addDays(date, 7);
    case 'biweekly':
      return addDays(date, 14);
    case 'monthly':
      return addMonths(date, 1);
    case 'custom': {
      const n = Math.max(1, Math.floor(r.intervalDays ?? 1));
      return addDays(date, n);
    }
  }
}

/**
 * Advances an anchored schedule after completing the occurrence due on `dueDate`
 * on day `completedOn`. The schedule keeps its anchor (e.g. monthly on the 5th) and
 * returns the first due date strictly after both `dueDate` and `completedOn`,
 * plus the list of intermediate due dates that were skipped (missed) in between.
 */
export function advanceSchedule(
  dueDate: ISODate,
  completedOn: ISODate,
  r: Recurrence,
): { next: ISODate; missed: ISODate[] } {
  const missed: ISODate[] = [];
  let next = stepRecurrence(dueDate, r);
  let guard = 0;
  while (next <= completedOn && guard < 1000) {
    // an occurrence strictly before the completion day was never done
    if (next < completedOn) missed.push(next);
    next = stepRecurrence(next, r);
    guard++;
  }
  return { next, missed };
}

/** Generates `count` dates starting at `first`. */
export function generateSchedule(first: ISODate, count: number, r: Recurrence): ISODate[] {
  const out: ISODate[] = [first];
  for (let i = 1; i < count; i++) {
    // monthly schedules are generated from the first date to avoid day-of-month drift (31 → 30 → 30…)
    out.push(r.frequency === 'monthly' ? addMonths(first, i) : stepRecurrence(out[i - 1], r));
  }
  return out;
}
