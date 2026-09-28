import { useMemo } from 'react';
import { ArrowLeftRight, HandCoins, Landmark, Receipt, TrendingDown, TrendingUp } from 'lucide-react';
import { Field, Input, Select, Switch, Textarea } from '@/components/ui/Field';
import { AmountInput } from '@/components/ui/AmountInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { Combobox } from '@/components/ui/Combobox';
import { Segmented } from '@/components/ui/Page';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Display';
import { useData, useSettings } from '@/store/data';
import { openForm, askConfirm } from '@/store/ui';
import { todayISO, formatJalali } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { formatMoney, splitAmount } from '@/lib/money';
import { generateSchedule } from '@/lib/recurrence';
import { ACCOUNT_TYPE, INSTALLMENT_RECURRENCE, options } from '@/domain/labels';
import { installmentRecurrence, paidByInstallment, paidByObligation } from '@/domain/obligations';
import type { AccountType, Direction, InstallmentRecurrence, TransactionType } from '@/db/types';
import { createAccount, createTransaction, deleteTransaction, updateAccount, updateTransaction, type TransactionInput } from '@/services/finance';
import {
  createInstallmentPlan,
  createObligation,
  payInstallment,
  recordObligationPayment,
  updateInstallmentPlan,
  updateObligation,
} from '@/services/obligations';
import { setEntityReminder } from '@/services/reminders';
import {
  FormModal,
  Grid,
  MoreSection,
  ReminderOffsetSelect,
  useAccountOptions,
  useCampaignOptions,
  useCategoryOptions,
  useCustomerOptions,
  useFormState,
  useProjectOptions,
  useSubmit,
} from './kit';
import type { FormRequest } from './types';

type Props<T extends FormRequest['type']> = { req: Extract<FormRequest, { type: T }>; close: () => void };

// ============================================================ Transaction

const TX_ICON = { income: <TrendingUp className="size-5" />, expense: <TrendingDown className="size-5" />, transfer: <ArrowLeftRight className="size-5" /> };
const TX_TITLE = { income: 'درآمد', expense: 'هزینه', transfer: 'انتقال بین حساب‌ها' };

