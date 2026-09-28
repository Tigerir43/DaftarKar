import { useMemo, useState } from 'react';
import { CalendarClock, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { usePaidMaps } from '@/hooks/useDerived';
import { cn } from '@/lib/cn';
import { faDigits } from '@/lib/digits';
import { relativeDay } from '@/lib/dates';
import { INSTALLMENT_RECURRENCE, INSTALLMENT_STATUS } from '@/domain/labels';
import { planSummary } from '@/domain/obligations';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { DateText, Money, Progress } from '@/components/ui/Display';
import { EmptyState } from '@/components/ui/States';
import { Segmented, Toolbar } from '@/components/ui/Page';

export default function Installments() {
  const today = useToday();
  const d = useData(useShallow((s) => ({ plans: s.installment_plans, installments: s.installments })));
  const paid = usePaidMaps();
  const [dir, setDir] = useState<'all' | 'payable' | 'receivable'>('all');
  const [showDone, setShowDone] = useState(false);
  const plans = useMemo(
    () =>
      d.plans
        .filter((p) => !p.deletedAt && (dir === 'all' || p.direction === dir))
        .map((p) => ({ plan: p, s: planSummary(p, d.installments, paid.installments, today) }))
        .sort((a, b) => (a.s.next?.dueDate ?? '9999') .localeCompare(b.s.next?.dueDate ?? '9999')),
    [d.plans, d.installments, paid, today, dir],
  );
  const visible = plans.filter((x) => showDone || (!x.s.done && !x.plan.cancelledAt));
  const upcoming = useMemo(
    () =>
      plans
        .filter((x) => !x.plan.cancelledAt)
        .flatMap((x) => x.s.items.filter((i) => i.remaining > 0).map((i) => ({ ...i, plan: x.plan })))
        .sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
        .slice(0, 10),
    [plans],
  );
  const hidden = plans.length - visible.length;

  return (
    <div>
      <Toolbar>
        <Segmented
          label="نوع اقساط"
          value={dir}
          onChange={setDir}
          options={[
            { value: 'all', label: 'همه' },
            { value: 'payable', label: 'پرداختنی' },
            { value: 'receivable', label: 'دریافتنی' },
          ]}
        />
        {hidden > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setShowDone(!showDone)}>
            {showDone ? 'پنهان کردن تسویه/لغو‌شده‌ها' : `نمایش ${faDigits(hidden)} طرح تسویه/لغو‌شده`}
          </Button>
        )}
        <Button variant="primary" className="ms-auto" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'installment_plan' })}>
          طرح اقساط جدید
        </Button>
      </Toolbar>
      {plans.length === 0 ? (
        <Card>
          <EmptyState icon={<CalendarClock className="size-7" />} title="هنوز طرح اقساطی ثبت نشده است." description="وام، خرید قسطی یا قراردادهایی که مشتری اقساطی پرداخت می‌کند. اقساط به‌صورت خودکار ساخته می‌شوند." action={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'installment_plan' })}>طرح اقساط جدید</Button>} />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="grid content-start gap-4 sm:grid-cols-2 lg:col-span-2">
            {visible.map(({ plan, s }) => (
              <button key={plan.id} type="button" onClick={() => openForm({ type: 'installment_plan_view', id: plan.id })} className={cn('rounded-card border bg-surface p-4 text-start shadow-card transition-colors hover:border-line-strong', s.overdueCount ? 'border-danger/40' : 'border-line')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold">{plan.title}</h3>
                    <p className="truncate text-xs text-fg-subtle">
                      {plan.direction === 'receivable' ? 'دریافت از' : 'پرداخت به'} {plan.counterpartyName} · {INSTALLMENT_RECURRENCE[plan.recurrence]}
                    </p>
                  </div>
                  <Badge tone={plan.direction === 'receivable' ? 'info' : 'orange'}>{plan.direction === 'receivable' ? 'دریافتنی' : 'پرداختنی'}</Badge>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-fg-subtle">
                  <span>
                    {faDigits(s.paidCount)} از {faDigits(plan.count)} قسط
                  </span>
                  <span>
                    مانده <Money amount={s.remainingAmount} className="font-semibold text-fg" />
                  </span>
                </div>
                <Progress value={(s.paidCount / plan.count) * 100} tone={s.overdueCount ? 'danger' : 'success'} className="mt-2" />
                <div className="mt-3 border-t border-line pt-3 text-sm">
                  {plan.cancelledAt ? (
                    <Badge>لغو شده</Badge>
                  ) : s.next ? (
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        قسط بعدی ({faDigits(s.next.seq)}): <DateText date={s.next.dueDate} />
                        <span className={cn('block text-xs', s.next.daysToDue < 0 ? 'text-danger-ink' : 'text-fg-subtle')}>{relativeDay(s.next.dueDate, today)}</span>
                      </span>
                      <Money amount={s.next.remaining} className="font-semibold" />
                    </div>
                  ) : (
                    <Badge tone="success">همه اقساط تسویه شده</Badge>
                  )}
                </div>
              </button>
            ))}
          </div>
          <Card className="self-start">
            <CardHeader title="اقساط پیش رو" description="نزدیک‌ترین سررسیدها" />
            {upcoming.length === 0 ? (
              <EmptyState compact title="قسط پرداخت‌نشده‌ای ندارید" />
            ) : (
              <ul className="divide-y divide-line">
                {upcoming.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {i.plan.title} — {faDigits(i.seq)}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <StatusBadge def={INSTALLMENT_STATUS[i.status]} />
                        <span className="text-xs text-fg-subtle">{relativeDay(i.dueDate, today)}</span>
                      </div>
                    </div>
                    <div className="text-end">
                      <Money amount={i.remaining} className="block text-sm font-semibold" />
                      <Button size="sm" variant="soft" className="mt-1" onClick={() => openForm({ type: 'installment_payment', installmentId: i.id })}>
                        {i.plan.direction === 'receivable' ? 'دریافت' : 'پرداخت'}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
