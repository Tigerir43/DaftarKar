import type { Customer, FollowUp, Lead, Project, Transaction } from '@/db/types';
import { addDays, diffDays, weekRangeOf, type ISODate } from '@/lib/dates';
import { OPEN_LEAD_STATUSES } from './labels';

export const isFollowUpActive = (f: FollowUp) => !f.deletedAt && (f.status === 'pending' || f.status === 'snoozed');

export type FollowUpBucket = 'overdue' | 'today' | 'tomorrow' | 'this_week' | 'upcoming';

export function followUpBucket(f: FollowUp, today: ISODate): FollowUpBucket {
  const d = diffDays(f.dueDate, today);
  if (d < 0) return 'overdue';
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (f.dueDate <= weekRangeOf(today).to) return 'this_week';
  return 'upcoming';
}

export function sortFollowUps(list: FollowUp[]): FollowUp[] {
  return [...list].sort((a, b) =>
    a.dueDate !== b.dueDate ? (a.dueDate < b.dueDate ? -1 : 1) : (a.dueTime ?? '99') < (b.dueTime ?? '99') ? -1 : 1,
  );
}

/** Earliest active follow-up for a customer / lead. */
export function nextFollowUp(followUps: FollowUp[], target: { customerId?: string; leadId?: string }): FollowUp | null {
  const list = followUps.filter(
    (f) =>
      isFollowUpActive(f) &&
      ((target.customerId && f.customerId === target.customerId) || (target.leadId && f.leadId === target.leadId)),
  );
  return sortFollowUps(list)[0] ?? null;
}

/** Earliest active follow-up date per customer and per lead, computed in one pass (for list pages). */
export function nextFollowUpIndex(followUps: FollowUp[]): { byCustomer: Map<string, string>; byLead: Map<string, string> } {
  const byCustomer = new Map<string, string>();
  const byLead = new Map<string, string>();
  for (const f of followUps) {
    if (!isFollowUpActive(f)) continue;
    if (f.customerId) {
      const cur = byCustomer.get(f.customerId);
      if (!cur || f.dueDate < cur) byCustomer.set(f.customerId, f.dueDate);
    }
    if (f.leadId) {
      const cur = byLead.get(f.leadId);
      if (!cur || f.dueDate < cur) byLead.set(f.leadId, f.dueDate);
    }
  }
  return { byCustomer, byLead };
}

export const isLeadOpen =(l: Lead) => !l.deletedAt && OPEN_LEAD_STATUSES.includes(l.status);

/** Whether follow-up reminders may be generated for this lead. */
export function leadAllowsFollowUp(l: Lead): boolean {
  return isLeadOpen(l);
}

export interface CustomerFinance {
  totalPaid: number;
  totalProjectValue: number;
  outstanding: number;
  projectCount: number;
  lastPayment: Transaction | null;
}

export function customerFinance(
  customer: Customer,
  txs: Transaction[],
  projects: Project[],
  openReceivablesRemaining: number,
): CustomerFinance {
  let totalPaid = 0;
  let lastPayment: Transaction | null = null;
  for (const t of txs) {
    if (t.deletedAt || t.customerId !== customer.id || t.type !== 'income') continue;
    totalPaid += t.amount;
    if (!lastPayment || t.date > lastPayment.date) lastPayment = t;
  }
  const own = projects.filter((p) => !p.deletedAt && p.customerId === customer.id && p.status !== 'cancelled');
  let totalProjectValue = 0;
  let projectOutstanding = 0;
  for (const p of own) {
    if (p.contractValue == null) continue;
    totalProjectValue += p.contractValue;
    const received = txs
      .filter((t) => !t.deletedAt && t.projectId === p.id && t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    projectOutstanding += Math.max(0, p.contractValue - received);
  }
  return {
    totalPaid,
    totalProjectValue,
    // outstanding = unpaid project balances + open receivables not tied to a project (avoid double counting)
    outstanding: projectOutstanding + openReceivablesRemaining,
    projectCount: own.length,
    lastPayment,
  };
}

export function defaultFollowUpDate(today: ISODate, days: number): ISODate {
  return addDays(today, Math.max(0, days));
}
