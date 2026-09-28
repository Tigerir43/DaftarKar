import type { Account, Customer, Lead, Project, Transaction } from '@/db/types';
import { addDays, eachDay, eachJalaliMonth, formatJalaliMonth, inRange, localDateOf, type DateRange } from '@/lib/dates';
import { netEffect, totalBalance } from './finance';
import { isProjectInProgress, isProjectOverdue } from './projects';

export interface SeriesPoint {
  key: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export function dailySeries(txs: Transaction[], range: DateRange): (SeriesPoint & { date: string })[] {
  const map = new Map<string, SeriesPoint & { date: string }>();
  for (const d of eachDay(range)) map.set(d, { key: d, date: d, label: d, income: 0, expense: 0, net: 0 });
  for (const t of txs) {
    if (t.deletedAt || t.type === 'transfer') continue;
    const p = map.get(t.date);
    if (!p) continue;
    if (t.type === 'income') p.income += t.amount;
    else p.expense += t.amount;
    p.net = p.income - p.expense;
  }
  return [...map.values()];
}

export function monthlySeries(txs: Transaction[], range: DateRange): (SeriesPoint & { jy: number; jm: number })[] {
  const months = eachJalaliMonth(range).map((m) => ({
    key: `${m.jy}-${m.jm}`,
    label: formatJalaliMonth(m.jy, m.jm),
    jy: m.jy,
    jm: m.jm,
    range: m.range,
    income: 0,
    expense: 0,
    net: 0,
  }));
  for (const t of txs) {
    if (t.deletedAt || t.type === 'transfer' || !inRange(t.date, range)) continue;
    const m = months.find((x) => inRange(t.date, x.range));
    if (!m) continue;
    if (t.type === 'income') m.income += t.amount;
    else m.expense += t.amount;
    m.net = m.income - m.expense;
  }
  return months.map(({ range: _r, ...rest }) => rest);
}

/** Running total balance per day across all accounts. */
export function cashFlowSeries(accounts: Account[], txs: Transaction[], range: DateRange) {
  let balance = totalBalance(accounts, txs, addDays(range.from, -1));
  const byDay = new Map<string, { inflow: number; outflow: number }>();
  for (const t of txs) {
    if (t.deletedAt || !inRange(t.date, range) || t.type === 'transfer') continue;
    const cur = byDay.get(t.date) ?? { inflow: 0, outflow: 0 };
    const e = netEffect(t);
    if (e > 0) cur.inflow += e;
    else cur.outflow += -e;
    byDay.set(t.date, cur);
  }
  return eachDay(range).map((date) => {
    const d = byDay.get(date) ?? { inflow: 0, outflow: 0 };
    balance += d.inflow - d.outflow;
    return { date, inflow: d.inflow, outflow: d.outflow, balance };
  });
}

export interface CustomerReport {
  totalCustomers: number;
  newCustomers: number;
  activeCustomers: number;
  leadCount: number;
  wonLeads: number;
  lostLeads: number;
  openLeads: number;
  conversionRate: number | null;
}

export function customerReport(
  customers: Customer[],
  leads: Lead[],
  projects: Project[],
  txs: Transaction[],
  range: DateRange,
): CustomerReport {
  const live = customers.filter((c) => !c.deletedAt && !c.archivedAt);
  const newCustomers = live.filter((c) => inRange(localDateOf(c.createdAt), range)).length;
  const activeIds = new Set<string>();
  for (const t of txs) if (!t.deletedAt && t.type === 'income' && t.customerId && inRange(t.date, range)) activeIds.add(t.customerId);
  for (const p of projects) if (p.customerId && isProjectInProgress(p)) activeIds.add(p.customerId);
  const cohort = leads.filter((l) => !l.deletedAt && inRange(l.initialContactDate, range));
  const won = cohort.filter((l) => l.status === 'won').length;
  const lost = cohort.filter((l) => l.status === 'lost').length;
  return {
    totalCustomers: live.length,
    newCustomers,
    activeCustomers: live.filter((c) => activeIds.has(c.id)).length,
    leadCount: cohort.length,
    wonLeads: won,
    lostLeads: lost,
    openLeads: cohort.filter((l) => ['new', 'contacted', 'negotiating', 'waiting'].includes(l.status)).length,
    conversionRate: cohort.length ? (won / cohort.length) * 100 : null,
  };
}

export interface ProjectReport {
  total: number;
  inProgress: number;
  completed: number;
  completedInRange: number;
  cancelled: number;
  overdue: number;
  revenueByProject: { projectId: string; name: string; amount: number }[];
  outstanding: { projectId: string; name: string; remaining: number; contractValue: number; received: number }[];
  totalOutstanding: number;
}

export function projectReport(projects: Project[], txs: Transaction[], range: DateRange, today: string): ProjectReport {
  const live = projects.filter((p) => !p.deletedAt);
  const receivedAll = new Map<string, number>();
  const revenueInRange = new Map<string, number>();
  for (const t of txs) {
    if (t.deletedAt || t.type !== 'income' || !t.projectId) continue;
    receivedAll.set(t.projectId, (receivedAll.get(t.projectId) ?? 0) + t.amount);
    if (inRange(t.date, range)) revenueInRange.set(t.projectId, (revenueInRange.get(t.projectId) ?? 0) + t.amount);
  }
  const outstanding = live
    .filter((p) => p.status !== 'cancelled' && p.contractValue != null)
    .map((p) => {
      const received = receivedAll.get(p.id) ?? 0;
      return { projectId: p.id, name: p.name, contractValue: p.contractValue!, received, remaining: Math.max(0, p.contractValue! - received) };
    })
    .filter((x) => x.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining);
  return {
    total: live.length,
    inProgress: live.filter(isProjectInProgress).length,
    completed: live.filter((p) => p.status === 'completed').length,
    completedInRange: live.filter((p) => p.status === 'completed' && p.completedAt && inRange(localDateOf(p.completedAt), range)).length,
    cancelled: live.filter((p) => p.status === 'cancelled').length,
    overdue: live.filter((p) => isProjectOverdue(p, today)).length,
    revenueByProject: [...revenueInRange.entries()]
      .map(([projectId, amount]) => ({ projectId, amount, name: projects.find((p) => p.id === projectId)?.name ?? 'پروژه حذف‌شده' }))
      .sort((a, b) => b.amount - a.amount),
    outstanding,
    totalOutstanding: outstanding.reduce((s, x) => s + x.remaining, 0),
  };
}
