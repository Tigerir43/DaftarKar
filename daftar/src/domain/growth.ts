import type { GrowthActivity, GrowthOccurrence } from '@/db/types';
import { diffDays, eachJalaliMonth, inRange, type DateRange, type ISODate } from '@/lib/dates';
import { advanceSchedule } from '@/lib/recurrence';

export const isActivityLive = (a: GrowthActivity) => !a.deletedAt && a.isActive;

export function activityDue(a: GrowthActivity, today: ISODate): 'overdue' | 'today' | 'upcoming' {
  const d = diffDays(a.nextDueDate, today);
  return d < 0 ? 'overdue' : d === 0 ? 'today' : 'upcoming';
}

/**
 * Completing (or skipping) the pending occurrence of an activity:
 * returns the occurrence records to write and the next due date.
 * Occurrences that fell strictly between the due date and the completion day are recorded as `missed`
 * so the completion rate stays honest.
 */
export function resolveOccurrence(
  a: GrowthActivity,
  today: ISODate,
  outcome: 'done' | 'skipped',
): { nextDueDate: ISODate; records: { dueDate: ISODate; status: 'done' | 'skipped' | 'missed' }[] } {
  const { next, missed } = advanceSchedule(a.nextDueDate, today, {
    frequency: a.frequency,
    intervalDays: a.intervalDays,
  });
  return {
    nextDueDate: next,
    records: [
      { dueDate: a.nextDueDate, status: outcome },
      ...missed.map((d) => ({ dueDate: d, status: 'missed' as const })),
    ],
  };
}

export interface GrowthStats {
  done: number;
  skipped: number;
  missed: number;
  /** done ÷ (done + skipped + missed); null when nothing was scheduled */
  completionRate: number | null;
}

export function growthStats(occurrences: GrowthOccurrence[], range?: DateRange): GrowthStats {
  let done = 0;
  let skipped = 0;
  let missed = 0;
  for (const o of occurrences) {
    if (range && !inRange(o.dueDate, range)) continue;
    if (o.status === 'done') done++;
    else if (o.status === 'skipped') skipped++;
    else missed++;
  }
  const total = done + skipped + missed;
  return { done, skipped, missed, completionRate: total ? (done / total) * 100 : null };
}

export function growthMonthlyTrend(occurrences: GrowthOccurrence[], range: DateRange) {
  return eachJalaliMonth(range).map((m) => {
    const s = growthStats(occurrences, m.range);
    return { ...m, ...s };
  });
}
