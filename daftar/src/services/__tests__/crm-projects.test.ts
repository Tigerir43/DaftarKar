import { beforeEach, describe, expect, it } from 'vitest';
import type { DaftarDB } from '@/db/db';
import { computeAttention } from '@/domain/attention';
import { customerFinance, followUpBucket, isFollowUpActive, nextFollowUp } from '@/domain/crm';
import { isProjectOverdue, projectDaysRemaining, projectFinance, projectProgress, sortProjectsByUrgency } from '@/domain/projects';
import { bucketTasks, isTaskOverdue } from '@/domain/tasks';
import { customerReport, projectReport } from '@/domain/reports';
import { createAccount, createTransaction } from '../finance';
import {
  cancelFollowUp,
  completeFollowUp,
  convertLeadToCustomer,
  createCustomer,
  createFollowUp,
  createLead,
  logInteraction,
  setLeadStatus,
  snoozeFollowUp,
} from '../crm';
import { createProject, createTask, setProjectStatus, setTaskStatus, snoozeTask, updateProject } from '../projects';
import { convertIdeaToProject, convertIdeaToTask, createIdea } from '../content';
import { freshDb } from '@/test/helpers';
import { addDays, todayISO } from '@/lib/dates';

let db: DaftarDB;
const today = todayISO();
const d = (n: number) => addDays(today, n);

beforeEach(async () => {
  db = await freshDb();
});

describe('leads & customers', () => {
  it('creates a lead with a follow-up and converts it to a customer without re-entry', async () => {
    const channel = (await db.advertising_channels.toArray())[0];
    const lead = await createLead({ name: 'پریسا', phone: '09121112233', business: 'سالن', requestedService: 'سایت', sourceChannelId: channel.id, nextFollowUpDate: d(1) });
    expect(lead.status).toBe('new');
    const fus = await db.follow_ups.where('leadId').equals(lead.id).toArray();
    expect(fus).toHaveLength(1);

    await logInteraction({ leadId: lead.id, date: today, channel: 'call', summary: 'تماس اول' });
    expect((await db.leads.get(lead.id))!.status).toBe('contacted');

    const customer = await convertLeadToCustomer(lead.id);
    expect(customer.fullName).toBe('پریسا');
    expect(customer.mobile).toBe('09121112233');
    expect(customer.businessName).toBe('سالن');
    expect(customer.sourceChannelId).toBe(channel.id);
    expect(customer.leadId).toBe(lead.id);
    const updated = (await db.leads.get(lead.id))!;
    expect(updated.status).toBe('won');
    expect(updated.convertedCustomerId).toBe(customer.id);
    expect(updated.convertedAt).toBeTruthy();
    // follow-ups and history move to the customer
    expect((await db.follow_ups.get(fus[0].id))!.customerId).toBe(customer.id);
    expect((await db.interactions.where('customerId').equals(customer.id).count())).toBe(1);
    await expect(convertLeadToCustomer(lead.id)).rejects.toThrow('قبلاً');
  });

  it('"no follow-up needed" cancels pending follow-ups and blocks new ones', async () => {
    const lead = await createLead({ name: 'امید', nextFollowUpDate: d(2) });
    await setLeadStatus(lead.id, 'no_followup');
    const fus = await db.follow_ups.where('leadId').equals(lead.id).toArray();
    expect(fus.every((f) => f.status === 'cancelled')).toBe(true);
    await expect(createFollowUp({ leadId: lead.id, dueDate: d(3) })).rejects.toThrow('پیگیری');
    // creating a lead directly in that state never generates a follow-up
    const l2 = await createLead({ name: 'x', status: 'no_followup', nextFollowUpDate: d(1) });
    expect(await db.follow_ups.where('leadId').equals(l2.id).count()).toBe(0);
  });

  it('completes a follow-up and schedules the next one', async () => {
    const c = await createCustomer({ fullName: 'علی', mobile: '0912' });
    const f = await createFollowUp({ customerId: c.id, dueDate: d(-1), reason: 'تمدید' });
    expect(followUpBucket(f, today)).toBe('overdue');
    await completeFollowUp(f.id, { result: 'موافقت کرد', nextDate: d(7) });
    const all = await db.follow_ups.where('customerId').equals(c.id).toArray();
    expect(all.find((x) => x.id === f.id)!.status).toBe('done');
    const next = nextFollowUp(all, { customerId: c.id });
    expect(next?.dueDate).toBe(d(7));
    expect((await db.customers.get(c.id))!.lastContactDate).toBe(today);
    await snoozeFollowUp(next!.id, d(9));
    const snoozed = (await db.follow_ups.get(next!.id))!;
    expect(snoozed.status).toBe('snoozed');
    expect(isFollowUpActive(snoozed)).toBe(true);
    await cancelFollowUp(next!.id);
    expect(isFollowUpActive((await db.follow_ups.get(next!.id))!)).toBe(false);
  });

  it('detects duplicate customers by mobile', async () => {
    await createCustomer({ fullName: 'علی', mobile: '09120000000' });
    await expect(createCustomer({ fullName: 'علی دوم', mobile: '09120000000' })).rejects.toThrow('همین شماره');
  });
});

