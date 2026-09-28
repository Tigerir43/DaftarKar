import type { Direction, ID, InstallmentPlan, InstallmentRecurrence, Obligation } from '@/db/types';
import { buildInstallments, paidByInstallment, paidByObligation } from '@/domain/obligations';
import { UserError } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import {
  assert,
  clampInt,
  db,
  logActivity,
  newId,
  now,
  optDate,
  optText,
  requireAmount,
  requireDate,
  requireRef,
  requireText,
} from './base';
import { createTransaction } from './finance';
import { syncRelativeReminders } from './reminders';

export interface ObligationInput {
  direction: Direction;
  title?: string;
  counterpartyName: string;
  customerId?: ID | null;
  projectId?: ID | null;
  amount: number;
  dueDate?: string | null;
  notes?: string;
}

async function validateObligation(input: ObligationInput) {
  const d = db();
  assert(input.direction === 'receivable' || input.direction === 'payable', 'نوع نامعتبر است.');
  const customerId = await requireRef(d.customers, input.customerId, 'مشتری');
  let counterpartyName = (input.counterpartyName ?? '').trim();
  if (!counterpartyName && customerId) counterpartyName = (await d.customers.get(customerId))!.fullName;
  counterpartyName = requireText(counterpartyName, 'طرف حساب', 200);
  return {
    direction: input.direction,
    title: optText(input.title, 200),
    counterpartyName,
    customerId,
    projectId: await requireRef(d.projects, input.projectId, 'پروژه'),
    amount: requireAmount(input.amount),
    dueDate: optDate(input.dueDate, 'تاریخ سررسید'),
    notes: optText(input.notes),
  };
}

export async function createObligation(input: ObligationInput): Promise<Obligation> {
  const d = db();
  return d.transaction('rw', [d.obligations, d.customers, d.projects, d.activity_log], async () => {
    const data = await validateObligation(input);
    const ts = now();
    const ob: Obligation = { id: newId(), ...data, cancelledAt: null, createdAt: ts, updatedAt: ts, deletedAt: null };
    await d.obligations.add(ob);
    await logActivity({
      entityType: 'obligation',
      entityId: ob.id,
      action: 'created',
      message: `${ob.direction === 'receivable' ? 'مطالبه' : 'بدهی'} ${formatMoney(ob.amount)} ثبت شد`,
      customerId: ob.customerId,
      projectId: ob.projectId,
    });
    return ob;
  });
}

export async function updateObligation(id: ID, input: ObligationInput): Promise<void> {
  const d = db();
  await d.transaction('rw', [d.obligations, d.customers, d.projects, d.transactions, d.reminders], async () => {
    const existing = await d.obligations.get(id);
    assert(existing && !existing.deletedAt, 'مورد پیدا نشد.');
    const data = await validateObligation(input);
    assert(data.direction === existing.direction, 'نوع مطالبه/بدهی قابل تغییر نیست.');
    const paid = paidByObligation(await d.transactions.where('obligationId').equals(id).toArray()).get(id) ?? 0;
    assert(data.amount >= paid, `مبلغ کل نمی‌تواند کمتر از مبلغ پرداخت‌شده (${formatMoney(paid)}) باشد.`);
    await d.obligations.update(id, { ...data, updatedAt: now() });
    await syncRelativeReminders('obligation', id, data.dueDate);
  });
}

export async function setObligationCancelled(id: ID, cancelled: boolean) {
  await db().obligations.update(id, { cancelledAt: cancelled ? now() : null, updatedAt: now() });
}

export async function recordObligationPayment(
  obligationId: ID,
  p: { amount: number; date: string; accountId: ID; categoryId?: ID | null; description?: string; referenceNumber?: string },
) {
  const d = db();
  const ob = await d.obligations.get(obligationId);
  if (!ob || ob.deletedAt) throw new UserError('مورد پیدا نشد.');
  return createTransaction({
    type: ob.direction === 'receivable' ? 'income' : 'expense',
    amount: p.amount,
    date: p.date,
    accountId: p.accountId,
    categoryId: p.categoryId ?? null,
    description: p.description || `${ob.direction === 'receivable' ? 'دریافت از' : 'پرداخت به'} ${ob.counterpartyName}${ob.title ? ` — ${ob.title}` : ''}`,
    counterparty: ob.counterpartyName,
    customerId: ob.customerId,
    projectId: ob.projectId,
    obligationId: ob.id,
    referenceNumber: p.referenceNumber,
  });
}

// ------------------------------------------------------------------ installments

export interface InstallmentPlanInput {
  direction: Direction;
  title: string;
  counterpartyName: string;
  customerId?: ID | null;
  projectId?: ID | null;
  totalAmount: number;
  count: number;
  firstDueDate: string;
  recurrence: InstallmentRecurrence;
  intervalDays?: number | null;
  notes?: string;
}

async function validatePlan(input: InstallmentPlanInput) {
  const d = db();
  const customerId = await requireRef(d.customers, input.customerId, 'مشتری');
  let counterpartyName = (input.counterpartyName ?? '').trim();
  if (!counterpartyName && customerId) counterpartyName = (await d.customers.get(customerId))!.fullName;
  const count = input.count;
  assert(Number.isInteger(count) && count >= 1 && count <= 360, 'تعداد اقساط باید بین ۱ تا ۳۶۰ باشد.');
  const totalAmount = requireAmount(input.totalAmount, 'مبلغ کل');
  assert(totalAmount >= count, 'مبلغ کل باید حداقل برابر تعداد اقساط باشد.');
  assert(['monthly', 'weekly', 'biweekly', 'custom'].includes(input.recurrence), 'دوره تکرار نامعتبر است.');
  return {
    direction: input.direction,
    title: requireText(input.title, 'عنوان', 200),
    counterpartyName: requireText(counterpartyName, 'طرف حساب', 200),
    customerId,
    projectId: await requireRef(d.projects, input.projectId, 'پروژه'),
    totalAmount,
    count,
    firstDueDate: requireDate(input.firstDueDate, 'تاریخ اولین قسط'),
    recurrence: input.recurrence,
    intervalDays: input.recurrence === 'custom' ? clampInt(input.intervalDays, 1, 365, 30) : null,
    notes: optText(input.notes),
  };
}