export function TransactionForm({ req, close }: Props<'transaction'>) {
  const settings = useSettings();
  const existing = useData((s) => (req.id ? s.transactions.find((t) => t.id === req.id) : undefined));
  const obligations = useData((s) => s.obligations);
  const installments = useData((s) => s.installments);
  const projects = useData((s) => s.projects);
  const firstType: TransactionType = existing?.type ?? req.txType ?? req.initial?.type ?? 'income';
  const accountOptions = useAccountOptions(existing?.accountId);
  const defaultAccount = settings.defaultAccountId && accountOptions.some((a) => a.value === settings.defaultAccountId) ? settings.defaultAccountId : (accountOptions[0]?.value ?? '');

  const f = useFormState<TransactionInput>(() =>
    existing
      ? { ...existing }
      : {
          type: firstType,
          amount: 0,
          date: todayISO(),
          accountId: defaultAccount,
          toAccountId: firstType === 'transfer' ? (accountOptions.find((a) => a.value !== defaultAccount)?.value ?? null) : null,
          categoryId: firstType === 'income' ? settings.defaultIncomeCategoryId : firstType === 'expense' ? settings.defaultExpenseCategoryId : null,
          description: '',
          counterparty: '',
          customerId: null,
          projectId: null,
          campaignId: null,
          referenceNumber: '',
          notes: '',
          ...req.initial,
        },
  );
  const v = f.values;
  const catOptions = useCategoryOptions(v.type === 'income' ? 'income' : 'expense', v.categoryId);
  const customerOptions = useCustomerOptions();
  const projectOptions = useProjectOptions(v.customerId);
  const campaignOptions = useCampaignOptions();
  const { busy, error, run } = useSubmit();
  const linked = existing?.obligationId ? obligations.find((o) => o.id === existing.obligationId) : null;
  const linkedInst = existing?.installmentId ? installments.find((i) => i.id === existing.installmentId) : null;
  const locked = !!linked || !!linkedInst;

  function setType(t: TransactionType) {
    f.setValues((p) => ({
      ...p,
      type: t,
      categoryId: t === 'income' ? settings.defaultIncomeCategoryId : t === 'expense' ? settings.defaultExpenseCategoryId : null,
      toAccountId: t === 'transfer' ? (accountOptions.find((a) => a.value !== p.accountId)?.value ?? null) : null,
    }));
  }

  function submit() {
    const errors: typeof f.errors = {};
    if (!v.amount || v.amount <= 0) errors.amount = 'مبلغ را وارد کنید.';
    if (!v.accountId) errors.accountId = 'حساب را انتخاب کنید.';
    if (v.type === 'transfer' && !v.toAccountId) errors.toAccountId = 'حساب مقصد را انتخاب کنید.';
    if (!v.date) errors.date = 'تاریخ را وارد کنید.';
    f.setErrors(errors);
    if (Object.keys(errors).length) return;
    run(async () => {
      if (existing) await updateTransaction(existing.id, v);
      else {
        const t = await createTransaction(v);
        req.onSaved?.(t.id);
      }
      close();
    }, existing ? 'تراکنش ویرایش شد' : `${TX_TITLE[v.type]} ${formatMoney(v.amount)} ثبت شد`);
  }

  return (
    <FormModal
      title={existing ? `ویرایش ${TX_TITLE[v.type]}` : `ثبت ${TX_TITLE[v.type]}`}
      icon={TX_ICON[v.type]}
      onSubmit={submit}
      busy={busy}
      error={error}
      onClose={close}
      extraActions={
        existing && (
          <Button
            variant="ghost"
            className="text-danger"
            onClick={() =>
              askConfirm({
                title: 'حذف تراکنش',
                message: `تراکنش «${existing.description || formatMoney(existing.amount)}» به سطل بازیافت منتقل می‌شود و از موجودی‌ها و گزارش‌ها کسر می‌شود. در صورت نیاز می‌توانید آن را از تنظیمات ← سطل بازیافت بازگردانید.`,
                confirmLabel: 'حذف تراکنش',
                tone: 'danger',
                onConfirm: async () => {
                  await deleteTransaction(existing.id);
                  close();
                },
              })
            }
          >
            حذف
          </Button>
        )
      }
    >
      {!locked && (
        <Segmented
          label="نوع تراکنش"
          value={v.type}
          onChange={setType}
          options={[
            { value: 'income', label: 'درآمد' },
            { value: 'expense', label: 'هزینه' },
            { value: 'transfer', label: 'انتقال' },
          ]}
        />
      )}
      {linked && <p className="rounded-xl bg-info-soft px-3 py-2 text-sm text-info-ink">این تراکنش پرداختِ «{linked.title || linked.counterpartyName}» است.</p>}
      {linkedInst && <p className="rounded-xl bg-info-soft px-3 py-2 text-sm text-info-ink">این تراکنش پرداخت قسط شماره {faDigits(linkedInst.seq)} است.</p>}
      <Field label="مبلغ" required error={f.errors.amount} htmlFor="tx-amount">
        <AmountInput id="tx-amount" value={v.amount || null} onChange={(n) => f.set('amount')(n ?? 0)} invalid={!!f.errors.amount} autoFocus />
      </Field>
      <Grid>
        <Field label="تاریخ" required error={f.errors.date} htmlFor="tx-date">
          <DatePicker id="tx-date" value={v.date} onChange={(d) => f.set('date')(d ?? '')} clearable={false} quick="past" />
        </Field>
        {v.type === 'transfer' ? (
          <Field label="از حساب" required error={f.errors.accountId} htmlFor="tx-acc">
            <Select id="tx-acc" value={v.accountId} options={accountOptions} placeholder="انتخاب حساب" onValueChange={f.set('accountId')} />
          </Field>
        ) : (
          <Field label={v.type === 'income' ? 'واریز به حساب' : 'پرداخت از حساب'} required error={f.errors.accountId} htmlFor="tx-acc">
            <Select id="tx-acc" value={v.accountId} options={accountOptions} placeholder="انتخاب حساب" onValueChange={f.set('accountId')} />
          </Field>
        )}
        {v.type === 'transfer' ? (
          <Field label="به حساب" required error={f.errors.toAccountId} htmlFor="tx-to">
            <Select id="tx-to" value={v.toAccountId ?? ''} options={accountOptions.filter((a) => a.value !== v.accountId)} placeholder="انتخاب حساب مقصد" onValueChange={(x) => f.set('toAccountId')(x || null)} />
          </Field>
        ) : (
          <Field label={v.type === 'income' ? 'دسته / منبع درآمد' : 'دسته هزینه'} htmlFor="tx-cat">
            <Select id="tx-cat" value={v.categoryId ?? ''} options={catOptions} placeholder="بدون دسته" onValueChange={(x) => f.set('categoryId')(x || null)} />
          </Field>
        )}
        <Field label="شرح" htmlFor="tx-desc" className={v.type === 'transfer' ? '' : ''}>
          <Input id="tx-desc" value={v.description ?? ''} onChange={(e) => f.set('description')(e.target.value)} placeholder={v.type === 'income' ? 'مثلاً پیش‌پرداخت پروژه' : v.type === 'expense' ? 'مثلاً تمدید هاست' : 'اختیاری'} />
        </Field>
      </Grid>
      {v.type !== 'transfer' && (
        <MoreSection label="مشتری، پروژه، کمپین و جزئیات (اختیاری)" defaultOpen={!!(v.customerId || v.projectId || v.campaignId)}>
          <Grid>
            <Field label="مشتری">
              <Combobox value={v.customerId ?? null} onChange={f.set('customerId')} options={customerOptions} placeholder="بدون مشتری" />
            </Field>
            <Field label="پروژه">
              <Combobox
                value={v.projectId ?? null}
                onChange={(pid) => {
                  f.set('projectId')(pid);
                  const p = projects.find((x) => x.id === pid);
                  if (p?.customerId && !v.customerId) f.set('customerId')(p.customerId);
                }}
                options={projectOptions}
                placeholder="بدون پروژه"
              />
            </Field>
            {v.type === 'expense' && (
              <Field label="کمپین تبلیغاتی" hint="هزینه در گزارش تبلیغات و هزینه هر سرنخ حساب می‌شود">
                <Combobox
                  value={v.campaignId ?? null}
                  onChange={(cid) => {
                    f.set('campaignId')(cid);
                    if (cid && !v.categoryId && settings.advertisingCategoryId) f.set('categoryId')(settings.advertisingCategoryId);
                  }}
                  options={campaignOptions}
                  placeholder="بدون کمپین"
                />
              </Field>
            )}
            <Field label={v.type === 'income' ? 'پرداخت‌کننده' : 'دریافت‌کننده'}>
              <Input value={v.counterparty ?? ''} onChange={(e) => f.set('counterparty')(e.target.value)} />
            </Field>
            <Field label="شماره پیگیری / مرجع">
              <Input value={v.referenceNumber ?? ''} onChange={(e) => f.set('referenceNumber')(e.target.value)} dir="ltr" className="text-left" />
            </Field>
          </Grid>
          <Field label="یادداشت">
            <Textarea value={v.notes ?? ''} onChange={(e) => f.set('notes')(e.target.value)} rows={2} />
          </Field>
        </MoreSection>
      )}
    </FormModal>
  );
}

