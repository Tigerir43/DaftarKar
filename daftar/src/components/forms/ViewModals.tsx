import { useMemo } from 'react';
import { Ban, CalendarClock, HandCoins, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { StatusBadge, DueBadge } from '@/components/ui/Badge';
import { KeyValue, Money, DateText, Progress } from '@/components/ui/Display';
import { EmptyState } from '@/components/ui/States';
import { useData } from '@/store/data';
import { askConfirm, openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { INSTALLMENT_STATUS, OBLIGATION_STATUS, INSTALLMENT_RECURRENCE } from '@/domain/labels';
import { obligationSummary, paidByInstallment, paidByObligation, planSummary } from '@/domain/obligations';
import { faDigits } from '@/lib/digits';
import { toUserMessage } from '@/lib/errors';
import { setObligationCancelled, setPlanCancelled, updateInstallmentDueDate } from '@/services/obligations';
import { softDelete } from '@/services/trash';
import { JalaliCalendar } from '@/components/ui/DatePicker';
import * as Popover from '@radix-ui/react-popover';
import type { FormRequest } from './types';

type Props<T extends FormRequest['type']> = { req: Extract<FormRequest, { type: T }>; close: () => void };

export function ObligationView({ req, close }: Props<'obligation_view'>) {
  const today = useToday();
  const ob = useData((s) => s.obligations.find((o) => o.id === req.id));
  const txs = useData((s) => s.transactions);
  const accounts = useData((s) => s.accounts);
  const customers = useData((s) => s.customers);
  const projects = useData((s) => s.projects);
  const summary = useMemo(() => (ob ? obligationSummary(ob, paidByObligation(txs).get(ob.id) ?? 0, today) : null), [ob, txs, today]);
  const payments = useMemo(() => txs.filter((t) => !t.deletedAt && t.obligationId === req.id).sort((a, b) => (a.date < b.date ? 1 : -1)), [txs, req.id]);
  if (!ob || !summary) return null;
  const isRec = ob.direction === 'receivable';
  const pct = ob.amount ? (summary.paid / ob.amount) * 100 : 0;
  return (
    <Modal
      open
      onOpenChange={(o) => !o && close()}
      title={ob.title || `${isRec ? 'طلب از' : 'بدهی به'} ${ob.counterpartyName}`}
      description={isRec ? 'مطالبه (دیگران به من بدهکارند)' : 'بدهی (من بدهکارم)'}
      icon={<HandCoins className="size-5" />}
      size="lg"
      footer={
        <>
          <div className="me-auto flex flex-wrap gap-2">
            <Button
              variant="ghost"
              size="sm"
              icon={ob.cancelledAt ? <RotateCcw className="size-4" /> : <Ban className="size-4" />}
              onClick={() =>
                ob.cancelledAt
                  ? setObligationCancelled(ob.id, false).then(() => toast.success('دوباره فعال شد'))
                  : askConfirm({
                      title: 'لغو این مورد',
                      message: 'مانده این مورد دیگر در مطالبات/بدهی‌ها حساب نمی‌شود. پرداخت‌های ثبت‌شده حفظ می‌شوند.',
                      confirmLabel: 'لغو کن',
                      onConfirm: () => setObligationCancelled(ob.id, true),
                    })
              }
            >
              {ob.cancelledAt ? 'فعال‌سازی دوباره' : 'لغو'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-danger"
              icon={<Trash2 className="size-4" />}
              onClick={() =>
                askConfirm({
                  title: 'حذف',
                  message: 'این مورد به سطل بازیافت منتقل می‌شود. پرداخت‌های ثبت‌شده به عنوان تراکنش باقی می‌مانند.',
                  confirmLabel: 'حذف',
                  tone: 'danger',
                  onConfirm: async () => {
                    await softDelete('obligations', ob.id);
                    close();
                  },
                })
              }
            >
              حذف
            </Button>
          </div>
          <Button icon={<Pencil className="size-4" />} onClick={() => openForm({ type: 'obligation', id: ob.id })}>
            ویرایش
          </Button>
          {summary.remaining > 0 && (
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'obligation_payment', obligationId: ob.id })}>
              {isRec ? 'ثبت دریافت' : 'ثبت پرداخت'}
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <StatusBadge def={OBLIGATION_STATUS[summary.status]} />
            {summary.remaining > 0 && <DueBadge date={ob.dueDate} today={today} />}
          </div>
          <Progress value={pct} tone={summary.status === 'paid' ? 'success' : summary.status === 'overdue' ? 'danger' : 'primary'} label="درصد تسویه" />
          <dl className="mt-3 divide-y divide-line">
            <KeyValue label="مبلغ کل"><Money amount={ob.amount} /></KeyValue>
            <KeyValue label={isRec ? 'دریافت‌شده' : 'پرداخت‌شده'}><Money amount={summary.paid} tone="income" /></KeyValue>
            <KeyValue label="مانده"><Money amount={summary.remaining} className="font-bold" /></KeyValue>
            <KeyValue label="سررسید"><DateText date={ob.dueDate} /></KeyValue>
            <KeyValue label="طرف حساب">{ob.customerId ? customers.find((c) => c.id === ob.customerId)?.fullName ?? ob.counterpartyName : ob.counterpartyName}</KeyValue>
            {ob.projectId && <KeyValue label="پروژه">{projects.find((p) => p.id === ob.projectId)?.name}</KeyValue>}
          </dl>
          {ob.notes && <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm whitespace-pre-wrap">{ob.notes}</p>}
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold">سابقه پرداخت‌ها</h3>
          {payments.length === 0 ? (
            <EmptyState compact title="هنوز پرداختی ثبت نشده است" />
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {payments.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => openForm({ type: 'transaction', id: t.id })} className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-start text-sm hover:bg-surface-2">
                    <span>
                      <DateText date={t.date} />
                      <span className="block text-xs text-fg-subtle">{accounts.find((a) => a.id === t.accountId)?.name}</span>
                    </span>
                    <Money amount={t.amount} className="font-medium" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function InstallmentPlanView({ req, close }: Props<'installment_plan_view'>) {
  const today = useToday();
  const plan = useData((s) => s.installment_plans.find((p) => p.id === req.id));
  const installments = useData((s) => s.installments);
  const txs = useData((s) => s.transactions);
  const s = useMemo(() => (plan ? planSummary(plan, installments, paidByInstallment(txs), today) : null), [plan, installments, txs, today]);
  if (!plan || !s) return null;
  const isRec = plan.direction === 'receivable';
  return (
    <Modal
      open
      onOpenChange={(o) => !o && close()}
      title={plan.title}
      description={`${isRec ? 'دریافتی از' : 'پرداختی به'} ${plan.counterpartyName} · ${faDigits(plan.count)} قسط ${INSTALLMENT_RECURRENCE[plan.recurrence]}`}
      icon={<CalendarClock className="size-5" />}
      size="xl"
      footer={
        <>
          <div className="me-auto flex flex-wrap gap-2">
            <Button
              variant="ghost"
              size="sm"
              icon={plan.cancelledAt ? <RotateCcw className="size-4" /> : <Ban className="size-4" />}
              onClick={() =>
                plan.cancelledAt
                  ? setPlanCancelled(plan.id, false)
                  : askConfirm({ title: 'لغو طرح اقساط', message: 'اقساط باقی‌مانده دیگر در بدهی/مطالبات حساب نمی‌شوند. پرداخت‌های انجام‌شده حفظ می‌شوند.', confirmLabel: 'لغو طرح', onConfirm: () => setPlanCancelled(plan.id, true) })
              }
            >
              {plan.cancelledAt ? 'فعال‌سازی دوباره' : 'لغو طرح'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-danger"
              icon={<Trash2 className="size-4" />}
              onClick={() =>
                askConfirm({
                  title: 'حذف طرح اقساط',
                  message: 'طرح به سطل بازیافت منتقل می‌شود. تراکنش‌های پرداخت‌شده حذف نمی‌شوند.',
                  confirmLabel: 'حذف',
                  tone: 'danger',
                  onConfirm: async () => {
                    await softDelete('installment_plans', plan.id);
                    close();
                  },
                })
              }
            >
              حذف
            </Button>
          </div>
          <Button icon={<Pencil className="size-4" />} onClick={() => openForm({ type: 'installment_plan', id: plan.id })}>
            ویرایش
          </Button>
          {s.next && (
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'installment_payment', installmentId: s.next!.id })}>
              {isRec ? 'دریافت' : 'پرداخت'} قسط {faDigits(s.next.seq)}
            </Button>
          )}
        </>
      }
    >
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Mini label="مبلغ کل" value={<Money amount={plan.totalAmount} />} />
        <Mini label={isRec ? 'دریافت‌شده' : 'پرداخت‌شده'} value={<Money amount={s.paidAmount} />} />
        <Mini label="مانده" value={<Money amount={s.remainingAmount} />} />
        <Mini label="اقساط" value={`${faDigits(s.paidCount)} از ${faDigits(plan.count)} پرداخت شده`} />
      </div>
      <Progress value={(s.paidCount / plan.count) * 100} tone={s.overdueCount ? 'danger' : 'success'} label="پیشرفت پرداخت اقساط" className="mb-4" />
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-sm">
          <thead className="bg-surface-2 text-xs text-fg-subtle">
            <tr>
              <th className="px-3 py-2 text-start font-medium">قسط</th>
              <th className="px-3 py-2 text-start font-medium">سررسید</th>
              <th className="px-3 py-2 text-start font-medium">مبلغ</th>
              <th className="px-3 py-2 text-start font-medium">پرداخت‌شده</th>
              <th className="px-3 py-2 text-start font-medium">وضعیت</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {s.items.map((i) => (
              <tr key={i.id} className="border-t border-line">
                <td className="num px-3 py-2">{faDigits(i.seq)}</td>
                <td className="px-3 py-2">
                  <DateText date={i.dueDate} />
                  {i.remaining > 0 && !plan.cancelledAt && <span className="block text-xs text-fg-subtle">{i.daysToDue >= 0 ? `${faDigits(i.daysToDue)} روز مانده` : `${faDigits(-i.daysToDue)} روز گذشته`}</span>}
                </td>
                <td className="px-3 py-2"><Money amount={i.amount} /></td>
                <td className="px-3 py-2"><Money amount={i.paid} /></td>
                <td className="px-3 py-2"><StatusBadge def={INSTALLMENT_STATUS[i.status]} /></td>
                <td className="px-3 py-2 text-end">
                  {i.remaining > 0 && !plan.cancelledAt && (
                    <div className="flex justify-end gap-1">
                      <ChangeDate installmentId={i.id} date={i.dueDate} />
                      <Button size="sm" variant="soft" onClick={() => openForm({ type: 'installment_payment', installmentId: i.id })}>
                        {isRec ? 'دریافت' : 'پرداخت'}
                      </Button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {plan.notes && <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm whitespace-pre-wrap">{plan.notes}</p>}
    </Modal>
  );
}

function ChangeDate({ installmentId, date }: { installmentId: string; date: string }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button size="sm" variant="ghost">تغییر تاریخ</Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="z-[70] w-72 rounded-2xl border border-line bg-surface p-3 shadow-pop" dir="rtl" sideOffset={6}>
          <JalaliCalendar
            value={date}
            onSelect={(d) =>
              updateInstallmentDueDate(installmentId, d)
                .then(() => toast.success('تاریخ قسط تغییر کرد'))
                .catch((e) => toast.error(toUserMessage(e)))
            }
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Mini({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3">
      <div className="text-xs text-fg-subtle">{label}</div>
      <div className="mt-1 text-sm font-semibold">{value}</div>
    </div>
  );
}

