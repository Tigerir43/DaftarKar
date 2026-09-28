import { useMemo, useState } from 'react';
import { History, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { useToday } from '@/hooks/useToday';
import { inRange } from '@/lib/dates';
import { faDigits, formatPercent } from '@/lib/digits';
import { OCCURRENCE_STATUS } from '@/domain/labels';
import { growthStats } from '@/domain/growth';
import { undoOccurrence } from '@/services/growth';
import type { GrowthOccurrence } from '@/db/types';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Field';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/Badge';
import { DateText } from '@/components/ui/Display';
import { IconButton } from '@/components/ui/Button';
import { Toolbar } from '@/components/ui/Page';
import { RangeFilter, useRange } from '@/components/domain/RangeFilter';

export default function GrowthHistory() {
  const today = useToday();
  const d = useData(useShallow((s) => ({ occurrences: s.growth_occurrences, activities: s.growth_activities })));
  const { value, setValue, range } = useRange(today, { preset: 'last_30' });
  const [activity, setActivity] = useState('');
  const [status, setStatus] = useState('');
  const actMap = useMemo(() => new Map(d.activities.map((a) => [a.id, a.title])), [d.activities]);
  const rows = d.occurrences.filter((o) => (!range || inRange(o.dueDate, range)) && (!activity || o.activityId === activity) && (!status || o.status === status));
  const s = growthStats(rows);
  const columns: Column<GrowthOccurrence>[] = [
    { key: 'date', header: 'نوبت', cell: (o) => <DateText date={o.dueDate} />, sortValue: (o) => o.dueDate },
    { key: 'act', header: 'فعالیت', cell: (o) => actMap.get(o.activityId) ?? 'فعالیت حذف‌شده', sortValue: (o) => actMap.get(o.activityId) ?? '' },
    { key: 'status', header: 'نتیجه', cell: (o) => <StatusBadge def={OCCURRENCE_STATUS[o.status]} /> },
    { key: 'resolved', header: 'ثبت در', cell: (o) => <DateText date={o.resolvedOn} /> },
    { key: 'note', header: 'یادداشت', cell: (o) => o.note || '—' },
    {
      key: 'undo',
      header: '',
      cell: (o) =>
        o.status !== 'missed' ? (
          <IconButton size="sm" label="برگرداندن" onClick={() => undoOccurrence(o.id).then(() => toast.success('برگردانده شد'))}>
            <Undo2 className="size-4" />
          </IconButton>
        ) : null,
    },
  ];
  return (
    <div>
      <Toolbar>
        <RangeFilter value={value} onChange={setValue} allowAll />
        <div className="w-48">
          <Select aria-label="فعالیت" value={activity} placeholder="همه فعالیت‌ها" options={d.activities.map((a) => ({ value: a.id, label: a.title }))} onValueChange={setActivity} />
        </div>
        <div className="w-36">
          <Select aria-label="نتیجه" value={status} placeholder="همه نتایج" options={Object.entries(OCCURRENCE_STATUS).map(([v, l]) => ({ value: v, label: l.label }))} onValueChange={setStatus} />
        </div>
        <div className="ms-auto text-sm text-fg-muted">
          <span className="num">{faDigits(s.done)}</span> انجام · <span className="num">{faDigits(s.missed + s.skipped)}</span> انجام‌نشده · نرخ انجام <span className="num font-semibold">{formatPercent(s.completionRate)}</span>
        </div>
      </Toolbar>
      <Card>
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(o) => o.id}
          initialSort={{ key: 'date', dir: 'desc' }}
          mobileCard={(o) => (
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">{actMap.get(o.activityId)}</div>
                <DateText date={o.dueDate} className="text-xs text-fg-subtle" />
              </div>
              <StatusBadge def={OCCURRENCE_STATUS[o.status]} />
            </div>
          )}
          empty={<EmptyState icon={<History className="size-7" />} title="در این بازه سابقه‌ای ثبت نشده" />}
        />
      </Card>
    </div>
  );
}