// ============================================================ Account

export function AccountForm({ req, close }: Props<'account'>) {
  const existing = useData((s) => (req.id ? s.accounts.find((a) => a.id === req.id) : undefined));
  const f = useFormState({
    name: existing?.name ?? '',
    type: (existing?.type ?? 'bank') as AccountType,
    openingBalance: existing?.openingBalance ?? 0,
    description: existing?.description ?? '',
    isActive: existing?.isActive ?? true,
  });
  const { busy, error, run } = useSubmit();
  const v = f.values;
  function submit() {
    if (!v.name.trim()) return f.setErrors({ name: 'نام حساب را وارد کنید.' });
    run(async () => {
      if (existing) await updateAccount(existing.id, v);
      else {
          const created = await createAccount(v);
          req.onSaved?.(created.id);
        }
      close();
    }, existing ? 'حساب ویرایش شد' : 'حساب جدید ایجاد شد');
  }
  return (
    <FormModal title={existing ? 'ویرایش حساب' : 'حساب جدید'} icon={<Landmark className="size-5" />} onSubmit={submit} busy={busy} error={error} onClose={close} size="sm">
      <Field label="نام حساب" required error={f.errors.name} htmlFor="acc-name">
        <Input id="acc-name" value={v.name} onChange={(e) => f.set('name')(e.target.value)} placeholder="مثلاً کارت ملت" />
      </Field>
      <Field label="نوع حساب" htmlFor="acc-type">
        <Select id="acc-type" value={v.type} options={options(ACCOUNT_TYPE)} onValueChange={(x) => f.set('type')(x as AccountType)} />
      </Field>
      <Field label="موجودی اولیه" hint="موجودی حساب در لحظه شروع ثبت در برنامه. موجودی فعلی به‌طور خودکار از تراکنش‌ها محاسبه می‌شود.">
        <AmountInput value={v.openingBalance} onChange={(n) => f.set('openingBalance')(n ?? 0)} allowNegative />
      </Field>
      <Field label="توضیحات">
        <Textarea value={v.description} onChange={(e) => f.set('description')(e.target.value)} rows={2} />
      </Field>
      <Switch checked={v.isActive} onChange={f.set('isActive')} label="حساب فعال" description="حساب‌های غیرفعال در فرم‌ها نمایش داده نمی‌شوند ولی موجودی‌شان حفظ می‌شود." />
    </FormModal>
  );
}