describe('projects & tasks', () => {
  it('calculates days remaining, overdue and urgency ordering', async () => {
    const p1 = await createProject({ name: 'دور', deadline: d(20), priority: 'urgent' });
    const p2 = await createProject({ name: 'نزدیک', deadline: d(2), priority: 'low' });
    const p3 = await createProject({ name: 'عقب', deadline: d(-1), priority: 'low' });
    const p4 = await createProject({ name: 'بدون موعد', priority: 'urgent' });
    const p5 = await createProject({ name: 'نزدیک مهم', deadline: d(2), priority: 'high' });
    expect(projectDaysRemaining(p2, today)).toBe(2);
    expect(isProjectOverdue(p3, today)).toBe(true);
    const sorted = sortProjectsByUrgency([p1, p2, p3, p4, p5], today).map((p) => p.name);
    expect(sorted).toEqual(['عقب', 'نزدیک مهم', 'نزدیک', 'دور', 'بدون موعد']);
    await setProjectStatus(p3.id, 'completed');
    expect(isProjectOverdue((await db.projects.get(p3.id))!, today)).toBe(false);
  });

  it('derives progress from tasks and logs a chronological timeline', async () => {
    const p = await createProject({ name: 'سایت', status: 'negotiation', progressMode: 'tasks' });
    const t1 = await createTask({ title: 'الف', projectId: p.id });
    await createTask({ title: 'ب', projectId: p.id });
    const t3 = await createTask({ title: 'ج', projectId: p.id });
    await setTaskStatus(t1.id, 'done');
    await setTaskStatus(t3.id, 'cancelled');
    const tasks = await db.tasks.toArray();
    expect(projectProgress((await db.projects.get(p.id))!, tasks)).toBe(50);
    await updateProject(p.id, { name: 'سایت', status: 'active', deadline: d(10), progressMode: 'tasks' });
    await setProjectStatus(p.id, 'completed');
    expect(projectProgress((await db.projects.get(p.id))!, tasks)).toBe(100);
    const log = (await db.activity_log.where('projectId').equals(p.id).sortBy('at')).map((l) => l.message);
    expect(log[0]).toBe('پروژه ایجاد شد');
    expect(log).toContain('تسک «الف» انجام شد');
    expect(log).toContain('پروژه شروع شد');
    expect(log.some((m) => m.startsWith('موعد تحویل'))).toBe(true);
    expect(log.at(-1)).toBe('پروژه تکمیل شد');
  });

  it('connects project and finance (revenue ≠ profit)', async () => {
    const acc = await createAccount({ name: 'بانک', type: 'bank', openingBalance: 0 });
    const c = await createCustomer({ fullName: 'مشتری' });
    const p = await createProject({ name: 'پروژه', customerId: c.id, contractValue: 10_000_000, budget: 4_000_000 });
    await createTransaction({ type: 'income', amount: 6_000_000, date: today, accountId: acc.id, projectId: p.id, customerId: c.id });
    await createTransaction({ type: 'expense', amount: 2_000_000, date: today, accountId: acc.id, projectId: p.id });
    const txs = await db.transactions.toArray();
    const f = projectFinance(p, txs);
    expect(f).toMatchObject({ received: 6_000_000, remaining: 4_000_000, expenses: 2_000_000, netRevenue: 4_000_000, estimatedProfit: 8_000_000 });
    expect(f.budgetUsedPercent).toBe(50);
    const cf = customerFinance(c, txs, await db.projects.toArray(), 0);
    expect(cf).toMatchObject({ totalPaid: 6_000_000, totalProjectValue: 10_000_000, outstanding: 4_000_000, projectCount: 1 });
    const rep = projectReport(await db.projects.toArray(), txs, { from: today, to: today }, today);
    expect(rep.totalOutstanding).toBe(4_000_000);
    expect(rep.revenueByProject[0]).toMatchObject({ name: 'پروژه', amount: 6_000_000 });
  });

  it('buckets tasks and snoozes', async () => {
    const t1 = await createTask({ title: 'دیروز', dueDate: d(-1) });
    await createTask({ title: 'امروز', dueDate: today, priority: 'urgent' });
    await createTask({ title: 'فردا', dueDate: d(1) });
    await createTask({ title: 'انجام', dueDate: d(-3), status: 'done' });
    const b = bucketTasks(await db.tasks.toArray(), today);
    expect(b.overdue.map((t) => t.title)).toEqual(['دیروز']);
    expect(b.today.map((t) => t.title)).toEqual(['امروز']);
    expect(b.upcoming.map((t) => t.title)).toEqual(['فردا']);
    expect(isTaskOverdue(t1, today)).toBe(true);
    await snoozeTask(t1.id);
    expect((await db.tasks.get(t1.id))!.dueDate).toBe(d(1));
  });

  it('converts ideas into a project or a task', async () => {
    const idea = await createIdea({ title: 'پکیج کافه' });
    const p = await convertIdeaToProject(idea.id);
    expect(p.name).toBe('پکیج کافه');
    expect((await db.ideas.get(idea.id))!.projectId).toBe(p.id);
    const t = await convertIdeaToTask(idea.id);
    expect(t.ideaId).toBe(idea.id);
    await expect(convertIdeaToProject(idea.id)).rejects.toThrow('قبلاً');
  });
});

