import { useMemo } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, CalendarClock, HandCoins, Landmark, PiggyBank, TrendingDown, TrendingUp } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData, alive } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { useBalances, usePaidMaps } from '@/hooks/useDerived';
import { addDays, eachJalaliMonth, formatJalaliMonth, isoToJalali, monthRangeOf, relativeDay } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { categoryBreakdown, periodSummary } from '@/domain/finance';
import { monthlySeries } from '@/domain/reports';
import { obligationSummary, planSummary } from '@/domain/obligations';
import { ACCOUNT_TYPE } from '@/domain/labels';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Money, StatCard } from '@/components/ui/Display';
import { EmptyState } from '@/components/ui/States';
import { Badge } from '@/components/ui/Badge';
import { BarChart, DonutChart, Legend } from '@/components/charts/Charts';
import { TxMobile } from '@/components/domain/Rows';

export default function FinanceOverview() {
  const today = useToday();
  const d = useData(useShallow((s) => ({ accounts: s.accounts, transactions: s.transactions, categories: s.categories, obligations: s.obligations, plans: s.installment_plans, installments: s.installments })));
  const balances = useBalances();
  const paid = usePaidMaps();
  const month = monthRangeOf(today);
  const cur = periodSummary(d.transactions, month);
  const total = d.accounts.reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
  const catMap = useMemo(() => new Map(d.categories.map((c) => [c.id, c])), [d.categories]);
  const accMap = useMemo(() => new Map(d.accounts.map((a) => [a.id, a.name])), [d.accounts]);
  const series = useMemo(() => {
    const months = eachJalaliMonth({ from: addDays(month.from, -150), to: month.to }).slice(-6);
    return monthlySeries(d.transactions, { from: months[0].range.from, to: month.to });
  }, [d.transactions, month]);
  const expenseCats = useMemo(() => categoryBreakdown(d.transactions, 'expense', catMap, month), [d.transactions, catMap, month]);
  const recent = useMemo(() => alive(d.transactions).slice().sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1)).slice(0, 8), [d.transactions]);
  const obl = useMemo(() => {
    let rec = 0;
    let pay = 0;
    let overdue = 0;
    for (const o of alive(d.obligations)) {
      const s = obligationSummary(o, paid.obligations.get(o.id) ?? 0, today);
      if (o.direction === 'receivable') rec += s.remaining;
      else pay += s.remaining;
      if (s.status === 'overdue') overdue++;
    }
    const upcoming: { planTitle: string; seq: number; date: string; amount: number; id: string; dir: string }[] = [];
    for (const p of alive(d.plans)) {
      const s = planSummary(p, d.installments, paid.installments, today);
      if (p.direction === 'receivable') rec += s.remainingAmount;
      else pay += s.remainingAmount;
      overdue += s.overdueCount;
      for (const i of s.items) if (i.remaining > 0 && !p.cancelledAt && i.dueDate <= addDays(today, 30)) upcoming.push({ planTitle: p.title, seq: i.seq, date: i.dueDate, amount: i.remaining, id: i.id, dir: p.direction });
    }
    upcoming.sort((a, b) => (a.date < b.date ? -1 : 1));
    return { rec, pay, overdue, upcoming };
  }, [d.obligations, d.plans, d.installments, paid, today]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="موجودی کل" value={<Money amount={total} />} icon={<Landmark />} tone="primary" />
        <StatCard label={`درآمد ${formatJalaliMonth(...jm(today))}`} value={<Money amount={cur.income} />} icon={<TrendingUp />} tone="success" />
        <StatCard label={`هزینه ${formatJalaliMonth(...jm(today))}`} value={<Money amount={cur.expense} />} icon={<TrendingDown />} tone="danger" />
        <StatCard label="سود خالص ماه" value={<Money amount={cur.net} tone="auto" />} icon={<PiggyBank />} tone={cur.net >= 0 ? 'success' : 'danger'} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="درآمد و هزینه ۶ ماه اخیر" actions={<Legend series={SERIES} />} />
          <CardBody>
            <BarChart
              ariaLabel="نمودار درآمد و هزینه ماهانه"
              series={SERIES}
              data={series.map((m) => ({ key: m.key, label: m.label.split(' ')[0], tooltipTitle: m.label, values: { income: m.income, expense: m.expense } }))}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="حساب‌ها" actions={<Link to="/finance/accounts" className="text-xs font-medium text-primary-ink hover:underline">مدیریت</Link>} />
          <ul className="divide-y divide-line">
            {d.accounts
              .slice()
              .sort((a, b) => (balances.get(b.id) ?? 0) - (balances.get(a.id) ?? 0))
              .map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{a.name}</div>
                    <div className="text-xs text-fg-subtle">
                      {ACCOUNT_TYPE[a.type]}
                      {!a.isActive && ' · غیرفعال'}
                    </div>
                  </div>
                  <Money amount={balances.get(a.id) ?? 0} tone={(balances.get(a.id) ?? 0) < 0 ? 'auto' : undefined} className="text-sm font-semibold" />
                </li>
              ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="هزینه‌های این ماه به تفکیک دسته" />
          <CardBody>
            {expenseCats.length ? (
              <DonutChart ariaLabel="سهم دسته‌های هزینه" centerLabel="جمع هزینه" data={expenseCats.map((c) => ({ key: c.categoryId ?? 'none', label: c.name, value: c.amount, color: c.color }))} />
            ) : (
              <EmptyState compact title="این ماه هزینه‌ای ثبت نشده" />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="مطالبات و بدهی‌ها" icon={<HandCoins className="size-4" />} />
          <CardBody className="space-y-3">
            <Link to="/finance/receivables" className="flex items-center justify-between rounded-xl bg-info-soft p-3 hover:brightness-95">
              <span className="text-sm text-info-ink">دیگران به من بدهکارند</span>
              <Money amount={obl.rec} className="font-bold" />
            </Link>
            <Link to="/finance/payables" className="flex items-center justify-between rounded-xl bg-orange-soft p-3 hover:brightness-95">
              <span className="text-sm text-orange-ink">من بدهکارم</span>
              <Money amount={obl.pay} className="font-bold" />
            </Link>
            {obl.overdue > 0 && <Badge tone="danger">{faDigits(obl.overdue)} مورد سررسید گذشته</Badge>}
            <p className="text-xs text-fg-subtle">شامل مطالبات/بدهی‌های باز و اقساط باقی‌مانده</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="اقساط ۳۰ روز آینده" icon={<CalendarClock className="size-4" />} actions={<Link to="/finance/installments" className="text-xs font-medium text-primary-ink hover:underline">همه</Link>} />
          {obl.upcoming.length === 0 ? (
            <EmptyState compact title="قسطی در ۳۰ روز آینده ندارید" />
          ) : (
            <ul className="divide-y divide-line">
              {obl.upcoming.slice(0, 6).map((u) => (
                <li key={u.id}>
                  <button type="button" onClick={() => openForm({ type: 'installment_payment', installmentId: u.id })} className="flex w-full items-center justify-between gap-2 px-5 py-2.5 text-start hover:bg-surface-2">
                    <span className="min-w-0">
                      <span className="block truncate text-sm">
                        {u.planTitle} — قسط {faDigits(u.seq)}
                      </span>
                      <span className={u.date < today ? 'text-xs text-danger-ink' : 'text-xs text-fg-subtle'}>{relativeDay(u.date, today)}</span>
                    </span>
                    <Money amount={u.amount} tone={u.dir === 'receivable' ? 'income' : 'expense'} className="text-sm font-medium" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="آخرین تراکنش‌ها" actions={<Link to="/finance/transactions" className="flex items-center gap-1 text-xs font-medium text-primary-ink hover:underline">همه تراکنش‌ها <ArrowLeft className="size-3" /></Link>} />
        {recent.length === 0 ? (
          <EmptyState compact title="هنوز تراکنشی ثبت نشده است." />
        ) : (
          <ul className="divide-y divide-line">
            {recent.map((t) => (
              <li key={t.id}>
                <button type="button" className="w-full px-5 py-3 text-start hover:bg-surface-2/60" onClick={() => openForm({ type: 'transaction', id: t.id })}>
                  <TxMobile t={t} accountName={accMap.get(t.accountId)} toAccountName={accMap.get(t.toAccountId ?? '')} categoryName={catMap.get(t.categoryId ?? '')?.name} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

const SERIES = [
  { key: 'income', name: 'درآمد', color: 'var(--series-1)' },
  { key: 'expense', name: 'هزینه', color: 'var(--series-2)' },
];

function jm(today: string): [number, number] {
  const j = isoToJalali(today);
  return [j.jy, j.jm];
}
