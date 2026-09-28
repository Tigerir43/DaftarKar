import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { useToday } from '@/hooks/useToday';
import { useBalances, useObligationTotals, usePaidMaps } from '@/hooks/useDerived';
import { diffDays, formatJalali, formatJalaliShort } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { ACCOUNT_TYPE, OBLIGATION_STATUS } from '@/domain/labels';
import { categoryBreakdown, periodSummary } from '@/domain/finance';
import { cashFlowSeries, dailySeries, monthlySeries } from '@/domain/reports';
import { obligationSummary, planSummary } from '@/domain/obligations';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Money, StatCard } from '@/components/ui/Display';
import { StatusBadge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/States';
import { Segmented } from '@/components/ui/Page';
import { AreaChart, BarChart, DonutChart, Legend } from '@/components/charts/Charts';
import { useReportRange } from './ReportsLayout';

const SERIES = [
  { key: 'income', name: 'درآمد', color: 'var(--series-1)' },
  { key: 'expense', name: 'هزینه', color: 'var(--series-2)' },
];

export default function FinancialReport() {
  const { range } = useReportRange();
  const today = useToday();
  const d = useData(useShallow((s) => ({ txs: s.transactions, accounts: s.accounts, categories: s.categories, obligations: s.obligations, plans: s.installment_plans, installments: s.installments })));
  const balances = useBalances();
  const paid = usePaidMaps();
  const long = diffDays(range.to, range.from) > 62;
  const [grain, setGrain] = useState<'day' | 'month'>(long ? 'month' : 'day');
  const effectiveGrain = long && grain === 'day' && diffDays(range.to, range.from) > 120 ? 'month' : grain;
  const summary = useMemo(() => periodSummary(d.txs, range), [d.txs, range]);
  const catMap = useMemo(() => new Map(d.categories.map((c) => [c.id, c])), [d.categories]);
  const series = useMemo(
    () =>
      effectiveGrain === 'month'
        ? monthlySeries(d.txs, range).map((m) => ({ key: m.key, label: m.label.split(' ')[0], tooltipTitle: m.label, values: { income: m.income, expense: m.expense }, net: m.net, fullLabel: m.label }))
        : dailySeries(d.txs, range).map((x) => ({ key: x.key, label: formatJalali(x.date, { year: false }).split(' ')[0], tooltipTitle: formatJalali(x.date, { weekday: true }), values: { income: x.income, expense: x.expense }, net: x.net, fullLabel: formatJalaliShort(x.date) })),
    [d.txs, range, effectiveGrain],
  );
  const cash = useMemo(() => cashFlowSeries(d.accounts, d.txs, range), [d.accounts, d.txs, range]);
  const incomeCats = useMemo(() => categoryBreakdown(d.txs, 'income', catMap, range), [d.txs, catMap, range]);
  const expenseCats = useMemo(() => categoryBreakdown(d.txs, 'expense', catMap, range), [d.txs, catMap, range]);
  const obligations = useMemo(
    () => d.obligations.filter((o) => !o.deletedAt).map((o) => ({ o, s: obligationSummary(o, paid.obligations.get(o.id) ?? 0, today) })).filter((x) => x.s.remaining > 0),
    [d.obligations, paid, today],
  );
  const plans = useMemo(() => d.plans.filter((p) => !p.deletedAt && !p.cancelledAt).map((p) => ({ p, s: planSummary(p, d.installments, paid.installments, today) })), [d.plans, d.installments, paid, today]);
  // same definition as the dashboard: open receivables/payables + remaining installments
  const totals = useObligationTotals();
  const recTotal = totals.receivable;
  const payTotal = totals.payable;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="درآمد" value={<Money amount={summary.income} />} tone="success" />
        <StatCard label="هزینه" value={<Money amount={summary.expense} />} tone="danger" />
        <StatCard label="سود خالص" value={<Money amount={summary.net} tone="auto" />} tone={summary.net >= 0 ? 'success' : 'danger'} hint="درآمد − هزینه (انتقال‌ها حساب نمی‌شوند)" />
        <StatCard label="موجودی پایان بازه" value={<Money amount={cash.at(-1)?.balance ?? 0} />} tone="primary" />
      </div>

      <Card>
        <CardHeader
          title={effectiveGrain === 'month' ? 'درآمد و هزینه ماهانه' : 'درآمد و هزینه روزانه'}
          actions={
            <div className="flex items-center gap-3">
              <Legend series={SERIES} />
              <Segmented size="sm" label="واحد زمانی" value={effectiveGrain} onChange={setGrain} options={[{ value: 'day', label: 'روزانه' }, { value: 'month', label: 'ماهانه' }]} />
            </div>
          }
        />
        <CardBody>
          <BarChart ariaLabel="نمودار درآمد و هزینه" series={SERIES} data={series} />
          <details className="mt-4">
            <summary className="cursor-pointer text-xs font-medium text-primary-ink">نمایش جدول داده‌ها</summary>
            <div className="mt-2 max-h-72 overflow-auto rounded-xl border border-line">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface-2 text-xs text-fg-subtle">
                  <tr>
                    <th className="px-3 py-2 text-start font-medium">دوره</th>
                    <th className="px-3 py-2 text-start font-medium">درآمد</th>
                    <th className="px-3 py-2 text-start font-medium">هزینه</th>
                    <th className="px-3 py-2 text-start font-medium">خالص</th>
                  </tr>
                </thead>
                <tbody>
                  {series.filter((s) => s.values.income || s.values.expense).map((s) => (
                    <tr key={s.key} className="border-t border-line">
                      <td className="num px-3 py-1.5">{s.fullLabel}</td>
                      <td className="px-3 py-1.5"><Money amount={s.values.income} /></td>
                      <td className="px-3 py-1.5"><Money amount={s.values.expense} /></td>
                      <td className="px-3 py-1.5"><Money amount={s.net} tone="auto" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="جریان نقدی" description="موجودی کل حساب‌ها در طول بازه" />
        <CardBody>
          <AreaChart ariaLabel="نمودار جریان نقدی" name="موجودی کل" data={cash.map((c) => ({ key: c.date, label: formatJalali(c.date, { year: false }), value: c.balance }))} />
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="دسته‌های درآمد" />
          <CardBody>{incomeCats.length ? <DonutChart ariaLabel="سهم دسته‌های درآمد" centerLabel="جمع درآمد" data={incomeCats.map((c) => ({ key: c.categoryId ?? 'none', label: c.name, value: c.amount, color: c.color }))} /> : <EmptyState compact title="درآمدی در این بازه نیست" />}</CardBody>
        </Card>
        <Card>
          <CardHeader title="دسته‌های هزینه" />
          <CardBody>{expenseCats.length ? <DonutChart ariaLabel="سهم دسته‌های هزینه" centerLabel="جمع هزینه" data={expenseCats.map((c) => ({ key: c.categoryId ?? 'none', label: c.name, value: c.amount, color: c.color }))} /> : <EmptyState compact title="هزینه‌ای در این بازه نیست" />}</CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="موجودی حساب‌ها" description="موجودی فعلی" />
          <table className="w-full text-sm">
            <tbody>
              {d.accounts.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="px-5 py-2.5">
                    {a.name} <span className="text-xs text-fg-subtle">({ACCOUNT_TYPE[a.type]})</span>
                  </td>
                  <td className="px-5 py-2.5 text-end">
                    <Money amount={balances.get(a.id) ?? 0} tone={(balances.get(a.id) ?? 0) < 0 ? 'auto' : undefined} />
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-line font-bold">
                <td className="px-5 py-2.5">جمع</td>
                <td className="px-5 py-2.5 text-end">
                  <Money amount={d.accounts.reduce((s, a) => s + (balances.get(a.id) ?? 0), 0)} />
                </td>
              </tr>
            </tbody>
          </table>
        </Card>
        <Card>
          <CardHeader title="مطالبات و بدهی‌های باز" description={`دریافتنی ${faDigits(obligations.filter((x) => x.o.direction === 'receivable').length)} · پرداختنی ${faDigits(obligations.filter((x) => x.o.direction === 'payable').length)}`} />
          <div className="grid grid-cols-2 gap-3 px-5 pb-3">
            <div className="rounded-xl bg-info-soft p-3">
              <div className="text-xs text-info-ink">مطالبات</div>
              <Money amount={recTotal} className="font-bold" />
              <div className="mt-0.5 text-[0.7rem] text-fg-subtle">شامل اقساط: <Money amount={totals.receivableInstallments} /></div>
            </div>
            <div className="rounded-xl bg-orange-soft p-3">
              <div className="text-xs text-orange-ink">بدهی‌ها</div>
              <Money amount={payTotal} className="font-bold" />
              <div className="mt-0.5 text-[0.7rem] text-fg-subtle">شامل اقساط: <Money amount={totals.payableInstallments} /></div>
            </div>
          </div>
          <table className="w-full text-sm">
            <tbody>
              {obligations.map(({ o, s }) => (
                <tr key={o.id} className="border-t border-line">
                  <td className="px-5 py-2">
                    {o.counterpartyName}
                    <span className="block text-xs text-fg-subtle">{o.direction === 'receivable' ? 'طلب' : 'بدهی'}{o.dueDate ? ` · ${formatJalali(o.dueDate)}` : ''}</span>
                  </td>
                  <td className="px-2 py-2"><StatusBadge def={OBLIGATION_STATUS[s.status]} /></td>
                  <td className="px-5 py-2 text-end"><Money amount={s.remaining} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <Card>
        <CardHeader title="اقساط" />
        {plans.length === 0 ? (
          <EmptyState compact title="طرح اقساط فعالی نیست" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-fg-subtle">
                <tr>
                  <th className="px-5 py-2 text-start font-medium">طرح</th>
                  <th className="px-3 py-2 text-start font-medium">نوع</th>
                  <th className="px-3 py-2 text-start font-medium">پرداخت‌شده</th>
                  <th className="px-3 py-2 text-start font-medium">مانده</th>
                  <th className="px-3 py-2 text-start font-medium">قسط بعدی</th>
                  <th className="px-3 py-2 text-start font-medium">معوق</th>
                </tr>
              </thead>
              <tbody>
                {plans.map(({ p, s }) => (
                  <tr key={p.id} className="border-t border-line">
                    <td className="px-5 py-2">{p.title}</td>
                    <td className="px-3 py-2">{p.direction === 'receivable' ? 'دریافتنی' : 'پرداختنی'}</td>
                    <td className="num px-3 py-2">{faDigits(s.paidCount)} از {faDigits(p.count)}</td>
                    <td className="px-3 py-2"><Money amount={s.remainingAmount} /></td>
                    <td className="px-3 py-2">{s.next ? formatJalali(s.next.dueDate) : '—'}</td>
                    <td className="num px-3 py-2">{faDigits(s.overdueCount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
