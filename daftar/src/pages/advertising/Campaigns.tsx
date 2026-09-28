import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Megaphone, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { openForm } from '@/store/ui';
import { matchesQuery } from '@/lib/text';
import { faDigits } from '@/lib/digits';
import { campaignMetrics } from '@/domain/advertising';
import { CAMPAIGN_STATUS, options } from '@/domain/labels';
import type { Campaign } from '@/db/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/Badge';
import { DateText, Money } from '@/components/ui/Display';
import { Toolbar } from '@/components/ui/Page';
import { MetricValue } from './metrics';

export default function Campaigns() {
  const navigate = useNavigate();
  const d = useData(useShallow((s) => ({ campaigns: s.advertising_campaigns, channels: s.advertising_channels, txs: s.transactions, leads: s.leads, customers: s.customers })));
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [channel, setChannel] = useState('');
  const ch = useMemo(() => new Map(d.channels.map((c) => [c.id, c.name])), [d.channels]);
  const rows = useMemo(
    () =>
      d.campaigns
        .filter((c) => !c.deletedAt && (!status || c.status === status) && (!channel || c.channelId === channel) && (!q || matchesQuery(q, c.name, c.goal, c.notes)))
        .map((c) => ({ ...c, m: campaignMetrics(c, d.txs, d.leads, d.customers) })),
    [d, status, channel, q],
  );
  type Row = Campaign & { m: ReturnType<typeof campaignMetrics> };
  const columns: Column<Row>[] = [
    { key: 'name', header: 'کمپین', cell: (c) => <div><div className="font-medium">{c.name}</div><div className="text-xs text-fg-subtle">{ch.get(c.channelId ?? '') ?? 'بدون کانال'}</div></div>, sortValue: (c) => c.name },
    { key: 'status', header: 'وضعیت', cell: (c) => <StatusBadge def={CAMPAIGN_STATUS[c.status]} /> },
    { key: 'start', header: 'شروع', cell: (c) => <DateText date={c.startDate} />, sortValue: (c) => c.startDate ?? '' },
    { key: 'budget', header: 'بودجه', cell: (c) => <Money amount={c.budget} />, sortValue: (c) => c.budget ?? 0 },
    { key: 'spend', header: 'هزینه واقعی', cell: (c) => <Money amount={c.m.spend} />, sortValue: (c) => c.m.spend },
    { key: 'leads', header: 'سرنخ', cell: (c) => faDigits(c.m.leads), sortValue: (c) => c.m.leads },
    { key: 'cust', header: 'مشتری', cell: (c) => faDigits(c.m.customers), sortValue: (c) => c.m.customers },
    { key: 'rev', header: 'درآمد', cell: (c) => <Money amount={c.m.revenue} />, sortValue: (c) => c.m.revenue },
    { key: 'cpl', header: 'هزینه هر سرنخ', cell: (c) => <MetricValue value={c.m.costPerLead} reason="سرنخ یا هزینه‌ای ثبت نشده" />, sortValue: (c) => c.m.costPerLead ?? -1 },
  ];
  return (
    <div>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} className="w-full sm:w-60" />
        <div className="w-40">
          <Select aria-label="وضعیت" value={status} placeholder="همه وضعیت‌ها" options={options(CAMPAIGN_STATUS)} onValueChange={setStatus} />
        </div>
        <div className="w-36">
          <Select aria-label="کانال" value={channel} placeholder="همه کانال‌ها" options={d.channels.map((c) => ({ value: c.id, label: c.name }))} onValueChange={setChannel} />
        </div>
        <Button variant="primary" className="ms-auto" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'campaign' })}>
          کمپین جدید
        </Button>
      </Toolbar>
      <Card>
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(c) => c.id}
          initialSort={{ key: 'start', dir: 'desc' }}
          onRowClick={(c) => navigate(`/advertising/campaigns/${c.id}`)}
          mobileCard={(c) => (
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-medium">{c.name}</div>
                <StatusBadge def={CAMPAIGN_STATUS[c.status]} />
              </div>
              <div className="text-end text-xs text-fg-subtle">
                <Money amount={c.m.spend} className="block text-sm font-semibold text-fg" />
                {faDigits(c.m.leads)} سرنخ
              </div>
            </div>
          )}
          empty={<EmptyState icon={<Megaphone className="size-7" />} title="هنوز کمپینی ثبت نشده است." description="برای هر آگهی یا تبلیغ یک کمپین بسازید و هزینه‌ها و سرنخ‌ها را به آن وصل کنید تا هزینه هر سرنخ را ببینید." action={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'campaign' })}>کمپین جدید</Button>} />}
        />
      </Card>
    </div>
  );
}
