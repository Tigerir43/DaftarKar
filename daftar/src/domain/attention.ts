/**
 * Transparent, deterministic prioritisation of everything that needs attention.
 * No opaque scores: every item carries a human-readable reason ("۲ روز تا موعد").
 * Order: overdue → due today → due soon; within a group by date, then priority, then amount.
 */
import type {
  AppSettings,
  Customer,
  FollowUp,
  GrowthActivity,
  Installment,
  InstallmentPlan,
  Lead,
  Obligation,
  Priority,
  Project,
  Reminder,
  Task,
  Transaction,
} from '@/db/types';
import { addDays, diffDays, dueReason, type ISODate } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { formatMoney } from '@/lib/money';
import { isFollowUpActive } from './crm';
import { isActivityLive } from './growth';
import { PRIORITY_RANK } from './labels';
import { isFollowUpTargetAlive, reminderLinkGuard } from './links';
import { obligationSummary, paidByInstallment, paidByObligation, planSummary } from './obligations';
import { isProjectOpen } from './projects';
import { isReminderActive, reminderDay } from './reminders';
import { isTaskOpen } from './tasks';

export type AttentionCategory =
  | 'installment_upcoming'
  | 'installment_overdue'
  | 'payment_overdue'
  | 'payment_upcoming'
  | 'project_deadline'
  | 'project_overdue'
  | 'task_today'
  | 'task_overdue'
  | 'customer_followup'
  | 'lead_followup'
  | 'growth_due'
  | 'reminder';

export const ATTENTION_LABEL: Record<AttentionCategory, string> = {
  installment_upcoming: 'قسط نزدیک',
  installment_overdue: 'قسط معوق',
  payment_overdue: 'پرداخت سررسید گذشته',
  payment_upcoming: 'پرداخت نزدیک',
  project_deadline: 'موعد پروژه نزدیک است',
  project_overdue: 'پروژه عقب‌افتاده',
  task_today: 'تسک امروز',
  task_overdue: 'تسک عقب‌افتاده',
  customer_followup: 'پیگیری مشتری',
  lead_followup: 'پیگیری سرنخ',
  growth_due: 'فعالیت رشد',
  reminder: 'یادآوری',
};

export type TargetType = 'task' | 'obligation' | 'installment_plan' | 'project' | 'follow_up' | 'growth' | 'reminder';

export interface AttentionItem {
  key: string;
  category: AttentionCategory;
  target: { type: TargetType; id: string };
  title: string;
  subtitle: string;
  reason: string;
  date: ISODate;
  severity: 'overdue' | 'today' | 'soon';
  priority: Priority;
  amount: number | null;
}

export interface AttentionInput {
  settings: AppSettings;
  tasks: Task[];
  projects: Project[];
  obligations: Obligation[];
  installment_plans: InstallmentPlan[];
  installments: Installment[];
  transactions: Transaction[];
  follow_ups: FollowUp[];
  customers: Customer[];
  leads: Lead[];
  growth_activities: GrowthActivity[];
  reminders: Reminder[];
}

const SEVERITY_RANK = { overdue: 0, today: 1, soon: 2 } as const;

function severityOf(date: ISODate, today: ISODate): 'overdue' | 'today' | 'soon' {
  const d = diffDays(date, today);
  return d < 0 ? 'overdue' : d === 0 ? 'today' : 'soon';
}

