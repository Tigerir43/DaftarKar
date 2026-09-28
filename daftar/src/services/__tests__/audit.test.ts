/**
 * Regression tests for issues found in the production-readiness audit.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { DaftarDB } from '@/db/db';
import { DATA_TABLES } from '@/db/db';
import { accountBalances, totalBalance } from '@/domain/finance';
import { obligationSummary, obligationTotals, paidByObligation } from '@/domain/obligations';
import { computeAttention } from '@/domain/attention';
import { liveFollowUps, reminderLinkGuard } from '@/domain/links';
import { customerReport, projectReport } from '@/domain/reports';
import { projectFinance, projectFinanceIndex, projectProgress, projectProgressIndex } from '@/domain/projects';
import { nextFollowUp, nextFollowUpIndex } from '@/domain/crm';
import { globalSearch } from '@/domain/search';
import { matchesQuery } from '@/lib/text';
import { addDays, localDateOf, todayISO } from '@/lib/dates';
import { createAccount, createTransaction, deleteTransaction, restoreTransaction, updateTransaction } from '../finance';
import { createInstallmentPlan, createObligation, payInstallment, recordObligationPayment, setObligationCancelled, setPlanCancelled } from '../obligations';
import { convertLeadToCustomer, createCustomer, createFollowUp, createLead } from '../crm';
import { createProject, createTask, setProjectStatus, setTaskStatus } from '../projects';
import { completeReminder, setEntityReminder, setPlanReminder } from '../reminders';
import { createGrowthActivity, resolveGrowthActivity } from '../growth';
import { exportBackup, importBackup, validateBackup } from '../backup';
import { purge, softDelete, restore, emptyTrash } from '../trash';
import { ensureDefaults } from '@/db/defaults';
import { freshDb } from '@/test/helpers';

let db: DaftarDB;
const today = todayISO();
const d = (n: number) => addDays(today, n);

beforeEach(async () => {
  db = await freshDb();
});

async function snapshot() {
  const [accounts, transactions, obligations, installment_plans, installments, tasks, projects, follow_ups, customers, leads, growth_activities, reminders, settings] = await Promise.all([
    db.accounts.toArray(),
    db.transactions.toArray(),
    db.obligations.toArray(),
    db.installment_plans.toArray(),
    db.installments.toArray(),
    db.tasks.toArray(),
    db.projects.toArray(),
    db.follow_ups.toArray(),
    db.customers.toArray(),
    db.leads.toArray(),
    db.growth_activities.toArray(),
    db.reminders.toArray(),
    db.app_settings.get('app'),
  ]);
  return { accounts, transactions, obligations, installment_plans, installments, tasks, projects, follow_ups, customers, leads, growth_activities, reminders, settings: settings! };
}

describe('reminders never outlive their item', () => {
  it('hides reminders of done tasks, completed projects, paid/cancelled obligations, finished plans and deleted items — and shows them again when reopened', async () => {
    const acc = (await db.accounts.toArray())[0];
    const task = await createTask({ title: 'ت', dueDate: d(2) });
    await setEntityReminder('task', task.id, 'تسک', task.dueDate, 2);
    const project = await createProject({ name: 'پ', deadline: d(3) });
    await setEntityReminder('project', project.id, 'پروژه', project.deadline, 3);
    const ob = await createObligation({ direction: 'receivable', counterpartyName: 'ع', amount: 1000, dueDate: d(1) });
    await setEntityReminder('obligation', ob.id, 'طلب', ob.dueDate, 1);
    const ob2 = await createObligation({ direction: 'payable', counterpartyName: 'ب', amount: 500, dueDate: d(1) });
    await setEntityReminder('obligation', ob2.id, 'بدهی', ob2.dueDate, 1);
    const plan = await createInstallmentPlan({ direction: 'payable', title: 'ق', counterpartyName: 'ب', totalAmount: 200, count: 2, firstDueDate: d(1), recurrence: 'weekly' });
    await setPlanReminder(plan.id, 'قسط', 1);

    let s = await snapshot();
    let open = reminderLinkGuard(s, today);
    expect(s.reminders.filter(open)).toHaveLength(5);

    await setTaskStatus(task.id, 'done');
    await setProjectStatus(project.id, 'completed');
    await recordObligationPayment(ob.id, { amount: 1000, date: today, accountId: acc.id });
    await setObligationCancelled(ob2.id, true);
    for (const i of await db.installments.where('planId').equals(plan.id).toArray()) await payInstallment(i.id, { amount: i.amount, date: today, accountId: acc.id });

    s = await snapshot();
    open = reminderLinkGuard(s, today);
    expect(s.reminders.filter(open)).toHaveLength(0);
    // the attention engine / notification center agree
    const attention = computeAttention({ ...s }, d(5));
    expect(attention.filter((a) => a.category === 'reminder')).toHaveLength(0);

    // reopening brings the reminder back
    await setTaskStatus(task.id, 'todo');
    s = await snapshot();
    expect(s.reminders.filter(reminderLinkGuard(s, today)).map((r) => r.entityType)).toEqual(['task']);

    // a task in the recycle bin produces no reminder; restoring it does
    await softDelete('tasks', task.id);
    s = await snapshot();
    expect(s.reminders.filter(reminderLinkGuard(s, today))).toHaveLength(0);
    await restore('tasks', task.id);
    s = await snapshot();
    expect(s.reminders.filter(reminderLinkGuard(s, today))).toHaveLength(1);
  });

  it('installment reminder follows the next unpaid installment through payment, edit, delete and restore — even after it was marked done', async () => {
    const acc = (await db.accounts.toArray())[0];
    const plan = await createInstallmentPlan({ direction: 'payable', title: 'وام', counterpartyName: 'بانک', totalAmount: 300, count: 3, firstDueDate: '2026-10-01', recurrence: 'custom', intervalDays: 10 });
    await setPlanReminder(plan.id, 'قسط', 2);
    const reminder = async () => (await db.reminders.toArray())[0];
    expect((await reminder()).date).toBe('2026-09-29');
    await completeReminder((await reminder()).id, '2026-09-29'); // user acknowledges the first one
    const insts = await db.installments.where('planId').equals(plan.id).sortBy('seq');
    const tx = await payInstallment(insts[0].id, { amount: 100, date: today, accountId: acc.id });
    expect(await reminder()).toMatchObject({ date: '2026-10-09', status: 'active' }); // re-armed for installment 2
    await deleteTransaction(tx.id); // payment reversed → installment 1 is next again
    expect((await reminder()).date).toBe('2026-09-29');
    await restoreTransaction(tx.id);
    expect((await reminder()).date).toBe('2026-10-09');
    await updateTransaction(tx.id, { ...tx, amount: 50 }); // partial → installment 1 still open
    expect((await reminder()).date).toBe('2026-09-29');
  });

  it('plan reminder uses the first *unpaid* installment even when it is overdue', async () => {
    const plan = await createInstallmentPlan({ direction: 'payable', title: 'وام', counterpartyName: 'بانک', totalAmount: 300, count: 3, firstDueDate: d(-20), recurrence: 'custom', intervalDays: 10 });
    await setPlanReminder(plan.id, 'قسط', 1);
    expect((await db.reminders.toArray())[0].date).toBe(d(-21));
  });
});

describe('follow-ups and deleted targets', () => {
  it('follow-ups of deleted customers/leads disappear everywhere; converted-lead follow-ups count as customer follow-ups', async () => {
    const c = await createCustomer({ fullName: 'مشتری' });
    await createFollowUp({ customerId: c.id, dueDate: today });
    const lead = await createLead({ name: 'سرنخ', nextFollowUpDate: today });
    const lead2 = await createLead({ name: 'تبدیل‌شونده', nextFollowUpDate: today });
    await convertLeadToCustomer(lead2.id);
    let s = await snapshot();
    let attention = computeAttention(s, today).filter((a) => a.category.endsWith('followup'));
    expect(attention.map((a) => a.category).sort()).toEqual(['customer_followup', 'customer_followup', 'lead_followup']);
    await softDelete('customers', c.id);
    await softDelete('leads', lead.id);
    s = await snapshot();
    attention = computeAttention(s, today).filter((a) => a.category.endsWith('followup'));
    expect(attention).toHaveLength(1);
    expect(liveFollowUps(s.follow_ups, s.customers, s.leads)).toHaveLength(1);
  });
});

describe('financial edits & restores', () => {
  it('old payments stay editable after the receivable is cancelled; amounts cannot grow past the balance', async () => {
    const acc = (await db.accounts.toArray())[0];
    const ob = await createObligation({ direction: 'receivable', counterpartyName: 'ع', amount: 1000 });
    const tx = await recordObligationPayment(ob.id, { amount: 400, date: today, accountId: acc.id });
    await setObligationCancelled(ob.id, true);
    await updateTransaction(tx.id, { ...tx, description: 'اصلاح شرح' });
    expect((await db.transactions.get(tx.id))!.description).toBe('اصلاح شرح');
    await expect(updateTransaction(tx.id, { ...tx, amount: 500 })).rejects.toThrow('لغو');
    await setObligationCancelled(ob.id, false);
    await expect(updateTransaction(tx.id, { ...tx, amount: 1001 })).rejects.toThrow('مانده');
    await updateTransaction(tx.id, { ...tx, amount: 1000 });
    const paid = paidByObligation(await db.transactions.toArray()).get(ob.id)!;
    expect(obligationSummary((await db.obligations.get(ob.id))!, paid, today)).toMatchObject({ remaining: 0, status: 'paid' });
  });

  it('transactions of a customer/project in the recycle bin can still be edited and restored', async () => {
    const acc = (await db.accounts.toArray())[0];
    const c = await createCustomer({ fullName: 'م' });
    const p = await createProject({ name: 'پ', customerId: c.id });
    const tx = await createTransaction({ type: 'income', amount: 700, date: today, accountId: acc.id, customerId: c.id, projectId: p.id });
    await softDelete('customers', c.id);
    await softDelete('projects', p.id);
    await updateTransaction(tx.id, { ...tx, amount: 800 });
    await deleteTransaction(tx.id);
    await restoreTransaction(tx.id);
    expect((await db.transactions.get(tx.id))!).toMatchObject({ amount: 800, deletedAt: null, customerId: c.id });
    // …but new transactions cannot be attached to trashed records
    await expect(createTransaction({ type: 'income', amount: 1, date: today, accountId: acc.id, customerId: c.id })).rejects.toThrow('مشتری');
  });

  it('restoring a payment that would over-pay is refused', async () => {
    const acc = (await db.accounts.toArray())[0];
    const ob = await createObligation({ direction: 'payable', counterpartyName: 'ب', amount: 1000 });
    const t1 = await recordObligationPayment(ob.id, { amount: 600, date: today, accountId: acc.id });
    await deleteTransaction(t1.id);
    await recordObligationPayment(ob.id, { amount: 1000, date: today, accountId: acc.id });
    await expect(restoreTransaction(t1.id)).rejects.toThrow('مانده');
  });

  it('dashboard, finance and reports use one definition of receivables / payables', async () => {
    const acc = (await db.accounts.toArray())[0];
    await createObligation({ direction: 'receivable', counterpartyName: 'ع', amount: 1000, dueDate: d(-1) });
    const plan = await createInstallmentPlan({ direction: 'receivable', title: 'ق', counterpartyName: 'ع', totalAmount: 900, count: 3, firstDueDate: d(5), recurrence: 'monthly' });
    await createInstallmentPlan({ direction: 'payable', title: 'ل', counterpartyName: 'ف', totalAmount: 600, count: 2, firstDueDate: d(5), recurrence: 'monthly' });
    const cancelled = await createInstallmentPlan({ direction: 'payable', title: 'لغو', counterpartyName: 'ف', totalAmount: 999, count: 1, firstDueDate: d(5), recurrence: 'monthly' });
    await setPlanCancelled(cancelled.id, true);
    const [first] = await db.installments.where('planId').equals(plan.id).sortBy('seq');
    await payInstallment(first.id, { amount: 300, date: today, accountId: acc.id });
    const s = await snapshot();
    const t = obligationTotals(s.obligations, s.installment_plans, s.installments, s.transactions, today);
    expect(t).toMatchObject({ receivable: 1600, payable: 600, receivableObligations: 1000, receivableInstallments: 600, payableInstallments: 600, overdueCount: 1 });
  });

  it('transfers never change the total; balances survive a full backup round-trip', async () => {
    const a = await createAccount({ name: 'A', type: 'card', openingBalance: 5000 });
    const b = await createAccount({ name: 'B', type: 'card', openingBalance: -200 });
    await createTransaction({ type: 'transfer', amount: 1234, date: today, accountId: a.id, toAccountId: b.id });
    await createTransaction({ type: 'income', amount: 1, date: today, accountId: b.id });
    const before = totalBalance(await db.accounts.toArray(), await db.transactions.toArray());
    expect(before).toBe(5000 - 200 + 1);
    const bal = accountBalances(await db.accounts.toArray(), await db.transactions.toArray());
    expect(bal.get(a.id)).toBe(5000 - 1234);
    expect(bal.get(b.id)).toBe(-200 + 1234 + 1);
    expect(Number.isInteger(before)).toBe(true);
  });
});

describe('backup restore safety', () => {
  it('merging the same backup twice creates no duplicates', async () => {
    const acc = (await db.accounts.toArray())[0];
    await createCustomer({ fullName: 'یکتا' });
    await createTransaction({ type: 'income', amount: 10, date: today, accountId: acc.id });
    const b = JSON.parse(JSON.stringify(await exportBackup()));
    await importBackup(validateBackup(b), 'merge');
    await importBackup(validateBackup(b), 'merge');
    expect(await db.customers.count()).toBe(1);
    expect(await db.transactions.count()).toBe(1);
    expect(await db.categories.count()).toBe((b.tables.categories as unknown[]).length);
  });

  it('merging a backup from another device maps clashing accounts/categories so no money disappears', async () => {
    // "device B": its own default accounts & categories (different ids, same names)
    const other = await freshDb();
    const otherAcc = (await other.accounts.toArray()).find((x) => x.type === 'bank')!;
    const otherCat = (await other.categories.toArray()).find((c) => c.kind === 'expense' && c.name === 'تبلیغات')!;
    await createTransaction({ type: 'expense', amount: 250, date: today, accountId: otherAcc.id, categoryId: otherCat.id });
    const backupB = JSON.parse(JSON.stringify(await exportBackup()));

    // "device A"
    db = await freshDb();
    const accA = (await db.accounts.toArray()).find((x) => x.type === 'bank')!;
    const catA = (await db.categories.toArray()).find((c) => c.kind === 'expense' && c.name === 'تبلیغات')!;
    await createTransaction({ type: 'income', amount: 1000, date: today, accountId: accA.id });
    const settingsBefore = await db.app_settings.get('app');
    await importBackup(validateBackup(backupB), 'merge');

    const accounts = await db.accounts.toArray();
    const txs = await db.transactions.toArray();
    expect(accounts).toHaveLength(2); // no duplicate "حساب بانکی اصلی"
    const merged = txs.find((t) => t.amount === 250)!;
    expect(merged.accountId).toBe(accA.id);
    expect(merged.categoryId).toBe(catA.id);
    expect(totalBalance(accounts, txs)).toBe(1000 - 250);
    // current preferences are kept on merge
    expect((await db.app_settings.get('app'))!.defaultAccountId).toBe(settingsBefore!.defaultAccountId);
  });

  it('a failed restore leaves existing data untouched', async () => {
    await createCustomer({ fullName: 'باقی‌مانده' });
    const b = JSON.parse(JSON.stringify(await exportBackup()));
    const v = validateBackup(b);
    // corrupt the validated payload after validation to force a failure inside the write transaction
    (v.data!.tables.customers as unknown[]).push({ ...(v.data!.tables.customers[0] as object) });
    await expect(importBackup(v, 'replace')).rejects.toThrow();
    expect((await db.customers.toArray()).map((c) => c.fullName)).toEqual(['باقی‌مانده']);
    for (const t of DATA_TABLES) expect(await (db[t] as import('dexie').Table).count()).toBeGreaterThanOrEqual(0);
  });

  it('replace with a backup that has no settings re-creates settings without duplicate categories', async () => {
    const b = JSON.parse(JSON.stringify(await exportBackup()));
    b.tables.app_settings = [];
    const v = validateBackup(b);
    expect(v.ok).toBe(true);
    await importBackup(v, 'replace');
    expect(await db.app_settings.get('app')).toBeTruthy();
    expect(await db.categories.count()).toBe((b.tables.categories as unknown[]).length);
  });

  it('ensureDefaults is idempotent even when settings were lost', async () => {
    const cats = await db.categories.count();
    await db.app_settings.clear();
    await ensureDefaults(db);
    expect(await db.categories.count()).toBe(cats);
    expect((await db.app_settings.get('app'))!.defaultAccountId).toBeTruthy();
  });
});

describe('permanent delete (recycle bin)', () => {
  it('purging removes dependents that only existed for the item and keeps money intact', async () => {
    const acc = (await db.accounts.toArray())[0];
    const c = await createCustomer({ fullName: 'حذفی' });
    await createFollowUp({ customerId: c.id, dueDate: today });
    await setEntityReminder('customer', c.id, 'یادآوری', today, 0);
    await createTransaction({ type: 'income', amount: 900, date: today, accountId: acc.id, customerId: c.id });
    const act = await createGrowthActivity({ title: 'پست', frequency: 'daily', nextDueDate: today });
    await resolveGrowthActivity(act.id, 'done', '', today);
    await softDelete('customers', c.id);
    await softDelete('growth_activities', act.id);
    const items = [
      { table: 'customers' as const, id: c.id, title: '', deletedAt: '' },
      { table: 'growth_activities' as const, id: act.id, title: '', deletedAt: '' },
      { table: 'customers' as const, id: c.id, title: '', deletedAt: '' }, // already gone → ignored
    ];
    await emptyTrash(items);
    expect(await db.follow_ups.count()).toBe(0);
    expect(await db.reminders.count()).toBe(0);
    expect(await db.growth_occurrences.count()).toBe(0);
    const txs = await db.transactions.toArray();
    expect(txs[0]).toMatchObject({ amount: 900, customerId: null });
    await expect(purge('customers', c.id)).rejects.toThrow('پیدا نشد');
  });
});

describe('dates: local vs UTC', () => {
  it('uses the local calendar day of a timestamp, not the UTC day', () => {
    const lateNight = new Date(2026, 8, 28, 0, 30); // 00:30 local
    expect(localDateOf(lateNight.toISOString())).toBe('2026-09-28');
  });

  it('customer & project reports count by local day', async () => {
    const c = await createCustomer({ fullName: 'نیمه‌شب' });
    await db.customers.update(c.id, { createdAt: new Date(2026, 8, 28, 0, 15).toISOString() });
    const r = customerReport(await db.customers.toArray(), [], [], [], { from: '2026-09-28', to: '2026-09-28' });
    expect(r.newCustomers).toBe(1);
    const p = await createProject({ name: 'پ', status: 'completed' });
    await db.projects.update(p.id, { completedAt: new Date(2026, 8, 28, 1, 0).toISOString() });
    expect(projectReport(await db.projects.toArray(), [], { from: '2026-09-28', to: '2026-09-28' }, '2026-09-28').completedInRange).toBe(1);
  });
});

describe('indexed list helpers agree with the per-item functions', () => {
  it('project finance / progress and next follow-up', async () => {
    const acc = (await db.accounts.toArray())[0];
    const p1 = await createProject({ name: 'الف', contractValue: 1000 });
    const p2 = await createProject({ name: 'ب', contractValue: null });
    await createTransaction({ type: 'income', amount: 400, date: today, accountId: acc.id, projectId: p1.id });
    await createTransaction({ type: 'expense', amount: 50, date: today, accountId: acc.id, projectId: p1.id });
    const t = await createTask({ title: 'x', projectId: p1.id });
    await createTask({ title: 'y', projectId: p1.id });
    await setTaskStatus(t.id, 'done');
    const [projects, txs, tasks] = await Promise.all([db.projects.toArray(), db.transactions.toArray(), db.tasks.toArray()]);
    const fi = projectFinanceIndex(projects, txs);
    const pi = projectProgressIndex(projects, tasks);
    for (const p of projects) {
      expect(fi.get(p.id)).toEqual(projectFinance(p, txs));
      expect(pi.get(p.id)).toBe(projectProgress(p, tasks));
    }
    expect(pi.get(p2.id)).toBe(0);

    const c = await createCustomer({ fullName: 'ک' });
    await createFollowUp({ customerId: c.id, dueDate: d(5) });
    await createFollowUp({ customerId: c.id, dueDate: d(2) });
    const fus = await db.follow_ups.toArray();
    expect(nextFollowUpIndex(fus).byCustomer.get(c.id)).toBe(nextFollowUp(fus, { customerId: c.id })!.dueDate);
  });
});

describe('search', () => {
  it('matches amounts written with separators and Persian digits, ZWNJ variants and mixed scripts', async () => {
    const acc = (await db.accounts.toArray())[0];
    await createTransaction({ type: 'income', amount: 1_500_000, date: today, accountId: acc.id, description: 'پیش‌پرداخت Website' });
    const data = { ...(await snapshot()), ideas: [], ai_tools: [], notes: [], categories: await db.categories.toArray() };
    for (const q of ['1,500,000', '۱٬۵۰۰٬۰۰۰', '1500000', 'پیشپرداخت', 'website', 'پیش‌پرداخت web']) {
      expect(globalSearch(data, q).transactions, q).toHaveLength(1);
    }
    expect(globalSearch(data, '   ').transactions).toHaveLength(0);
    expect(matchesQuery('علي', 'علی')).toBe(true);
  });
});