// ============================================================ Obligation (receivable / payable)

export function ObligationForm({ req, close }: Props<'obligation'>) {
  const settings = useSettings();
  const existing = useData((s) => (req.id ? s.obligations.find((o) => o.id === req.id) : undefined));
  const reminders = useData((s) => s.reminders);
  const customers = useData((s) => s.customers);
  const currentOffset = existing ? (reminders.find((r) => r.entityType === 'obligation' && r.entityId === existing.id && r.offsetDays != null && r.status === 'active' && !r.deletedAt)?.offsetDays ?? null) : settings.reminders.paymentDaysBefore;
  const f = useFormState({
    direction: (existing?.direction ?? req.direction ?? req.initial?.direction ?? 'receivable') as Direction,
    title: existing?.title ?? req.initial?.title ?? '',
    counterpartyName: existing?.counterpartyName ?? req.initial?.counterpartyName ?? '',
    customerId: existing?.customerId ?? req.initial?.customerId ?? null,
    projectId: existing?.projectId ?? req.initial?.projectId ?? null,
    amount: existing?.amount ?? req.initial?.amount ?? 0,
    dueDate: existing?.dueDate ?? req.initial?.dueDate ?? null,
    notes: existing?.notes ?? '',
    reminder: currentOffset as number | null,
  });
  const v = f.values;
  const customerOptions = useCustomerOptions();
  const projectOptions = useProjectOptions(v.customerId);
  const { busy, error, run } = useSubmit();
  const isRec = v.direction === 'receivable';
  function submit() {
    const errors: typeof f.errors = {};
    if (!v.amount) errors.amount = 'مبلغ را وارد کنید.';
    if (!v.counterpartyName.trim() && !v.customerId) errors.counterpartyName = 'طرف حساب را مشخص کنید.';
    f.setErrors(errors);
    if (Object.keys(errors).length) return;
    run(async () => {
      const { reminder, ...input } = v;
      const id = existing ? (await updateObligation(existing.id, input), existing.id) : (await createObligation(input)).id;
      await setEntityReminder('obligation', id, `${isRec ? 'دریافت از' : 'پرداخت به'} ${input.counterpartyName || customers.find((c) => c.id === input.customerId)?.fullName}`, input.dueDate, reminder, 'high');
      req.onSaved?.(id);
      close();
    }, existing ? 'ویرایش شد' : isRec ? 'مطالبه ثبت شد' : 'بدهی ثبت شد');
  }
  return (
    <FormModal title={existing ? (isRec ? 'ویرایش مطالبه' : 'ویرایش بدهی') : isRec ? 'ثبت مطالبه (طلب)' : 'ثبت بدهی'} icon={<HandCoins className="size-5" />} onSubmit={submit} busy={busy} error={error} onClose={close}>
      {!existing && (
        <Segmented
          label="نوع"
          value={v.direction}
          onChange={f.set('direction')}
          options={[
            { value: 'receivable', label: 'دیگران به من بدهکارند' },
            { value: 'payable', label: 'من به دیگران بدهکارم' },
          ]}
        />
      )}
      <Field label="مبلغ کل" required error={f.errors.amount}>
        <AmountInput value={v.amount || null} onChange={(n) => f.set('amount')(n ?? 0)} invalid={!!f.errors.amount} autoFocus />
      </Field>
      <Grid>
        <Field label="مشتری (اختیاری)">
          <Combobox
            value={v.customerId}
            onChange={(id) => {
              f.set('customerId')(id);
              const c = customers.find((x) => x.id === id);
              if (c && !v.counterpartyName) f.set('counterpartyName')(c.fullName);
            }}
            options={customerOptions}
            placeholder="انتخاب از مشتریان"
          />
        </Field>
        <Field label={isRec ? 'بدهکار (طرف حساب)' : 'طلبکار (طرف حساب)'} required={!v.customerId} error={f.errors.counterpartyName}>
          <Input value={v.counterpartyName} onChange={(e) => f.set('counterpartyName')(e.target.value)} placeholder="نام شخص یا شرکت" />
        </Field>
        <Field label="عنوان / بابت">
          <Input value={v.title} onChange={(e) => f.set('title')(e.target.value)} placeholder="مثلاً تسویه پروژه" />
        </Field>
        <Field label="تاریخ سررسید">
          <DatePicker value={v.dueDate} onChange={f.set('dueDate')} />
        </Field>
        <Field label="پروژه مرتبط">
          <Combobox value={v.projectId} onChange={f.set('projectId')} options={projectOptions} placeholder="بدون پروژه" />
        </Field>
        <Field label="یادآوری">
          <ReminderOffsetSelect value={v.reminder} onChange={f.set('reminder')} disabled={!v.dueDate} />
        </Field>
      </Grid>
      <Field label="یادداشت">
        <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} rows={2} />
      </Field>
    </FormModal>
  );
}

