import { beforeEach, describe, expect, it } from 'vitest';
import type { DaftarDB } from '@/db/db';
import { accountBalances, categoryBreakdown, periodSummary, totalBalance } from '@/domain/finance';
import { obligationSummary, paidByInstallment, paidByObligation, planSummary } from '@/domain/obligations';
import { cashFlowSeries, monthlySeries } from '@/domain/reports';
import { createAccount, createTransaction, deleteAccount, deleteTransaction, restoreTransaction, updateTransaction } from '../finance';
import {
  createInstallmentPlan,
  createObligation,
  payInstallment,
  recordObligationPayment,
  setPlanCancelled,
  updateInstallmentPlan,
  updateObligation,
} from '../obligations';
import { cat, freshDb } from '@/test/helpers';

let db: DaftarDB;
let a: string;
let b: string;
const today = '2026-09-28';

beforeEach(async () => {
  db = await freshDb();
  a = (await createAccount({ name: 'کارت A', type: 'card', openingBalance: 10_000_000 })).id;
  b = (await createAccount({ name: 'کارت B', type: 'card', openingBalance: 0 })).id;
});

async function balances() {
  const accounts = await db.accounts.toArray();
  const txs = await db.transactions.toArray();
  return { map: accountBalances(accounts, txs), total: totalBalance(accounts, txs), txs };
}

describe('transactions & accounts', () => {
  it('income increases and expense decreases the account', async () => {
    await createTransaction({ type: 'income', amount: 2_000_000, date: today, accountId: a });
    await createTransaction({ type: 'expense', amount: 500_000, date: today, accountId: a, categoryId: await cat(db, 'expense', 'تبلیغات') });
    const { map, total } = await balances();
    expect(map.get(a)).toBe(11_500_000);
    expect(total).toBe(11_500_000);
  });

  it('transfers move money without changing the total', async () => {
    const before = (await balances()).total;
    await createTransaction({ type: 'transfer', amount: 1_000_000, date: today, accountId: a, toAccountId: b });
    const { map, total } = await balances();
    expect(map.get(a)).toBe(9_000_000);
    expect(map.get(b)).toBe(1_000_000);
    expect(total).toBe(before);
    const summary = periodSummary((await balances()).txs, { from: today, to: today });
    expect(summary).toEqual({ income: 0, expense: 0, net: 0 });
  });

  it('rejects invalid values', async () => {
    await expect(createTransaction({ type: 'income', amount: 0, date: today, accountId: a })).rejects.toThrow('مبلغ');
    await expect(createTransaction({ type: 'income', amount: 1.5, date: today, accountId: a })).rejects.toThrow();
    await expect(createTransaction({ type: 'income', amount: -100, date: today, accountId: a })).rejects.toThrow();
    await expect(createTransaction({ type: 'income', amount: 100, date: '2026-02-31', accountId: a })).rejects.toThrow('تاریخ');
    await expect(createTransaction({ type: 'transfer', amount: 100, date: today, accountId: a, toAccountId: a })).rejects.toThrow('یکسان');
    await expect(createTransaction({ type: 'income', amount: 100, date: today, accountId: 'missing' })).rejects.toThrow('حساب');
    await expect(
      createTransaction({ type: 'income', amount: 100, date: today, accountId: a, categoryId: await cat(db, 'expense', 'سایر') }),
    ).rejects.toThrow('دسته');
  });

  it('soft-deleting a transaction updates balances and can be restored', async () => {
    const t = await createTransaction({ type: 'expense', amount: 3_000_000, date: today, accountId: a });
    expect((await balances()).map.get(a)).toBe(7_000_000);
    await deleteTransaction(t.id);
    expect((await balances()).map.get(a)).toBe(10_000_000);
    await restoreTransaction(t.id);
    expect((await balances()).map.get(a)).toBe(7_000_000);
  });

  it('editing a transaction updates all derived numbers', async () => {
    const t = await createTransaction({ type: 'income', amount: 1_000_000, date: today, accountId: a });
    await updateTransaction(t.id, { type: 'income', amount: 4_000_000, date: today, accountId: b });
    const { map } = await balances();
    expect(map.get(a)).toBe(10_000_000);
    expect(map.get(b)).toBe(4_000_000);
  });

  it('protects accounts that have history', async () => {
    await createTransaction({ type: 'income', amount: 1000, date: today, accountId: b });
    await expect(deleteAccount(b)).rejects.toThrow('غیرفعال');
    const c = await createAccount({ name: 'خالی', type: 'cash', openingBalance: 0 });
    await deleteAccount(c.id);
    expect(await db.accounts.get(c.id)).toBeUndefined();
    await expect(createAccount({ name: 'کارت A', type: 'card', openingBalance: 0 })).rejects.toThrow('وجود دارد');
  });

  it('aggregates categories and months', async () => {
    const ads = await cat(db, 'expense', 'تبلیغات');
    const net = await cat(db, 'expense', 'اینترنت');
    await createTransaction({ type: 'expense', amount: 300, date: today, accountId: a, categoryId: ads });
    await createTransaction({ type: 'expense', amount: 200, date: today, accountId: a, categoryId: ads });
    await createTransaction({ type: 'expense', amount: 100, date: today, accountId: a, categoryId: net });
    await createTransaction({ type: 'expense', amount: 999, date: '2026-01-01', accountId: a, categoryId: net });
    const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    const br = categoryBreakdown(await db.transactions.toArray(), 'expense', cats, { from: '2026-09-23', to: '2026-10-22' });
    expect(br.map((x) => [x.name, x.amount])).toEqual([
      ['تبلیغات', 500],
      ['اینترنت', 100],
    ]);
    const months = monthlySeries(await db.transactions.toArray(), { from: '2026-08-23', to: '2026-10-22' });
    expect(months.map((m) => m.expense)).toEqual([0, 600]);
  });

  it('cash-flow running balance ends at the real total', async () => {
    await createTransaction({ type: 'income', amount: 500, date: '2026-09-20', accountId: a });
    await createTransaction({ type: 'expense', amount: 200, date: '2026-09-27', accountId: b });
    await createTransaction({ type: 'transfer', amount: 100, date: '2026-09-27', accountId: a, toAccountId: b });
    const { total } = await balances();
    const accounts = await db.accounts.toArray();
    const series = cashFlowSeries(accounts, await db.transactions.toArray(), { from: '2026-09-01', to: today });
    expect(series.at(-1)!.balance).toBe(total);
    expect(series[0].balance).toBe(10_000_000);
  });
});

