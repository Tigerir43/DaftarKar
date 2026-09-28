import { useMemo, useState } from 'react';
import { Download, FolderKanban, Plus, Receipt, User } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { inRange, formatJalaliShort } from '@/lib/dates';
import { matchesQuery } from '@/lib/text';
import { toCsv, downloadFile } from '@/lib/csv';
import { faDigits } from '@/lib/digits';
import { TX_TYPE, options } from '@/domain/labels';
import type { Transaction, TransactionType } from '@/db/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/Badge';
import { Money, DateText } from '@/components/ui/Display';
import { Toolbar } from '@/components/ui/Page';
import { RangeFilter, useRange } from '@/components/domain/RangeFilter';
import { TxMobile } from '@/components/domain/Rows';

export default function Transactions({ fixedType }: { fixedType?: TransactionType }) {
  const today = useToday();
  const d = useData(useShallow((s) => ({ transactions: s.transactions, accounts: s.accounts, categories: s.categories, customers: s.customers, projects: s.projects, campaigns: s.advertising_campaigns })));
  const [q, setQ] = useState('');
  const [type, setType] = useState<string>(fixedType ?? '');
  const [account, setAccount] = useState('');
  const [category, setCategory] = useState('');
  const [project, setProject] = useState('');
  const { value: rangeValue, setValue: setRange, range } = useRange(today, { preset: fixedType ? 'this_month' : 'all' });
  const maps = useMemo(
    () => ({
      acc: new Map(d.accounts.map((a) => [a.id, a.name])),
      cat: new Map(d.categories.map((c) => [c.id, c.name])),
      cust: new Map(d.customers.map((c) => [c.id, c.fullName])),
      proj: new Map(d.projects.map((p) => [p.id, p.name])),
      camp: new Map(d.campaigns.map((c) => [c.id, c.name])),
    }),
    [d],
  );
  const effectiveType = fixedType ?? type;
  const rows = useMemo(
    () =>
      d.transactions.filter((t) => {
        if (t.deletedAt) return false;
        if (effectiveType && t.type !== effectiveType) return false;
        if (account && t.accountId !== account && t.toAccountId !== account) return false;
        if (category && t.categoryId !== category) return false;
        if (project && t.projectId !== project) return false;
        if (range && !inRange(t.date, range)) return false;
        if (q && !matchesQuery(q, t.description, t.counterparty, t.referenceNumber, t.notes, maps.cust.get(t.customerId ?? ''), maps.proj.get(t.projectId ?? ''), maps.cat.get(t.categoryId ?? ''), String(t.amount))) return false;
        return true;
      }),
    [d.transactions, effectiveType, account, category, project, range, q, maps],
  );
  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of rows) {
      if (t.type === 'income') income += t.amount;
      else if (t.type === 'expense') expense += t.amount;
    }
    return { income, expense, net: income - expense };
  }, [rows]);
  const catOptions = useMemo(
    () =>
      d.categories
        .filter((c) => (effectiveType === 'income' ? c.kind === 'income' : effectiveType === 'expense' ? c.kind === 'expense' : c.kind === 'income' || c.kind === 'expense'))
        .map((c) => ({ value: c.id, label: c.kind === 'income' && !effectiveType ? `${c.name} (درآمد)` : c.name })),
    [d.categories, effectiveType],
  );

  const columns: Column<Transaction>[] = [
    { key: 'date', header: 'تاریخ', cell: (t) => <DateText date={t.date} />, sortValue: (t) => t.date + t.createdAt },
    { key: 'type', header: 'نوع', cell: (t) => <StatusBadge def={TX_TYPE[t.type]} /> },
    {
      key: 'desc',
      header: 'شرح',
      cell: (t) => (
        <div className="min-w-0 max-w-xs">
          <div className="truncate font-medium">{t.description || maps.cat.get(t.categoryId ?? '') || TX_TYPE[t.type].label}</div>
          <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-fg-subtle">
            {t.customerId && (
              <span className="inline-flex items-center gap-1">
                <User className="size-3" />
                {maps.cust.get(t.customerId)}
              </span>
            )}
            {t.projectId && (
              <span className="inline-flex items-center gap-1">
                <FolderKanban className="size-3" />
                {maps.proj.get(t.projectId)}
              </span>
            )}
            {t.campaignId && <span>کمپین: {maps.camp.get(t.campaignId)}</span>}
          </div>
        </div>
      ),
    },
    { key: 'cat', header: 'دسته', cell: (t) => (t.type === 'transfer' ? '—' : maps.cat.get(t.categoryId ?? '') ?? <span className="text-fg-subtle">بدون دسته</span>), sortValue: (t) => maps.cat.get(t.categoryId ?? '') ?? '' },
    { key: 'acc', header: 'حساب', cell: (t) => (t.type === 'transfer' ? `${maps.acc.get(t.accountId)} ← ${maps.acc.get(t.toAccountId ?? '')}` : maps.acc.get(t.accountId)), sortValue: (t) => maps.acc.get(t.accountId) ?? '' },
    {
      key: 'amount',
      header: 'مبلغ',
      cell: (t) => <Money amount={t.type === 'expense' ? -t.amount : t.amount} tone={t.type === 'transfer' ? undefined : 'auto'} className="font-semibold" />,
      sortValue: (t) => t.amount,
      className: 'text-end',
      headClassName: 'text-end',
    },
  ];

  function exportCsv() {
    const csv = toCsv(rows, [
      { header: 'تاریخ', value: (t) => formatJalaliShort(t.date) },
      { header: 'تاریخ میلادی', value: (t) => t.date },
      { header: 'نوع', value: (t) => TX_TYPE[t.type].label },
      { header: 'مبلغ', value: (t) => t.amount },
      { header: 'حساب', value: (t) => maps.acc.get(t.accountId) },
      { header: 'حساب مقصد', value: (t) => maps.acc.get(t.toAccountId ?? '') },
      { header: 'دسته', value: (t) => maps.cat.get(t.categoryId ?? '') },
      { header: 'شرح', value: (t) => t.description },
      { header: 'طرف حساب', value: (t) => t.counterparty },
      { header: 'مشتری', value: (t) => maps.cust.get(t.customerId ?? '') },
      { header: 'پروژه', value: (t) => maps.proj.get(t.projectId ?? '') },
      { header: 'کمپین', value: (t) => maps.camp.get(t.campaignId ?? '') },
      { header: 'شماره مرجع', value: (t) => t.referenceNumber },
      { header: 'یادداشت', value: (t) => t.notes },
    ]);
    downloadFile(csv, `transactions-${today}.csv`, 'text/csv;charset=utf-8');
  }

  const label = fixedType === 'income' ? 'درآمد' : fixedType === 'expense' ? 'هزینه' : 'تراکنش';
  return (
    <div>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={`جستجو در ${label}‌ها…`} className="w-full sm:w-64" />
        {!fixedType && (
          <div className="w-32">
            <Select aria-label="نوع" value={type} options={options(TX_TYPE)} placeholder="همه انواع" onValueChange={setType} />
          </div>
        )}
        <div className="w-40">
          <Select aria-label="دسته" value={category} options={catOptions} placeholder="همه دسته‌ها" onValueChange={setCategory} />
        </div>
        <div className="w-40">
          <Select aria-label="حساب" value={account} options={d.accounts.map((a) => ({ value: a.id, label: a.name }))} placeholder="همه حساب‌ها" onValueChange={setAccount} />
        </div>
        <div className="w-44">
          <Select aria-label="پروژه" value={project} options={d.projects.filter((p) => !p.deletedAt).map((p) => ({ value: p.id, label: p.name }))} placeholder="همه پروژه‌ها" onValueChange={setProject} />
        </div>
        <RangeFilter value={rangeValue} onChange={setRange} allowAll />
        <div className="ms-auto flex gap-2">
          <Button icon={<Download className="size-4" />} onClick={exportCsv} disabled={!rows.length}>
            CSV
          </Button>
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'transaction', txType: fixedType ?? 'income' })}>
            ثبت {label}
          </Button>
        </div>
      </Toolbar>
      <div className="mb-4 grid grid-cols-3 gap-3">
        {(!fixedType || fixedType === 'income') && <SumBox label="جمع درآمد" amount={totals.income} tone="income" />}
        {(!fixedType || fixedType === 'expense') && <SumBox label="جمع هزینه" amount={totals.expense} tone="expense" />}
        {!fixedType && <SumBox label="خالص" amount={totals.net} tone="auto" />}
        {fixedType && <SumBox label="تعداد" text={`${faDigits(rows.length)} مورد`} />}
      </div>
      <Card>
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(t) => t.id}
          initialSort={{ key: 'date', dir: 'desc' }}
          onRowClick={(t) => openForm({ type: 'transaction', id: t.id })}
          caption={`فهرست ${label}‌ها`}
          mobileCard={(t) => <TxMobile t={t} accountName={maps.acc.get(t.accountId)} toAccountName={maps.acc.get(t.toAccountId ?? '')} categoryName={maps.cat.get(t.categoryId ?? '')} />}
          empty={
            <EmptyState
              icon={<Receipt className="size-7" />}
              title={d.transactions.some((t) => !t.deletedAt) ? 'با این فیلترها تراکنشی پیدا نشد' : `هنوز ${label}ی ثبت نشده است.`}
              action={
                <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'transaction', txType: fixedType ?? 'income' })}>
                  ثبت {label}
                </Button>
              }
            />
          }
        />
      </Card>
    </div>
  );
}

function SumBox({ label, amount, tone, text }: { label: string; amount?: number; tone?: 'income' | 'expense' | 'auto'; text?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-card">
      <div className="text-xs text-fg-subtle">{label}</div>
      <div className="mt-1 truncate text-sm font-bold sm:text-base">{text ?? <Money amount={amount} tone={tone} />}</div>
    </div>
  );
}
