import type { Project, Task, Transaction } from '@/db/types';
import { diffDays, type ISODate } from '@/lib/dates';
import { IN_PROGRESS_PROJECT_STATUSES, PRIORITY_RANK } from './labels';

export interface ProjectFinance {
  contractValue: number | null;
  /** income transactions linked to the project */
  received: number;
  /** contract value − received (never negative); null without a contract value */
  remaining: number | null;
  /** expense transactions linked to the project */
  expenses: number;
  /** received − expenses (actual cash result so far) */
  netRevenue: number;
  /** contract value − expenses: an ESTIMATE, only available when a contract value exists */
  estimatedProfit: number | null;
  budget: number | null;
  /** expenses as % of budget */
  budgetUsedPercent: number | null;
}

export function projectFinance(project: Project, txs: Transaction[]): ProjectFinance {
  let received = 0;
  let expenses = 0;
  for (const t of txs) {
    if (t.deletedAt || t.projectId !== project.id) continue;
    if (t.type === 'income') received += t.amount;
    else if (t.type === 'expense') expenses += t.amount;
  }
  const cv = project.contractValue;
  return {
    contractValue: cv,
    received,
    remaining: cv != null ? Math.max(0, cv - received) : null,
    expenses,
    netRevenue: received - expenses,
    estimatedProfit: cv != null ? cv - expenses : null,
    budget: project.budget,
    budgetUsedPercent: project.budget ? (expenses / project.budget) * 100 : null,
  };
}

export function projectTasks(project: Project, tasks: Task[]): Task[] {
  return tasks.filter((t) => !t.deletedAt && t.projectId === project.id);
}

/** Progress (0-100). Completed projects are 100. In 'tasks' mode = done ÷ non-cancelled tasks. */
export function projectProgress(project: Project, tasks: Task[]): number {
  if (project.status === 'completed') return 100;
  if (project.progressMode === 'tasks') {
    const relevant = projectTasks(project, tasks).filter((t) => t.status !== 'cancelled');
    if (relevant.length === 0) return project.progress;
    const done = relevant.filter((t) => t.status === 'done').length;
    return Math.round((done / relevant.length) * 100);
  }
  return Math.max(0, Math.min(100, Math.round(project.progress)));
}

export function isProjectOpen(p: Project): boolean {
  return !p.deletedAt && !p.archivedAt && p.status !== 'completed' && p.status !== 'cancelled';
}

export function isProjectInProgress(p: Project): boolean {
  return !p.deletedAt && !p.archivedAt && IN_PROGRESS_PROJECT_STATUSES.includes(p.status);
}

export function projectDaysRemaining(p: Project, today: ISODate): number | null {
  return p.deadline ? diffDays(p.deadline, today) : null;
}

export function isProjectOverdue(p: Project, today: ISODate): boolean {
  return isProjectOpen(p) && !!p.deadline && p.deadline < today;
}

/**
 * Transparent ordering for "Active projects":
 *  1. overdue projects first (most overdue first)
 *  2. then by deadline proximity (nearest first; projects without a deadline last)
 *  3. then by priority (urgent → low)
 */
export function sortProjectsByUrgency(projects: Project[], today: ISODate): Project[] {
  return [...projects].sort((a, b) => {
    const ao = isProjectOverdue(a, today) ? 0 : 1;
    const bo = isProjectOverdue(b, today) ? 0 : 1;
    if (ao !== bo) return ao - bo;
    const ad = a.deadline ? diffDays(a.deadline, today) : Number.POSITIVE_INFINITY;
    const bd = b.deadline ? diffDays(b.deadline, today) : Number.POSITIVE_INFINITY;
    if (ad !== bd) return ad - bd;
    return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  });
}

export function openTaskCount(project: Project, tasks: Task[]): number {
  return projectTasks(project, tasks).filter((t) => t.status === 'todo' || t.status === 'in_progress').length;
}