export async function createInstallmentPlan(input: InstallmentPlanInput): Promise<InstallmentPlan> {
  const d = db();
  return d.transaction('rw', [d.installment_plans, d.installments, d.customers, d.projects, d.activity_log], async () => {
    const data = await validatePlan(input);
    const ts = now();
    const plan: InstallmentPlan = { id: newId(), ...data, cancelledAt: null, createdAt: ts, updatedAt: ts, deletedAt: null };
    await d.installment_plans.add(plan);
    await d.installments.bulkAdd(buildInstallments(plan, newId, ts));
    await logActivity({
      entityType: 'installment_plan',
      entityId: plan.id,
      action: 'created',
      message: `طرح اقساط «${plan.title}» (${plan.count} قسط، ${formatMoney(plan.totalAmount)}) ثبت شد`,
      customerId: plan.customerId,
      projectId: plan.projectId,
    });
    return plan;
  });
}

/**
 * Updates a plan. If payments were already recorded, amount/count/schedule can no longer change
 * (it would silently rewrite paid history); only descriptive fields are updated.
 */
export async function updateInstallmentPlan(id: ID, input: InstallmentPlanInput): Promise<void> {
  const d = db();
  await d.transaction('rw', [d.installment_plans, d.installments, d.transactions, d.customers, d.projects, d.reminders], async () => {
    const existing = await d.installment_plans.get(id);
    assert(existing && !existing.deletedAt, 'طرح اقساط پیدا نشد.');
    const data = await validatePlan(input);
    assert(data.direction === existing.direction, 'نوع طرح اقساط قابل تغییر نیست.');
    const insts = await d.installments.where('planId').equals(id).toArray();
    const paidMap = paidByInstallment(await d.transactions.where('installmentId').anyOf(insts.map((i) => i.id)).toArray());
    const hasPayments = insts.some((i) => (paidMap.get(i.id) ?? 0) > 0);
    const structural =
      data.totalAmount !== existing.totalAmount ||
      data.count !== existing.count ||
      data.firstDueDate !== existing.firstDueDate ||
      data.recurrence !== existing.recurrence ||
      data.intervalDays !== existing.intervalDays;
    if (structural && hasPayments)
      throw new UserError('برای این طرح پرداخت ثبت شده است؛ مبلغ، تعداد و زمان‌بندی اقساط قابل تغییر نیست. می‌توانید تاریخ هر قسط را جداگانه ویرایش کنید.');
    await d.installment_plans.update(id, { ...data, updatedAt: now() });
    if (structural) {
      await d.installments.where('planId').equals(id).delete();
      await d.installments.bulkAdd(buildInstallments({ id, ...data }, newId, now()));
    }
  });
}

export async function updateInstallmentDueDate(installmentId: ID, dueDate: string) {
  const date = requireDate(dueDate, 'تاریخ سررسید');
  const d = db();
  const inst = await d.installments.get(installmentId);
  assert(inst, 'قسط پیدا نشد.');
  await d.installments.update(installmentId, { dueDate: date, updatedAt: now() });
  await syncPlanReminder(inst.planId);
}

/** Moves the plan's relative reminder to the next unpaid installment (e.g. after a payment). */
export async function syncPlanReminder(planId: ID) {
  const d = db();
  const insts = (await d.installments.where('planId').equals(planId).toArray()).sort((a, b) => a.seq - b.seq);
  const paid = paidByInstallment(await d.transactions.where('installmentId').anyOf(insts.map((i) => i.id)).toArray());
  const next = insts.find((i) => (paid.get(i.id) ?? 0) < i.amount);
  if (next) await syncRelativeReminders('installment_plan', planId, next.dueDate);
}

export async function setPlanCancelled(id: ID, cancelled: boolean) {
  await db().installment_plans.update(id, { cancelledAt: cancelled ? now() : null, updatedAt: now() });
}

export async function payInstallment(
  installmentId: ID,
  p: { amount: number; date: string; accountId: ID; categoryId?: ID | null; referenceNumber?: string },
) {
  const d = db();
  const inst = await d.installments.get(installmentId);
  if (!inst) throw new UserError('قسط پیدا نشد.');
  const plan = await d.installment_plans.get(inst.planId);
  if (!plan || plan.deletedAt) throw new UserError('طرح اقساط پیدا نشد.');
  const tx = await createTransaction({
    type: plan.direction === 'receivable' ? 'income' : 'expense',
    amount: p.amount,
    date: p.date,
    accountId: p.accountId,
    categoryId: p.categoryId ?? null,
    description: `قسط ${inst.seq} از ${plan.count} — ${plan.title}`,
    counterparty: plan.counterpartyName,
    customerId: plan.customerId,
    projectId: plan.projectId,
    installmentId: inst.id,
    referenceNumber: p.referenceNumber,
  });
  await syncPlanReminder(plan.id);
  return tx;
}