describe('receivables & payables', () => {
  it('partial and full payments update remaining and status', async () => {
    const ob = await createObligation({ direction: 'receivable', counterpartyName: 'علی', amount: 10_000_000, dueDate: '2026-10-05' });
    await recordObligationPayment(ob.id, { amount: 4_000_000, date: today, accountId: a });
    let txs = await db.transactions.toArray();
    let s = obligationSummary((await db.obligations.get(ob.id))!, paidByObligation(txs).get(ob.id) ?? 0, today);
    expect(s).toMatchObject({ paid: 4_000_000, remaining: 6_000_000, status: 'partial' });
    await expect(recordObligationPayment(ob.id, { amount: 7_000_000, date: today, accountId: a })).rejects.toThrow('بیشتر از مانده');
    await recordObligationPayment(ob.id, { amount: 6_000_000, date: today, accountId: a });
    txs = await db.transactions.toArray();
    s = obligationSummary((await db.obligations.get(ob.id))!, paidByObligation(txs).get(ob.id) ?? 0, today);
    expect(s).toMatchObject({ paid: 10_000_000, remaining: 0, status: 'paid' });
    // the receivable payments are real income into the account
    expect(accountBalances(await db.accounts.toArray(), txs).get(a)).toBe(20_000_000);
  });

  it('payable payments are expenses; overdue status is derived from date', async () => {
    const ob = await createObligation({ direction: 'payable', counterpartyName: 'هاستینگ', amount: 1_000_000, dueDate: '2026-09-20' });
    const s = obligationSummary(ob, 0, today);
    expect(s.status).toBe('overdue');
    const tx = await recordObligationPayment(ob.id, { amount: 1_000_000, date: today, accountId: a });
    expect(tx.type).toBe('expense');
    await expect(updateObligation(ob.id, { direction: 'payable', counterpartyName: 'هاستینگ', amount: 500_000 })).rejects.toThrow('کمتر');
  });

  it('deleting a payment re-opens the obligation', async () => {
    const ob = await createObligation({ direction: 'receivable', counterpartyName: 'x', amount: 1000 });
    const tx = await recordObligationPayment(ob.id, { amount: 1000, date: today, accountId: a });
    await deleteTransaction(tx.id);
    const paid = paidByObligation(await db.transactions.toArray()).get(ob.id) ?? 0;
    expect(obligationSummary(ob, paid, today)).toMatchObject({ remaining: 1000, status: 'open' });
  });
});

