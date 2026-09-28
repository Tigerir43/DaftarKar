import type { Installment, InstallmentPlan, InstallmentRecurrence, Obligation, Transaction } from '@/db/types';
import { diffDays, type ISODate } from '@/lib/dates';
import { splitAmount } from '@/lib/money';
import { generateSchedule, type Recurrence } from '@/lib/recurrence';
import type { InstallmentStatus, ObligationStatus } from './labels';

/** Sum of live transactions per obligation id. */
export function paidByObligation(txs: Transaction[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of txs) {
    if (t.deletedAt || !t.obligationId) continue;
    m.set(t.obligationId, (m.get(t.obligationId) ?? 0) + t.amount);
  }
  return m;
}

/** Sum of live transactions per installment id. */
export function paidByInstallment(txs: Transaction[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of txs) {
    if (t.deletedAt || !t.installmentId) continue;
    m.set(t.installmentId, (m.get(t.installmentId) ?? 0) + t.amount);
  }
  return m;
}

export interface ObligationSummary {
  paid: number;
  /** outstanding amount; 0 for cancelled obligations */
  remaining: number;
  status: ObligationStatus;
  daysToDue: number | null;
}

export function obligationSummary(ob: Obligation, paid: number, today: ISODate): ObligationSummary {
  const rawRemaining = Math.max(0, ob.amount - paid);
  const daysToDue = ob.dueDate ? diffDays(ob.dueDate, today) : null;
  let status: ObligationStatus;
  if (ob.cancelledAt) status = 'cancelled';
  else if (rawRemaining === 0) status = 'paid';
  else if (daysToDue != null && daysToDue < 0) status = 'overdue';
  else if (paid > 0) status = 'partial';
  else status = 'open';
  return { paid, remaining: ob.cancelledAt ? 0 : rawRemaining, status, daysToDue };
}

export function installmentRecurrence(plan: Pick<InstallmentPlan, 'recurrence' | 'intervalDays'>): Recurrence {
  const map: Record<InstallmentRecurrence, Recurrence> = {
    monthly: { frequency: 'monthly' },
    weekly: { frequency: 'weekly' },
    biweekly: { frequency: 'biweekly' },
    custom: { frequency: 'custom', intervalDays: plan.intervalDays ?? 30 },
  };
  return map[plan.recurrence];
}

/** Generates installment rows for a plan. Amounts always sum exactly to the plan total. */
export function buildInstallments(
  plan: Pick<InstallmentPlan, 'id' | 'totalAmount' | 'count' | 'firstDueDate' | 'recurrence' | 'intervalDays'>,
  makeId: () => string,
  now: string,
): Installment[] {
  const amounts = splitAmount(plan.totalAmount, plan.count);
  const dates = generateSchedule(plan.firstDueDate, plan.count, installmentRecurrence(plan));
  return amounts.map((amount, i) => ({
    id: makeId(),
    planId: plan.id,
    seq: i + 1,
    amount,
    dueDate: dates[i],
    createdAt: now,
    updatedAt: now,
  }));
}

export interface InstallmentView extends Installment {
  paid: number;
  remaining: number;
  status: InstallmentStatus;
  daysToDue: number;
}

export function installmentView(inst: Installment, paid: number, planCancelled: boolean, today: ISODate): InstallmentView {
  const remaining = Math.max(0, inst.amount - paid);
  const daysToDue = diffDays(inst.dueDate, today);
  let status: InstallmentStatus;
  if (remaining === 0) status = 'paid';
  else if (planCancelled) status = 'cancelled';
  else if (daysToDue < 0) status = 'overdue';
  else if (paid > 0) status = 'partial';
  else if (daysToDue === 0) status = 'due_today';
  else status = 'upcoming';
  return { ...inst, paid, remaining: planCancelled ? 0 : remaining, status, daysToDue };
}

export interface PlanSummary {
  items: InstallmentView[];
  paidCount: number;
  remainingCount: number;
  paidAmount: number;
  remainingAmount: number;
  overdueCount: number;
  next: InstallmentView | null;
  done: boolean;
}

export function planSummary(
  plan: InstallmentPlan,
  installments: Installment[],
  paidMap: Map<string, number>,
  today: ISODate,
): PlanSummary {
  const items = installments
    .filter((i) => i.planId === plan.id)
    .sort((a, b) => a.seq - b.seq)
    .map((i) => installmentView(i, paidMap.get(i.id) ?? 0, !!plan.cancelledAt, today));
  const paidCount = items.filter((i) => i.status === 'paid').length;
  const paidAmount = items.reduce((s, i) => s + Math.min(i.paid, i.amount), 0);
  const remainingAmount = items.reduce((s, i) => s + i.remaining, 0);
  const open = items.filter((i) => i.remaining > 0);
  return {
    items,
    paidCount,
    remainingCount: plan.cancelledAt ? 0 : items.length - paidCount,
    paidAmount,
    remainingAmount,
    overdueCount: items.filter((i) => i.status === 'overdue').length,
    next: open[0] ?? null,
    done: open.length === 0,
  };
}
