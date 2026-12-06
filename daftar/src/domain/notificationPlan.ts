/**
 * The list of system notifications that should exist right now — derived from current data, never stored.
 *
 * A phone delivers these while the app is closed, so they must be planned ahead instead of relying on a
 * timer in an open window. Everything that closes an item (done, paid, cancelled, deleted) simply makes it
 * disappear from the plan, and the platform layer cancels what is no longer planned.
 */
import type { Reminder } from '@/db/types';
import { addDays, dueReason, parseISO, type ISODate } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { formatMoney } from '@/lib/money';
import type { AttentionInput, TargetType } from './attention';
import { isFollowUpActive } from './crm';
import { isActivityLive } from './growth';
import { isFollowUpTargetAlive, reminderLinkGuard } from './links';
import { obligationSummary, paidByInstallment, paidByObligation, planSummary } from './obligations';
import { isProjectOpen } from './projects';
import { isReminderActive, reminderTriggerAt } from './reminders';
import { isTaskOpen } from './tasks';

export interface PlannedNotification {
  /** Stable 31-bit id derived from `key`: the same obligation always maps to the same system notification. */
  id: number;
  key: string;
  /** Epoch milliseconds. */
  at: number;
  title: string;
  body: string;
  target: { type: TargetType; id: string };
}

/** Nothing further ahead is scheduled; the plan is rebuilt on every launch and data change. */
export const NOTIFICATION_HORIZON_DAYS = 90;
/** Android caps an app's pending alarms; the earliest ones are kept. */
export const MAX_PLANNED_NOTIFICATIONS = 60;
/** Items with a date but no time notify in the morning. */
export const DEFAULT_NOTIFICATION_TIME = '09:00';

/** FNV-1a, folded to a positive non-zero 31-bit integer (Android notification ids are signed ints). */
export function notificationId(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 1) || 1;
}

function localTime(date: ISODate, time: string | null | undefined): number {
  const { y, m, d } = parseISO(date);
  const [hh, mm] = (time || DEFAULT_NOTIFICATION_TIME).split(':').map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0).getTime();
}

