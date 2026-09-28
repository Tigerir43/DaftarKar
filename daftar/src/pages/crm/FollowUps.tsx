import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { BellOff, PhoneCall, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData, useSettings } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { faDigits } from '@/lib/digits';
import { followUpBucket, sortFollowUps, type FollowUpBucket } from '@/domain/crm';
import { useLiveFollowUps } from '@/hooks/useDerived';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';
import { DateText } from '@/components/ui/Display';
import { PageHeader, Segmented } from '@/components/ui/Page';
import { cn } from '@/lib/cn';
import { FollowUpCard } from '@/components/domain/Rows';

type Tab = 'today' | 'overdue' | 'tomorrow' | 'week' | 'upcoming' | 'none';

export default function FollowUps() {
  const today = useToday();
  const settings = useSettings();
  const d = useData(useShallow((s) => ({ follow_ups: s.follow_ups, customers: s.customers, leads: s.leads })));
  const live = useLiveFollowUps();
  const active = useMemo(() => sortFollowUps(live), [live]);
  const buckets = useMemo(() => {
    const b: Record<FollowUpBucket, typeof active> = { overdue: [], today: [], tomorrow: [], this_week: [], upcoming: [] };
    for (const f of active) b[followUpBucket(f, today)].push(f);
    return b;
  }, [active, today]);
  const noFollow = useMemo(() => d.leads.filter((l) => !l.deletedAt && l.status === 'no_followup'), [d.leads]);
  const [tab, setTab] = useState<Tab>(buckets.overdue.length && !buckets.today.length ? 'overdue' : 'today');
  const custMap = useMemo(() => new Map(d.customers.map((c) => [c.id, c])), [d.customers]);
  const leadMap = useMemo(() => new Map(d.leads.map((l) => [l.id, l])), [d.leads]);
  const list = tab === 'today' ? buckets.today : tab === 'overdue' ? buckets.overdue : tab === 'tomorrow' ? buckets.tomorrow : tab === 'week' ? [...buckets.tomorrow, ...buckets.this_week] : tab === 'upcoming' ? buckets.upcoming : [];

  const summary = [
    { key: 'today' as const, label: 'امروز', count: buckets.today.length, tone: 'border-warning/40 text-warning-ink' },
    { key: 'overdue' as const, label: 'عقب‌افتاده', count: buckets.overdue.length, tone: 'border-danger/40 text-danger-ink' },
    { key: 'week' as const, label: 'این هفته', count: buckets.tomorrow.length + buckets.this_week.length, tone: 'border-info/40 text-info-ink' },
    { key: 'upcoming' as const, label: 'آینده', count: buckets.upcoming.length, tone: 'border-line text-fg' },
  ];

  return (
    <div>
      <PageHeader
        title="مرکز پیگیری"
        description="چه کسی منتظر تماس شماست؟"
        icon={<PhoneCall />}
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'follow_up' })}>
            پیگیری جدید
          </Button>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {summary.map((s) => (
          <button key={s.key} type="button" onClick={() => setTab(s.key)} className={cn('rounded-card border-2 bg-surface p-4 text-start shadow-card transition-colors', tab === s.key ? s.tone : 'border-transparent hover:border-line')}>
            <div className="text-sm text-fg-muted">{s.label}</div>
            <div className="num mt-1 text-2xl font-bold">{faDigits(s.count)}</div>
          </button>
        ))}
      </div>
      <div className="mb-4">
        <Segmented
          label="فیلتر"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'today', label: 'امروز', count: buckets.today.length },
            { value: 'overdue', label: 'عقب‌افتاده', count: buckets.overdue.length },
            { value: 'tomorrow', label: 'فردا', count: buckets.tomorrow.length },
            { value: 'week', label: 'این هفته', count: buckets.tomorrow.length + buckets.this_week.length },
            { value: 'upcoming', label: 'آینده', count: buckets.upcoming.length },
            { value: 'none', label: 'بدون نیاز به پیگیری', count: noFollow.length },
          ]}
        />
      </div>
      <Card>
        {tab === 'none' ? (
          noFollow.length === 0 ? (
            <EmptyState icon={<BellOff className="size-7" />} title="سرنخی در وضعیت «نیاز به پیگیری ندارد» نیست" />
          ) : (
            <ul className="divide-y divide-line">
              {noFollow.map((l) => (
                <li key={l.id}>
                  <Link to={`/leads/${l.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-surface-2/60">
                    <span>
                      <span className="block font-medium">{l.name}</span>
                      <span className="text-xs text-fg-subtle">{l.requestedService || l.business}</span>
                    </span>
                    <DateText date={l.initialContactDate} className="text-xs text-fg-subtle" />
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : list.length === 0 ? (
          <EmptyState icon={<PhoneCall className="size-7" />} title={tab === 'overdue' ? 'پیگیری عقب‌افتاده‌ای ندارید 👏' : 'پیگیری‌ای در این بازه نیست'} action={<Button variant="soft" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'follow_up' })}>برنامه‌ریزی پیگیری</Button>} />
        ) : (
          <div className="divide-y divide-line">
            {list.map((f) => (
              <FollowUpCard key={f.id} fu={f} today={today} customer={f.customerId ? custMap.get(f.customerId) : undefined} lead={!f.customerId && f.leadId ? leadMap.get(f.leadId) : undefined} defaultSnoozeDays={1} />
            ))}
          </div>
        )}
      </Card>
      <p className="mt-3 text-xs text-fg-subtle">پیش‌فرض پیگیری مشتری: {faDigits(settings.reminders.customerFollowUpDays)} روز · سرنخ: {faDigits(settings.reminders.leadFollowUpDays)} روز (قابل تغییر در تنظیمات)</p>
    </div>
  );
}