describe('installments', () => {
  it('generates installments that sum to the total with correct dates', async () => {
    const plan = await createInstallmentPlan({
      direction: 'payable',
      title: 'لپ‌تاپ',
      counterpartyName: 'فروشگاه',
      totalAmount: 10_000_000,
      count: 3,
      firstDueDate: '2026-09-23', // 1 Mehr 1405
      recurrence: 'monthly',
    });
    const insts = await db.installments.where('planId').equals(plan.id).sortBy('seq');
    expect(insts.map((i) => i.amount)).toEqual([3_333_333, 3_333_333, 3_333_334]);
    expect(insts.map((i) => i.dueDate)).toEqual(['2026-09-23', '2026-10-23', '2026-11-22']); // 1 Mehr, 1 Aban, 1 Azar
  });

  it('tracks paid / remaining / overdue / next', async () => {
    const plan = await createInstallmentPlan({
      direction: 'receivable',
      title: 'اقساط پروژه',
      counterpartyName: 'مشتری',
      totalAmount: 3_000_000,
      count: 3,
      firstDueDate: '2026-09-01',
      recurrence: 'custom',
      intervalDays: 20,
    });
    const insts = await db.installments.where('planId').equals(plan.id).sortBy('seq');
    expect(insts.map((i) => i.dueDate)).toEqual(['2026-09-01', '2026-09-21', '2026-10-11']);
    await payInstallment(insts[0].id, { amount: 1_000_000, date: '2026-09-01', accountId: a });
    await payInstallment(insts[1].id, { amount: 400_000, date: '2026-09-22', accountId: a });
    await expect(payInstallment(insts[1].id, { amount: 700_000, date: today, accountId: a })).rejects.toThrow('مانده');
    const s = planSummary(plan, insts, paidByInstallment(await db.transactions.toArray()), today);
    expect(s.paidCount).toBe(1);
    expect(s.remainingCount).toBe(2);
    expect(s.paidAmount).toBe(1_400_000);
    expect(s.remainingAmount).toBe(1_600_000);
    expect(s.overdueCount).toBe(1);
    expect(s.next?.seq).toBe(2);
    expect(s.items[1].status).toBe('overdue');
    expect(s.items[2].status).toBe('upcoming');
  });

  it('blocks structural edits after payments; allows them before', async () => {
    const input = { direction: 'payable' as const, title: 'وام', counterpartyName: 'بانک', totalAmount: 1200, count: 12, firstDueDate: today, recurrence: 'monthly' as const };
    const plan = await createInstallmentPlan(input);
    await updateInstallmentPlan(plan.id, { ...input, count: 6 });
    let insts = await db.installments.where('planId').equals(plan.id).toArray();
    expect(insts).toHaveLength(6);
    expect(insts.reduce((s, i) => s + i.amount, 0)).toBe(1200);
    await payInstallment(insts.sort((x, y) => x.seq - y.seq)[0].id, { amount: 200, date: today, accountId: a });
    await expect(updateInstallmentPlan(plan.id, { ...input, count: 4 })).rejects.toThrow('قابل تغییر نیست');
    await updateInstallmentPlan(plan.id, { ...input, count: 6, title: 'وام بانکی' });
    insts = await db.installments.where('planId').equals(plan.id).toArray();
    expect(insts).toHaveLength(6);
  });

  it('cancelled plans have no remaining amount and reject payments', async () => {
    const plan = await createInstallmentPlan({ direction: 'payable', title: 't', counterpartyName: 'c', totalAmount: 300, count: 3, firstDueDate: today, recurrence: 'weekly' });
    await setPlanCancelled(plan.id, true);
    const insts = await db.installments.where('planId').equals(plan.id).toArray();
    const s = planSummary((await db.installment_plans.get(plan.id))!, insts, new Map(), today);
    expect(s.remainingAmount).toBe(0);
    await expect(payInstallment(insts[0].id, { amount: 100, date: today, accountId: a })).rejects.toThrow('لغو');
  });
});

describe('installment reminders', () => {
  it('the plan reminder rolls forward to the next unpaid installment after a payment', async () => {
    const { setEntityReminder } = await import('../reminders');
    const plan = await createInstallmentPlan({ direction: 'payable', title: 'وام', counterpartyName: 'بانک', totalAmount: 300, count: 3, firstDueDate: '2026-10-01', recurrence: 'custom', intervalDays: 10 });
    await setEntityReminder('installment_plan', plan.id, 'قسط', '2026-10-01', 2);
    const insts = await db.installments.where('planId').equals(plan.id).sortBy('seq');
    await payInstallment(insts[0].id, { amount: 100, date: today, accountId: a });
    const r = (await db.reminders.toArray())[0];
    expect(r.date).toBe('2026-10-09'); // 2 days before the 2nd installment (2026-10-11)
  });
});