// ============================================================ Payments

export function ObligationPaymentForm({ req, close }: Props<'obligation_payment'>) {
  const ob = useData((s) => s.obligations.find((o) => o.id === req.obligationId));
  const txs = useData((s) => s.transactions);
  const settings = useSettings();
  const paid = useMemo(() => paidByObligation(txs).get(req.obligationId) ?? 0, [txs, req.obligationId]);
  const remaining = ob ? Math.max(0, ob.amount - paid) : 0;
  const accounts = useAccountOptions();
  const isRec = ob?.direction === 'receivable';
  const cats = useCategoryOptions(isRec ? 'income' : 'expense');
  const f = useFormState({
    amount: remaining,
    date: todayISO(),
    accountId: settings.defaultAccountId && accounts.some((a) => a.value === settings.defaultAccountId) ? settings.defaultAccountId : (accounts[0]?.value ?? ''),
    categoryId: (isRec ? settings.defaultIncomeCategoryId : settings.defaultExpenseCategoryId) as string | null,
    referenceNumber: '',
  });
  const { busy, error, run } = useSubmit();
  if (!ob) return null;
  const v = f.values;
  return (
    <FormModal
      title={isRec ? 'ثبت دریافت' : 'ثبت پرداخت'}
      description={`${ob.title || ob.counterpartyName} — مانده: ${formatMoney(remaining)}`}
      icon={<Receipt className="size-5" />}
      size="sm"
      onClose={close}
      busy={busy}
      error={error}
      submitLabel={isRec ? 'ثبت دریافت' : 'ثبت پرداخت'}
      onSubmit={() =>
        run(async () => {
          await recordObligationPayment(ob.id, v);
          close();
        }, `${formatMoney(v.amount)} ${isRec ? 'دریافت' : 'پرداخت'} ثبت شد`)
      }
    >
      <Field label="مبلغ" required hint={`حداکثر ${formatMoney(remaining)}`}>
        <AmountInput value={v.amount || null} onChange={(n) => f.set('amount')(n ?? 0)} autoFocus />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="soft" onClick={() => f.set('amount')(remaining)}>
          کل مانده
        </Button>
        <Button size="sm" variant="ghost" onClick={() => f.set('amount')(Math.floor(remaining / 2))}>
          نصف مانده
        </Button>
      </div>
      <Grid>
        <Field label="تاریخ">
          <DatePicker value={v.date} onChange={(d) => f.set('date')(d ?? todayISO())} clearable={false} quick="past" />
        </Field>
        <Field label={isRec ? 'واریز به حساب' : 'پرداخت از حساب'}>
          <Select value={v.accountId} options={accounts} onValueChange={f.set('accountId')} />
        </Field>
        <Field label="دسته">
          <Select value={v.categoryId ?? ''} options={cats} placeholder="بدون دسته" onValueChange={(x) => f.set('categoryId')(x || null)} />
        </Field>
        <Field label="شماره پیگیری">
          <Input value={v.referenceNumber} onChange={(e) => f.set('referenceNumber')(e.target.value)} dir="ltr" className="text-left" />
        </Field>
      </Grid>
    </FormModal>
  );
}