export function computeAttention(input: AttentionInput, today: ISODate): AttentionItem[] {
  const r = input.settings.reminders;
  const items: AttentionItem[] = [];
  const within = (date: ISODate, days: number) => date <= addDays(today, days);

  // tasks: overdue + due today
  for (const t of input.tasks) {
    if (!isTaskOpen(t) || !t.dueDate || t.dueDate > today) continue;
    const overdue = t.dueDate < today;
    items.push({
      key: `task:${t.id}:${t.dueDate}`,
      category: overdue ? 'task_overdue' : 'task_today',
      target: { type: 'task', id: t.id },
      title: t.title,
      subtitle: overdue ? 'تسک عقب‌افتاده' : t.dueTime ? `امروز ساعت ${faDigits(t.dueTime)}` : 'تسک امروز',
      reason: dueReason(t.dueDate, today),
      date: t.dueDate,
      severity: overdue ? 'overdue' : 'today',
      priority: t.priority,
      amount: null,
    });
  }

  // receivables & payables
  const paidOb = paidByObligation(input.transactions);
  for (const o of input.obligations) {
    if (o.deletedAt || !o.dueDate) continue;
    const s = obligationSummary(o, paidOb.get(o.id) ?? 0, today);
    if (s.remaining <= 0) continue;
    const window = r.paymentDaysBefore;
    if (!within(o.dueDate, window)) continue;
    const overdue = o.dueDate < today;
    const dirLabel = o.direction === 'receivable' ? 'دریافتنی از' : 'پرداختنی به';
    items.push({
      key: `ob:${o.id}:${o.dueDate}`,
      category: overdue ? 'payment_overdue' : 'payment_upcoming',
      target: { type: 'obligation', id: o.id },
      title: o.title || `${dirLabel} ${o.counterpartyName}`,
      subtitle: `${dirLabel} ${o.counterpartyName} — ${formatMoney(s.remaining)}`,
      reason: dueReason(o.dueDate, today, 'سررسید'),
      date: o.dueDate,
      severity: severityOf(o.dueDate, today),
      priority: overdue ? 'urgent' : 'high',
      amount: s.remaining,
    });
  }

  // installments
  const paidInst = paidByInstallment(input.transactions);
  for (const p of input.installment_plans) {
    if (p.deletedAt || p.cancelledAt) continue;
    const s = planSummary(p, input.installments, paidInst, today);
    for (const i of s.items) {
      if (i.remaining <= 0 || !within(i.dueDate, r.installmentDaysBefore)) continue;
      const overdue = i.dueDate < today;
      items.push({
        key: `inst:${i.id}:${i.dueDate}`,
        category: overdue ? 'installment_overdue' : 'installment_upcoming',
        target: { type: 'installment_plan', id: p.id },
        title: `${p.title} — قسط ${faDigits(i.seq)} از ${faDigits(p.count)}`,
        subtitle: `${p.direction === 'receivable' ? 'دریافتی از' : 'پرداختی به'} ${p.counterpartyName} — ${formatMoney(i.remaining)}`,
        reason: dueReason(i.dueDate, today, 'سررسید'),
        date: i.dueDate,
        severity: severityOf(i.dueDate, today),
        priority: overdue ? 'urgent' : 'high',
        amount: i.remaining,
      });
    }
  }

  // projects
  for (const p of input.projects) {
    if (!isProjectOpen(p) || !p.deadline) continue;
    if (p.status === 'idea' || p.status === 'negotiation') continue;
    if (!within(p.deadline, r.projectDaysBefore)) continue;
    const overdue = p.deadline < today;
    items.push({
      key: `proj:${p.id}:${p.deadline}`,
      category: overdue ? 'project_overdue' : 'project_deadline',
      target: { type: 'project', id: p.id },
      title: p.name,
      subtitle: overdue ? 'موعد تحویل گذشته است' : 'موعد تحویل نزدیک است',
      reason: dueReason(p.deadline, today, 'تحویل'),
      date: p.deadline,
      severity: severityOf(p.deadline, today),
      priority: p.priority,
      amount: null,
    });
  }

  // follow-ups (today + overdue)
  const customers = new Map(input.customers.map((c) => [c.id, c]));
  const leads = new Map(input.leads.map((l) => [l.id, l]));
  for (const f of input.follow_ups) {
    if (!isFollowUpActive(f) || f.dueDate > today || !isFollowUpTargetAlive(f, customers, leads)) continue;
    // a converted lead's follow-ups carry both ids — they now belong to the customer
    const isLead = !f.customerId && !!f.leadId;
    const name = isLead ? leads.get(f.leadId!)?.name : customers.get(f.customerId ?? '')?.fullName;
    items.push({
      key: `fu:${f.id}:${f.dueDate}`,
      category: isLead ? 'lead_followup' : 'customer_followup',
      target: { type: 'follow_up', id: f.id },
      title: `پیگیری ${name ?? 'نامشخص'}`,
      subtitle: f.reason || (isLead ? 'پیگیری سرنخ' : 'پیگیری مشتری'),
      reason: dueReason(f.dueDate, today, 'پیگیری'),
      date: f.dueDate,
      severity: severityOf(f.dueDate, today),
      priority: 'medium',
      amount: null,
    });
  }

  // growth activities
  for (const a of input.growth_activities) {
    if (!isActivityLive(a) || a.nextDueDate > today) continue;
    items.push({
      key: `growth:${a.id}:${a.nextDueDate}`,
      category: 'growth_due',
      target: { type: 'growth', id: a.id },
      title: a.title,
      subtitle: 'فعالیت رشد کسب‌وکار',
      reason: dueReason(a.nextDueDate, today, 'انجام'),
      date: a.nextDueDate,
      severity: severityOf(a.nextDueDate, today),
      priority: a.priority,
      amount: null,
    });
  }

  // reminders whose trigger day has arrived (skipping reminders of completed / paid / deleted items)
  const linkOpen = reminderLinkGuard(input, today);
  for (const rem of input.reminders) {
    if (!isReminderActive(rem) || !linkOpen(rem)) continue;
    const day = reminderDay(rem);
    if (day > today) continue;
    items.push({
      key: `rem:${rem.id}:${day}`,
      category: 'reminder',
      target: { type: 'reminder', id: rem.id },
      title: rem.title,
      subtitle: rem.notes || 'یادآوری',
      reason: day < today ? `${faDigits(diffDays(today, day))} روز از یادآوری گذشته` : rem.time ? `امروز ساعت ${faDigits(rem.time)}` : 'یادآوری امروز',
      date: day,
      severity: severityOf(day, today),
      priority: rem.priority,
      amount: null,
    });
  }

  return items.sort(compareAttention);
}

export function compareAttention(a: AttentionItem, b: AttentionItem): number {
  const s = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
  if (s) return s;
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const p = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (p) return p;
  return (b.amount ?? 0) - (a.amount ?? 0);
}
