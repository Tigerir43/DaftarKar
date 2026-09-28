import type { Task } from '@/db/types';
import { addDays, type ISODate } from '@/lib/dates';
import { PRIORITY_RANK } from './labels';

export const isTaskOpen = (t: Task) => !t.deletedAt && (t.status === 'todo' || t.status === 'in_progress');

export function isTaskOverdue(t: Task, today: ISODate): boolean {
  return isTaskOpen(t) && !!t.dueDate && t.dueDate < today;
}

export function compareTasks(a: Task, b: Task): number {
  const ad = a.dueDate ?? '9999-12-31';
  const bd = b.dueDate ?? '9999-12-31';
  if (ad !== bd) return ad < bd ? -1 : 1;
  const pr = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (pr) return pr;
  const at = a.dueTime ?? '99:99';
  const bt = b.dueTime ?? '99:99';
  if (at !== bt) return at < bt ? -1 : 1;
  return a.order - b.order;
}

export interface TaskBuckets {
  overdue: Task[];
  today: Task[];
  upcoming: Task[];
  noDate: Task[];
}

export function bucketTasks(tasks: Task[], today: ISODate, upcomingDays = 7): TaskBuckets {
  const limit = addDays(today, upcomingDays);
  const out: TaskBuckets = { overdue: [], today: [], upcoming: [], noDate: [] };
  for (const t of tasks) {
    if (!isTaskOpen(t)) continue;
    if (!t.dueDate) out.noDate.push(t);
    else if (t.dueDate < today) out.overdue.push(t);
    else if (t.dueDate === today) out.today.push(t);
    else if (t.dueDate <= limit) out.upcoming.push(t);
  }
  out.overdue.sort(compareTasks);
  out.today.sort(compareTasks);
  out.upcoming.sort(compareTasks);
  return out;
}