export function InstallmentPaymentForm({ req, close }: Props<'installment_payment'>) {
  const inst = useData((s) => s.installments.find((i) => i.id === req.installmentId));
  const plan = useData((s) => (inst ? s.installment_plans.find((p) => p.id === inst.planId) : undefined));
  const txs = useData((s) => s.transactions);
  const settings = useSettings();
  const paid = useMemo(() => paidByInstallment(txs).get(req.installmentId) ?? 0, [txs, req.installmentId]);
  const remaining = inst ? Math.max(0, inst.amount - paid) : 0;
  const accounts = useAccountOptions();
  const isRec = plan?.direction === 'receivable';
  const cats = useCategoryOptions(isRec ? 'income' : 'expense');
  const f = useFormState({
    amount: remaining,
    date: todayISO(),
    accountId: settings.defaultAccountId && accounts.some((a) => a.value === settings.defaultAccountId) ? settings.defaultAccountId : (accounts[0]?.value ?? ''),
    categoryId: (isRec ? settings.defaultIncomeCategoryId : null) as string | null,
    referenceNumber: '',
  });
  const { busy, error, run } = useSubmit();
  if (!inst || !plan) return null;
  const v = f.values;
  return (
    <FormModal
      title={`${isRec ? 'دریافت' : 'پرداخت'} قسط ${faDigits(inst.seq)} از ${faDigits(plan.count)}`}
      description={`${plan.title} — سررسید ${formatJalali(inst.dueDate)} — مانده ${formatMoney(remaining)}`}
      icon={<Receipt className="size-5" />}
      size="sm"
      onClose={close}
      busy={busy}
      error={error}
      onSubmit={() =>
        run(async () => {
          await payInstallment(inst.id, v);
          close();
        }, `قسط ${faDigits(inst.seq)} ثبت شد`)
      }
    >
      <Field label="مبلغ" required>
        <AmountInput value={v.amount || null} onChange={(n) => f.set('amount')(n ?? 0)} autoFocus />
      </Field>
      <Grid>
        <Field label="تاریخ">
          <DatePicker value={v.date} onChange={(d) => f.set('date')(d ?? todayISO())} clearable={false} quick="past" />
        </Field>
        <Field label={isRec ? 'واریز به حساب' : 'پرداخت از حساب'}>
          <Select value={v.accountId} options={accounts} onValueChange={f.set('accountId')} />
        </Field>
        <Field label="دسته">
          <Select value={v.categoryId ?? ''} options={cats} placeholder="بدون دسته" onValueChange={(x) => f.set('categoryId')(x || null)} />
        </Field>
        <Field label="شماره پیگیری">
          <Input value={v.referenceNumber} onChange={(e) => f.set('referenceNumber')(e.target.value)} dir="ltr" className="text-left" />
        </Field>
      </Grid>
    </FormModal>
  );
}

// ============================================================ Installment plan

