import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { HandCoins, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { usePaidMaps } from '@/hooks/useDerived';
import { matchesQuery } from '@/lib/text';
import { faDigits } from '@/lib/digits';
import { OBLIGATION_STATUS, type ObligationStatus } from '@/domain/labels';
import { obligationSummary, planSummary } from '@/domain/obligations';
import type { Direction, Obligation } from '@/db/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/States';
import { DueBadge, StatusBadge } from '@/components/ui/Badge';
import { DateText, Money, Progress } from '@/components/ui/Display';
import { Segmented, Toolbar } from '@/components/ui/Page';

type Row = Obligation & { paid: number; remaining: number; status: ObligationStatus };

export default function Obligations({ direction }: { direction: Direction }) {
  const today = useToday();
  const d = useData(useShallow((s) => ({ obligations: s.obligations, customers: s.customers, projects: s.projects, plans: s.installment_plans, installments: s.installments })));
  const paid = usePaidMaps();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'open' | 'overdue' | 'paid' | 'cancelled' | 'all'>('open');
  const isRec = direction === 'receivable';
  const all: Row[] = useMemo(
    () =>
      d.obligations
        .filter((o) => !o.deletedAt && o.direction === direction)
        .map((o) => ({ ...o, ...obligationSummary(o, paid.obligations.get(o.id) ?? 0, today) })),
    [d.obligations, direction, paid, today],
  );
  const counts = {
    open: all.filter((r) => r.status === 'open' || r.status === 'partial' || r.status === 'overdue').length,
    overdue: all.filter((r) => r.status === 'overdue').length,
    paid: all.filter((r) => r.status === 'paid').length,
    cancelled: all.filter((r) => r.status === 'cancelled').length,
    all: all.length,
  };
  const rows = all.filter((r) => {
    if (status === 'open' && !['open', 'partial', 'overdue'].includes(r.status)) return false;
    if (status === 'overdue' && r.status !== 'overdue') return false;
    if (status === 'paid' && r.status !== 'paid') return false;
    if (status === 'cancelled' && r.status !== 'cancelled') return false;
    return !q || matchesQuery(q, r.title, r.counterpartyName, r.notes);
  });
  const totalRemaining = all.reduce((s, r) => s + r.remaining, 0);
  const installmentRemaining = useMemo(
    () => d.plans.filter((p) => !p.deletedAt && p.direction === direction).reduce((s, p) => s + planSummary(p, d.installments, paid.installments, today).remainingAmount, 0),
    [d.plans, d.installments, direction, paid, today],
  );
  const projMap = new Map(d.projects.map((p) => [p.id, p.name]));

  const columns: Column<Row>[] = [
    {
      key: 'who',
      header: isRec ? 'بدهکار' : 'طلبکار',
      cell: (r) => (
        <div>
          <div className="font-medium">{r.counterpartyName}</div>
          <div className="text-xs text-fg-subtle">{[r.title, r.projectId && projMap.get(r.projectId)].filter(Boolean).join(' · ')}</div>
        </div>
      ),
      sortValue: (r) => r.counterpartyName,
    },
    { key: 'amount', header: 'مبلغ کل', cell: (r) => <Money amount={r.amount} />, sortValue: (r) => r.amount },
    {
      key: 'paid',
      header: isRec ? 'دریافت‌شده' : 'پرداخت‌شده',
      cell: (r) => (
        <div className="w-28">
          <Money amount={r.paid} className="text-xs" />
          <Progress value={(r.paid / r.amount) * 100} tone={r.status === 'paid' ? 'success' : 'primary'} className="mt-1 h-1.5" />
        </div>
      ),
    },
    { key: 'remaining', header: 'مانده', cell: (r) => <Money amount={r.remaining} className="font-semibold" />, sortValue: (r) => r.remaining },
    {
      key: 'due',
      header: 'سررسید',
      cell: (r) => (
        <div className="space-y-1">
          <DateText date={r.dueDate} />
          {r.remaining > 0 && r.dueDate && <DueBadge date={r.dueDate} today={today} />}
        </div>
      ),
      sortValue: (r) => r.dueDate ?? '9999',
    },
    { key: 'status', header: 'وضعیت', cell: (r) => <StatusBadge def={OBLIGATION_STATUS[r.status]} /> },
    {
      key: 'act',
      header: '',
      cell: (r) =>
        r.remaining > 0 ? (
          <Button
            size="sm"
            variant="soft"
            onClick={(e) => {
              e.stopPropagation();
              openForm({ type: 'obligation_payment', obligationId: r.id });
            }}
          >
            {isRec ? 'ثبت دریافت' : 'ثبت پرداخت'}
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Box label={isRec ? 'جمع مطالبات باز' : 'جمع بدهی‌های باز'} value={<Money amount={totalRemaining} />} />
        <Box label="مانده اقساط" value={<Money amount={installmentRemaining} />} hint={<Link to="/finance/installments" className="text-primary-ink hover:underline">مشاهده اقساط</Link>} />
        <Box label="سررسید گذشته" value={`${faDigits(counts.overdue)} مورد`} danger={counts.overdue > 0} />
      </div>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} className="w-full sm:w-64" />
        <Segmented
          label="وضعیت"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'open', label: 'باز', count: counts.open },
            { value: 'overdue', label: 'سررسید گذشته', count: counts.overdue },
            { value: 'paid', label: 'تسویه‌شده', count: counts.paid },
            { value: 'cancelled', label: 'لغو‌شده', count: counts.cancelled },
            { value: 'all', label: 'همه', count: counts.all },
          ]}
        />
        <Button variant="primary" className="ms-auto" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'obligation', direction })}>
          {isRec ? 'ثبت مطالبه' : 'ثبت بدهی'}
        </Button>
      </Toolbar>
      <Card>
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(r) => r.id}
          initialSort={{ key: 'due', dir: 'asc' }}
          onRowClick={(r) => openForm({ type: 'obligation_view', id: r.id })}
          mobileCard={(r) => (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate font-medium">{r.counterpartyName}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <StatusBadge def={OBLIGATION_STATUS[r.status]} />
                  {r.remaining > 0 && r.dueDate && <DueBadge date={r.dueDate} today={today} />}
                </div>
              </div>
              <div className="text-end">
                <Money amount={r.remaining} className="font-bold" />
                <div className="text-xs text-fg-subtle">
                  از <Money amount={r.amount} />
                </div>
              </div>
            </div>
          )}
          empty={
            <EmptyState
              icon={<HandCoins className="size-7" />}
              title={all.length ? 'موردی با این فیلتر وجود ندارد' : isRec ? 'هنوز مطالبه‌ای ثبت نشده است.' : 'هنوز بدهی‌ای ثبت نشده است.'}
              description={isRec ? 'پولی که دیگران باید به شما بپردازند را اینجا ثبت کنید تا فراموش نشود.' : 'بدهی‌ها و پرداخت‌های آینده خود را ثبت کنید.'}
              action={
                <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'obligation', direction })}>
                  {isRec ? 'ثبت مطالبه' : 'ثبت بدهی'}
                </Button>
              }
            />
          }
        />
      </Card>
    </div>
  );
}

function Box({ label, value, hint, danger }: { label: string; value: React.ReactNode; hint?: React.ReactNode; danger?: boolean }) {
  return (
    <div className={`rounded-2xl border bg-surface px-4 py-3 shadow-card ${danger ? 'border-danger/40' : 'border-line'}`}>
      <div className="text-xs text-fg-subtle">{label}</div>
      <div className={`mt-1 text-lg font-bold ${danger ? 'text-danger-ink' : ''}`}>{value}</div>
      {hint && <div className="mt-0.5 text-xs">{hint}</div>}
    </div>
  );
}
