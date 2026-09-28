import type { TablesState } from '@/store/data';
import { addDays, addMonths, inRange, type DateRange, type ISODate } from '@/lib/dates';
import { stepRecurrence } from '@/lib/recurrence';
import { faDigits } from '@/lib/digits';
import { isTaskOpen } from './tasks';
import { isFollowUpActive } from './crm';
import { isProjectOpen } from './projects';
import { obligationSummary, paidByInstallment, paidByObligation, planSummary } from './obligations';
import { isReminderActive, reminderDay } from './reminders';
import { isFollowUpTargetAlive, reminderLinkGuard } from './links';
import type { TargetType } from './attention';
import type { Tone } from './labels';

export type CalendarKind = 'task' | 'project' | 'follow_up' | 'installment' | 'payment' | 'growth' | 'reminder';

export const CALENDAR_KIND: Record<CalendarKind, { label: string; tone: Tone }> = {
  task: { label: 'تسک', tone: 'primary' },
  project: { label: 'موعد پروژه', tone: 'violet' },
  follow_up: { label: 'پیگیری', tone: 'warning' },
  installment: { label: 'قسط', tone: 'info' },
  payment: { label: 'پرداخت / دریافت', tone: 'orange' },
  growth: { label: 'فعالیت رشد', tone: 'success' },
  reminder: { label: 'یادآوری', tone: 'danger' },
};

export interface CalendarEvent {
  key: string;
  date: ISODate;
  time: string | null;
  title: string;
  kind: CalendarKind;
  done: boolean;
  target: { type: TargetType; id: string };
}

type Data = Pick<
  TablesState,
  'tasks' | 'projects' | 'follow_ups' | 'customers' | 'leads' | 'installment_plans' | 'installments' | 'transactions' | 'obligations' | 'growth_activities' | 'growth_occurrences' | 'reminders'
>;

export function calendarEvents(d: Data, range: DateRange, today: ISODate): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  for (const t of d.tasks) {
    if (t.deletedAt || !t.dueDate || t.status === 'cancelled' || !inRange(t.dueDate, range)) continue;
    out.push({ key: `t${t.id}`, date: t.dueDate, time: t.dueTime, title: t.title, kind: 'task', done: !isTaskOpen(t), target: { type: 'task', id: t.id } });
  }
  for (const p of d.projects) {
    if (p.deletedAt || !p.deadline || p.status === 'cancelled' || !inRange(p.deadline, range)) continue;
    out.push({ key: `p${p.id}`, date: p.deadline, time: null, title: `تحویل: ${p.name}`, kind: 'project', done: !isProjectOpen(p), target: { type: 'project', id: p.id } });
  }
  const custRows = new Map(d.customers.map((c) => [c.id, c]));
  const leadRows = new Map(d.leads.map((l) => [l.id, l]));
  for (const f of d.follow_ups) {
    if (f.deletedAt || f.status === 'cancelled' || !inRange(f.dueDate, range)) continue;
    if (!isFollowUpTargetAlive(f, custRows, leadRows)) continue;
    const name = f.customerId ? custRows.get(f.customerId)?.fullName : f.leadId ? leadRows.get(f.leadId)?.name : '';
    out.push({ key: `f${f.id}`, date: f.dueDate, time: f.dueTime, title: `پیگیری ${name ?? ''}`, kind: 'follow_up', done: !isFollowUpActive(f), target: { type: 'follow_up', id: f.id } });
  }
  const paidInst = paidByInstallment(d.transactions);
  for (const p of d.installment_plans) {
    if (p.deletedAt || p.cancelledAt) continue;
    for (const i of planSummary(p, d.installments, paidInst, today).items) {
      if (!inRange(i.dueDate, range)) continue;
      out.push({ key: `i${i.id}`, date: i.dueDate, time: null, title: `قسط ${faDigits(i.seq)}: ${p.title}`, kind: 'installment', done: i.remaining === 0, target: { type: 'installment_plan', id: p.id } });
    }
  }
  const paidOb = paidByObligation(d.transactions);
  for (const o of d.obligations) {
    if (o.deletedAt || o.cancelledAt || !o.dueDate || !inRange(o.dueDate, range)) continue;
    const s = obligationSummary(o, paidOb.get(o.id) ?? 0, today);
    out.push({
      key: `o${o.id}`,
      date: o.dueDate,
      time: null,
      title: `${o.direction === 'receivable' ? 'دریافت از' : 'پرداخت به'} ${o.counterpartyName}`,
      kind: 'payment',
      done: s.remaining === 0,
      target: { type: 'obligation', id: o.id },
    });
  }
  // growth: history in range + projected future occurrences
  const acts = new Map(d.growth_activities.map((a) => [a.id, a]));
  for (const o of d.growth_occurrences) {
    if (o.status !== 'done' || !inRange(o.dueDate, range)) continue;
    const a = acts.get(o.activityId);
    if (!a) continue;
    out.push({ key: `go${o.id}`, date: o.dueDate, time: null, title: a.title, kind: 'growth', done: true, target: { type: 'growth', id: a.id } });
  }
  for (const a of d.growth_activities) {
    if (a.deletedAt || !a.isActive) continue;
    let date = a.nextDueDate;
    let guard = 0;
    // enough steps to project a daily activity several years ahead
    while (date <= range.to && guard++ < 5000) {
      if (date >= range.from) out.push({ key: `g${a.id}${date}`, date, time: null, title: a.title, kind: 'growth', done: false, target: { type: 'growth', id: a.id } });
      date = stepRecurrence(date, { frequency: a.frequency, intervalDays: a.intervalDays });
    }
  }
  const linkOpen = reminderLinkGuard(d, today);
  for (const r of d.reminders) {
    if (r.deletedAt || r.status === 'dismissed') continue;
    if (isReminderActive(r) && !linkOpen(r)) continue; // reminder of a completed / paid / deleted item
    let date = reminderDay(r);
    let guard = 0;
    const active = isReminderActive(r);
    do {
      if (inRange(date, range)) out.push({ key: `r${r.id}${date}`, date, time: r.time, title: r.title, kind: 'reminder', done: !active, target: { type: 'reminder', id: r.id } });
      if (r.repeat === 'none' || !active) break;
      date = r.repeat === 'daily' ? addDays(date, 1) : r.repeat === 'weekly' ? addDays(date, 7) : r.repeat === 'monthly' ? addMonths(date, 1) : addMonths(date, 12);
    } while (date <= range.to && guard++ < 5000);
  }
  return out.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : (a.time ?? '99:99').localeCompare(b.time ?? '99:99')));
}