export function InstallmentPlanForm({ req, close }: Props<'installment_plan'>) {
  const settings = useSettings();
  const existing = useData((s) => (req.id ? s.installment_plans.find((p) => p.id === req.id) : undefined));
  const reminders = useData((s) => s.reminders);
  const customers = useData((s) => s.customers);
  const currentOffset = existing
    ? (reminders.find((r) => r.entityType === 'installment_plan' && r.entityId === existing.id && r.offsetDays != null && r.status === 'active' && !r.deletedAt)?.offsetDays ?? null)
    : null;
  const f = useFormState({
    direction: (existing?.direction ?? req.direction ?? 'payable') as Direction,
    title: existing?.title ?? '',
    counterpartyName: existing?.counterpartyName ?? '',
    customerId: existing?.customerId ?? req.initial?.customerId ?? null,
    projectId: existing?.projectId ?? req.initial?.projectId ?? null,
    totalAmount: existing?.totalAmount ?? 0,
    count: existing?.count ?? 12,
    firstDueDate: existing?.firstDueDate ?? todayISO(),
    recurrence: (existing?.recurrence ?? 'monthly') as InstallmentRecurrence,
    intervalDays: existing?.intervalDays ?? 30,
    notes: existing?.notes ?? '',
    amountMode: 'total' as 'total' | 'per',
    perAmount: existing ? Math.floor(existing.totalAmount / existing.count) : 0,
    reminder: currentOffset,
  });
  const v = f.values;
  const customerOptions = useCustomerOptions();
  const projectOptions = useProjectOptions(v.customerId);
  const { busy, error, run } = useSubmit();
  const total = v.amountMode === 'per' ? v.perAmount * v.count : v.totalAmount;
  const preview = useMemo(() => {
    if (!total || v.count < 1 || v.count > 360 || total < v.count) return null;
    const amounts = splitAmount(total, v.count);
    const dates = generateSchedule(v.firstDueDate, v.count, installmentRecurrence({ recurrence: v.recurrence, intervalDays: v.intervalDays }));
    return amounts.map((a, i) => ({ a, d: dates[i], i: i + 1 }));
  }, [total, v.count, v.firstDueDate, v.recurrence, v.intervalDays]);

  function submit() {
    const errors: typeof f.errors = {};
    if (!v.title.trim()) errors.title = 'عنوان را وارد کنید.';
    if (!total) errors.totalAmount = 'مبلغ را وارد کنید.';
    if (!v.counterpartyName.trim() && !v.customerId) errors.counterpartyName = 'طرف حساب را مشخص کنید.';
    f.setErrors(errors);
    if (Object.keys(errors).length) return;
    run(async () => {
      const input = { ...v, totalAmount: total };
      const id = existing ? (await updateInstallmentPlan(existing.id, input), existing.id) : (await createInstallmentPlan(input)).id;
      // a relative reminder per plan tracks the next unpaid installment (kept in sync on the installments page)
      const firstOpen = preview?.find((p) => p.d >= todayISO())?.d ?? null;
      await setEntityReminder('installment_plan', id, `قسط: ${v.title}`, firstOpen, v.reminder, 'high');
      close();
    }, existing ? 'طرح اقساط ویرایش شد' : 'طرح اقساط ایجاد شد و اقساط به‌طور خودکار ساخته شدند');
  }

  return (
    <FormModal title={existing ? 'ویرایش طرح اقساط' : 'طرح اقساط جدید'} icon={<Receipt className="size-5" />} onSubmit={submit} busy={busy} error={error} onClose={close} size="lg">
      {!existing && (
        <Segmented
          label="نوع اقساط"
          value={v.direction}
          onChange={f.set('direction')}
          options={[
            { value: 'payable', label: 'اقساطی که پرداخت می‌کنم' },
            { value: 'receivable', label: 'اقساطی که دریافت می‌کنم' },
          ]}
        />
      )}
      <Grid>
        <Field label="عنوان" required error={f.errors.title}>
          <Input value={v.title} onChange={(e) => f.set('title')(e.target.value)} placeholder="مثلاً اقساط خرید لپ‌تاپ" autoFocus />
        </Field>
        <Field label="مشتری (اختیاری)">
          <Combobox
            value={v.customerId}
            onChange={(id) => {
              f.set('customerId')(id);
              const c = customers.find((x) => x.id === id);
              if (c && !v.counterpartyName) f.set('counterpartyName')(c.fullName);
            }}
            options={customerOptions}
            placeholder="انتخاب از مشتریان"
          />
        </Field>
        <Field label="طرف حساب" required={!v.customerId} error={f.errors.counterpartyName}>
          <Input value={v.counterpartyName} onChange={(e) => f.set('counterpartyName')(e.target.value)} placeholder="بانک، فروشگاه، شخص…" />
        </Field>
        <Field label="پروژه مرتبط">
          <Combobox value={v.projectId} onChange={f.set('projectId')} options={projectOptions} placeholder="بدون پروژه" />
        </Field>
      </Grid>
      <div className="rounded-2xl border border-line p-4">
        <Segmented
          size="sm"
          label="روش ورود مبلغ"
          value={v.amountMode}
          onChange={f.set('amountMode')}
          options={[
            { value: 'total', label: 'مبلغ کل' },
            { value: 'per', label: 'مبلغ هر قسط' },
          ]}
        />
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {v.amountMode === 'total' ? (
            <Field label="مبلغ کل" required error={f.errors.totalAmount}>
              <AmountInput value={v.totalAmount || null} onChange={(n) => f.set('totalAmount')(n ?? 0)} />
            </Field>
          ) : (
            <Field label="مبلغ هر قسط" required error={f.errors.totalAmount} hint={total ? `جمع: ${formatMoney(total)}` : undefined}>
              <AmountInput value={v.perAmount || null} onChange={(n) => f.set('perAmount')(n ?? 0)} />
            </Field>
          )}
          <Field label="تعداد اقساط" required>
            <Input type="number" min={1} max={360} value={v.count} onChange={(e) => f.set('count')(Math.max(1, Math.min(360, Number(e.target.value) || 1)))} dir="ltr" className="num text-left" />
          </Field>
          <Field label="سررسید اولین قسط" required>
            <DatePicker value={v.firstDueDate} onChange={(d) => f.set('firstDueDate')(d ?? todayISO())} clearable={false} />
          </Field>
          <Field label="دوره تکرار">
            <Select value={v.recurrence} options={options(INSTALLMENT_RECURRENCE)} onValueChange={(x) => f.set('recurrence')(x as InstallmentRecurrence)} />
          </Field>
          {v.recurrence === 'custom' && (
            <Field label="فاصله اقساط (روز)">
              <Input type="number" min={1} max={365} value={v.intervalDays ?? 30} onChange={(e) => f.set('intervalDays')(Number(e.target.value) || 1)} dir="ltr" className="num text-left" />
            </Field>
          )}
          <Field label="یادآوری قسط بعدی" hint={`پیش‌فرض تنظیمات: ${faDigits(settings.reminders.installmentDaysBefore)} روز قبل (در اعلان‌ها)`}>
            <ReminderOffsetSelect value={v.reminder} onChange={f.set('reminder')} />
          </Field>
        </div>
        {preview && (
          <div className="mt-4 rounded-xl bg-surface-2 p-3 text-sm">
            <div className="mb-2 font-medium">پیش‌نمایش اقساط</div>
            <ul className="space-y-1">
              {(preview.length > 5 ? [...preview.slice(0, 3), null, preview[preview.length - 1]] : preview).map((p, i) =>
                p ? (
                  <li key={p.i} className="flex justify-between gap-2">
                    <span className="text-fg-muted">
                      قسط {faDigits(p.i)} — {formatJalali(p.d)}
                    </span>
                    <Money amount={p.a} className="font-medium" />
                  </li>
                ) : (
                  <li key={`gap${i}`} className="text-center text-fg-subtle">⋯</li>
                ),
              )}
            </ul>
          </div>
        )}
      </div>
      {existing && <p className="text-xs text-fg-subtle">اگر برای این طرح پرداختی ثبت شده باشد، مبلغ و زمان‌بندی قابل تغییر نیست تا سوابق پرداخت خراب نشود.</p>}
      <Field label="یادداشت">
        <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} rows={2} />
      </Field>
    </FormModal>
  );
}

export function openPayment(obligationId: string) {
  openForm({ type: 'obligation_payment', obligationId });
}