describe('reports & attention', () => {
  it('customer report counts leads, wins and conversion rate', async () => {
    const l1 = await createLead({ name: 'a', initialContactDate: today });
    await createLead({ name: 'b', initialContactDate: today, status: 'lost' });
    await createLead({ name: 'c', initialContactDate: today });
    await createLead({ name: 'd', initialContactDate: d(-400) });
    await convertLeadToCustomer(l1.id);
    const r = customerReport(await db.customers.toArray(), await db.leads.toArray(), [], [], { from: d(-5), to: today });
    expect(r).toMatchObject({ totalCustomers: 1, newCustomers: 1, leadCount: 3, wonLeads: 1, lostLeads: 1, openLeads: 1 });
    expect(r.conversionRate).toBeCloseTo(33.33, 1);
  });

  it('prioritises overdue → today → soon with human-readable reasons', async () => {
    await createTask({ title: 'امروز', dueDate: today, priority: 'urgent' });
    await createTask({ title: 'عقب', dueDate: d(-2) });
    await createProject({ name: 'پروژه نزدیک', deadline: d(2) });
    const c = await createCustomer({ fullName: 'مشتری' });
    await createFollowUp({ customerId: c.id, dueDate: today });
    const settings = (await db.app_settings.get('app'))!;
    const items = computeAttention(
      {
        settings,
        tasks: await db.tasks.toArray(),
        projects: await db.projects.toArray(),
        obligations: [],
        installment_plans: [],
        installments: [],
        transactions: [],
        follow_ups: await db.follow_ups.toArray(),
        customers: await db.customers.toArray(),
        leads: [],
        growth_activities: [],
        reminders: [],
      },
      today,
    );
    expect(items.map((i) => i.severity)).toEqual(['overdue', 'today', 'today', 'soon']);
    expect(items[0].reason).toBe('۲ روز از موعد گذشته');
    expect(items[3].reason).toBe('۲ روز تا تحویل');
    expect(items[1].title).toBe('امروز'); // urgent before medium on the same day
  });
});