const dayOf = (ms: number): ISODate => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function planNotifications(input: AttentionInput, now: Date = new Date()): PlannedNotification[] {
  const nowMs = now.getTime();
  const today = dayOf(nowMs);
  const horizon = localTime(addDays(today, NOTIFICATION_HORIZON_DAYS), '23:59');
  const r = input.settings.reminders;
  const out: PlannedNotification[] = [];
  const seen = new Set<number>();

  const push = (key: string, at: number, title: string, body: string, target: PlannedNotification['target']) => {
    if (!(at > nowMs) || at > horizon) return;
    const id = notificationId(key);
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ id, key, at, title, body, target });
  };

  // 1) the user's own reminders, at their exact trigger time
  const linkOpen = reminderLinkGuard(input, today);
  /** entity + day pairs already covered by a reminder, so the automatic notice below is not a duplicate */
  const covered = new Set<string>();
  for (const rem of input.reminders) {
    if (!isReminderActive(rem) || !linkOpen(rem)) continue;
    const at = reminderTriggerAt(rem).getTime();
    if (rem.entityId) covered.add(`${rem.entityType}:${rem.entityId}:${dayOf(at)}`);
    push(`rem:${rem.id}:${at}`, at, rem.title, rem.notes || 'یادآوری دفتر کار', reminderTarget(rem));
  }

  /** A notice N days ahead (when configured) and one on the day itself. */
  const dueNotices = (
    kind: Reminder['entityType'],
    entityId: string,
    keyBase: string,
    due: ISODate,
    daysBefore: number,
    time: string | null,
    noun: string,
    title: string,
    detail: string,
    target: PlannedNotification['target'],
  ) => {
    for (const n of new Set([Math.max(0, daysBefore), 0])) {
      const day = addDays(due, -n);
      if (covered.has(`${kind}:${entityId}:${day}`)) continue;
      const reason = dueReason(due, day, noun);
      push(`${keyBase}:${due}:${n}`, localTime(day, n === 0 ? time : null), title, detail ? `${detail} — ${reason}` : reason, target);
    }
  };

  for (const t of input.tasks) {
    if (!isTaskOpen(t) || !t.dueDate) continue;
    dueNotices('task', t.id, `task:${t.id}`, t.dueDate, r.taskDaysBefore, t.dueTime, 'موعد', t.title, 'تسک', { type: 'task', id: t.id });
  }

  const paidOb = paidByObligation(input.transactions);
  for (const o of input.obligations) {
    if (o.deletedAt || o.cancelledAt || !o.dueDate) continue;
    const remaining = obligationSummary(o, paidOb.get(o.id) ?? 0, today).remaining;
    if (remaining <= 0) continue;
    const dir = o.direction === 'receivable' ? 'دریافتنی از' : 'پرداختنی به';
    dueNotices('obligation', o.id, `ob:${o.id}`, o.dueDate, r.paymentDaysBefore, null, 'سررسید', o.title || `${dir} ${o.counterpartyName}`, `${dir} ${o.counterpartyName}: ${formatMoney(remaining)}`, {
      type: 'obligation',
      id: o.id,
    });
  }

  // every unpaid instalment still ahead: paying one removes it and the next is already planned
  const paidInst = paidByInstallment(input.transactions);
  for (const p of input.installment_plans) {
    if (p.deletedAt || p.cancelledAt) continue;
    for (const i of planSummary(p, input.installments, paidInst, today).items) {
      if (i.remaining <= 0) continue;
      const dir = p.direction === 'receivable' ? 'دریافتی از' : 'پرداختی به';
      dueNotices(
        'installment_plan',
        p.id,
        `inst:${i.id}`,
        i.dueDate,
        r.installmentDaysBefore,
        null,
        'سررسید',
        `${p.title} — قسط ${faDigits(i.seq)} از ${faDigits(p.count)}`,
        `${dir} ${p.counterpartyName}: ${formatMoney(i.remaining)}`,
        { type: 'installment_plan', id: p.id },
      );
    }
  }

  for (const p of input.projects) {
    if (!isProjectOpen(p) || !p.deadline || p.status === 'idea' || p.status === 'negotiation') continue;
    dueNotices('project', p.id, `proj:${p.id}`, p.deadline, r.projectDaysBefore, null, 'تحویل', p.name, 'موعد تحویل پروژه', { type: 'project', id: p.id });
  }

  const customers = new Map(input.customers.map((c) => [c.id, c]));
  const leads = new Map(input.leads.map((l) => [l.id, l]));
  for (const f of input.follow_ups) {
    if (!isFollowUpActive(f) || !isFollowUpTargetAlive(f, customers, leads)) continue;
    const isLead = !f.customerId && !!f.leadId;
    const name = isLead ? leads.get(f.leadId!)?.name : customers.get(f.customerId ?? '')?.fullName;
    dueNotices('follow_up', f.id, `fu:${f.id}`, f.dueDate, 0, f.dueTime, 'پیگیری', `پیگیری ${name ?? 'نامشخص'}`, f.reason || (isLead ? 'پیگیری سرنخ' : 'پیگیری مشتری'), { type: 'follow_up', id: f.id });
  }

  for (const a of input.growth_activities) {
    if (!isActivityLive(a)) continue;
    dueNotices('growth', a.id, `growth:${a.id}`, a.nextDueDate, 0, null, 'انجام', a.title, 'فعالیت رشد کسب‌وکار', { type: 'growth', id: a.id });
  }

  return out.sort((a, b) => a.at - b.at || a.id - b.id).slice(0, MAX_PLANNED_NOTIFICATIONS);
}

function reminderTarget(rem: Reminder): PlannedNotification['target'] {
  if (rem.entityId) {
    switch (rem.entityType) {
      case 'task':
      case 'project':
      case 'obligation':
      case 'installment_plan':
      case 'follow_up':
        return { type: rem.entityType, id: rem.entityId };
    }
  }
  return { type: 'reminder', id: rem.id };
}
