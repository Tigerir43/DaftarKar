import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Download, Kanban, List, Plus, UserPlus, UserRoundCheck } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { cn } from '@/lib/cn';
import { matchesQuery } from '@/lib/text';
import { faDigits } from '@/lib/digits';
import { formatJalaliShort, relativeDay, weekRangeOf } from '@/lib/dates';
import { toCsv, downloadFile } from '@/lib/csv';
import { toUserMessage } from '@/lib/errors';
import { LEAD_STATUS, OPEN_LEAD_STATUSES, options } from '@/domain/labels';
import { nextFollowUpIndex } from '@/domain/crm';
import type { Lead, LeadStatus } from '@/db/types';
import { setLeadStatus } from '@/services/crm';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/States';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { DateText, Money } from '@/components/ui/Display';
import { Menu } from '@/components/ui/Menu';
import { PageHeader, Segmented, Toolbar } from '@/components/ui/Page';

type Row = Lead & { nextFu: string | null };

export default function Leads() {
  const today = useToday();
  const navigate = useNavigate();
  const d = useData(useShallow((s) => ({ leads: s.leads, follow_ups: s.follow_ups, channels: s.advertising_channels })));
  const [view, setView] = useState<'list' | 'pipeline'>('pipeline');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<string>('open');
  const [source, setSource] = useState('');
  const [fuFilter, setFuFilter] = useState('');
  const ch = useMemo(() => new Map(d.channels.map((c) => [c.id, c.name])), [d.channels]);
  const week = weekRangeOf(today);
  const fuIdx = useMemo(() => nextFollowUpIndex(d.follow_ups).byLead, [d.follow_ups]);
  const rows: Row[] = useMemo(
    () =>
      d.leads
        .filter((l) => !l.deletedAt)
        .map((l) => ({ ...l, nextFu: fuIdx.get(l.id) ?? null }))
        .filter((l) => {
          if (status === 'open' && !OPEN_LEAD_STATUSES.includes(l.status)) return false;
          if (status && status !== 'open' && status !== 'all' && l.status !== status) return false;
          if (source && l.sourceChannelId !== source) return false;
          if (fuFilter === 'overdue' && !(l.nextFu && l.nextFu < today)) return false;
          if (fuFilter === 'today' && l.nextFu !== today) return false;
          if (fuFilter === 'week' && !(l.nextFu && l.nextFu >= today && l.nextFu <= week.to)) return false;
          if (fuFilter === 'none' && l.nextFu) return false;
          return !q || matchesQuery(q, l.name, l.phone, l.business, l.requestedService, l.notes);
        }),
    [d, fuIdx, status, source, fuFilter, q, today, week.to],
  );
  const openValue = rows.filter((l) => OPEN_LEAD_STATUSES.includes(l.status)).reduce((s, l) => s + (l.estimatedValue ?? 0), 0);

  const changeStatus = (id: string, s: LeadStatus) =>
    setLeadStatus(id, s)
      .then(() => toast.success(`وضعیت به «${LEAD_STATUS[s].label}» تغییر کرد`))
      .catch((e) => toast.error(toUserMessage(e)));

  const leadMenu = (l: Row) => (
    <Menu
      items={[
        { label: 'تبدیل به مشتری', icon: <UserRoundCheck />, onSelect: () => openForm({ type: 'lead_convert', leadId: l.id }), hidden: !!l.convertedCustomerId },
        { label: 'برنامه پیگیری', onSelect: () => openForm({ type: 'follow_up', initial: { leadId: l.id } }), hidden: !OPEN_LEAD_STATUSES.includes(l.status) },
        { label: 'ثبت ارتباط', onSelect: () => openForm({ type: 'interaction', leadId: l.id }) },
        'sep',
        ...options(LEAD_STATUS)
          .filter((o) => o.value !== 'won' && o.value !== l.status)
          .map((o) => ({ label: `وضعیت: ${o.label}`, onSelect: () => changeStatus(l.id, o.value), hidden: !!l.convertedCustomerId })),
        'sep',
        { label: 'ویرایش', onSelect: () => openForm({ type: 'lead', id: l.id }) },
      ]}
    />
  );

  const columns: Column<Row>[] = [
    {
      key: 'name',
      header: 'نام',
      cell: (l) => (
        <div>
          <div className="font-medium">{l.name}</div>
          <div className="text-xs text-fg-subtle">{[l.business, l.phone && faDigits(l.phone)].filter(Boolean).join(' · ')}</div>
        </div>
      ),
      sortValue: (l) => l.name,
    },
    { key: 'svc', header: 'خدمت درخواستی', cell: (l) => l.requestedService || '—' },
    { key: 'value', header: 'ارزش تخمینی', cell: (l) => (l.estimatedValue ? <Money amount={l.estimatedValue} /> : '—'), sortValue: (l) => l.estimatedValue ?? 0 },
    { key: 'source', header: 'منبع', cell: (l) => (l.sourceChannelId ? ch.get(l.sourceChannelId) : '—') },
    { key: 'status', header: 'وضعیت', cell: (l) => <StatusBadge def={LEAD_STATUS[l.status]} />, sortValue: (l) => l.status },
    { key: 'first', header: 'اولین تماس', cell: (l) => <DateText date={l.initialContactDate} />, sortValue: (l) => l.initialContactDate },
    { key: 'fu', header: 'پیگیری بعدی', cell: (l) => <FuBadge date={l.nextFu} today={today} />, sortValue: (l) => l.nextFu ?? '9999' },
    { key: 'act', header: '', cell: (l) => <div onClick={(e) => e.stopPropagation()}>{leadMenu(l)}</div> },
  ];

  function exportCsv() {
    downloadFile(
      toCsv(rows, [
        { header: 'نام', value: (l) => l.name },
        { header: 'تلفن', value: (l) => l.phone },
        { header: 'کسب‌وکار', value: (l) => l.business },
        { header: 'خدمت درخواستی', value: (l) => l.requestedService },
        { header: 'ارزش تخمینی', value: (l) => l.estimatedValue },
        { header: 'منبع', value: (l) => ch.get(l.sourceChannelId ?? '') },
        { header: 'وضعیت', value: (l) => LEAD_STATUS[l.status].label },
        { header: 'اولین تماس', value: (l) => formatJalaliShort(l.initialContactDate) },
        { header: 'پیگیری بعدی', value: (l) => (l.nextFu ? formatJalaliShort(l.nextFu) : '') },
        { header: 'یادداشت', value: (l) => l.notes },
      ]),
      `leads-${today}.csv`,
      'text/csv;charset=utf-8',
    );
  }

  const pipelineStatuses: LeadStatus[] = ['new', 'contacted', 'negotiating', 'waiting'];

  return (
    <div>
      <PageHeader
        title="سرنخ‌ها"
        description={`${faDigits(d.leads.filter((l) => !l.deletedAt && OPEN_LEAD_STATUSES.includes(l.status)).length)} سرنخ باز${openValue ? ` · ارزش تخمینی ${faDigits(Math.round(openValue / 1e6))} میلیون` : ''}`}
        icon={<UserPlus />}
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'lead' })}>
            سرنخ جدید
          </Button>
        }
      />
      <Toolbar>
        <Segmented
          label="نمایش"
          value={view}
          onChange={setView}
          options={[
            { value: 'pipeline', label: <span className="inline-flex items-center gap-1"><Kanban className="size-4" />قیف فروش</span> },
            { value: 'list', label: <span className="inline-flex items-center gap-1"><List className="size-4" />فهرست</span> },
          ]}
        />
        <SearchInput value={q} onChange={setQ} className="w-full sm:w-60" />
        {view === 'list' && (
          <div className="w-44">
            <Select aria-label="وضعیت" value={status} options={[{ value: 'open', label: 'سرنخ‌های باز' }, { value: 'all', label: 'همه وضعیت‌ها' }, ...options(LEAD_STATUS)]} onValueChange={setStatus} />
          </div>
        )}
        <div className="w-36">
          <Select aria-label="منبع" value={source} placeholder="همه منابع" options={d.channels.map((c) => ({ value: c.id, label: c.name }))} onValueChange={setSource} />
        </div>
        <div className="w-40">
          <Select
            aria-label="پیگیری"
            value={fuFilter}
            placeholder="همه پیگیری‌ها"
            options={[
              { value: 'overdue', label: 'پیگیری عقب‌افتاده' },
              { value: 'today', label: 'پیگیری امروز' },
              { value: 'week', label: 'پیگیری این هفته' },
              { value: 'none', label: 'بدون پیگیری' },
            ]}
            onValueChange={setFuFilter}
          />
        </div>
        <Button className="ms-auto" icon={<Download className="size-4" />} onClick={exportCsv} disabled={!rows.length}>
          CSV
        </Button>
      </Toolbar>

      {view === 'pipeline' ? (
        <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          <div className="grid min-w-[56rem] grid-cols-4 gap-4">
            {pipelineStatuses.map((st) => {
              const list = d.leads
                .filter((l) => !l.deletedAt && l.status === st)
                .map((l) => ({ ...l, nextFu: fuIdx.get(l.id) ?? null }))
                .filter((l) => (!source || l.sourceChannelId === source) && (!q || matchesQuery(q, l.name, l.phone, l.business, l.requestedService)))
                .sort((a, b) => (a.nextFu ?? '9999').localeCompare(b.nextFu ?? '9999'));
              return (
                <div
                  key={st}
                  className="flex flex-col rounded-2xl bg-surface-2/70 p-2"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    const id = e.dataTransfer.getData('text/lead');
                    if (id) changeStatus(id, st);
                  }}
                >
                  <div className="mb-2 flex items-center justify-between px-2 pt-1">
                    <StatusBadge def={LEAD_STATUS[st]} />
                    <span className="num text-xs text-fg-subtle">{faDigits(list.length)}</span>
                  </div>
                  <div className="flex min-h-24 flex-col gap-2">
                    {list.map((l) => (
                      <div
                        key={l.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('text/lead', l.id)}
                        onClick={() => navigate(`/leads/${l.id}`)}
                        className="cursor-pointer rounded-xl border border-line bg-surface p-3 shadow-card hover:border-line-strong"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            {/* real link so the card is reachable & openable by keyboard */}
                            <Link to={`/leads/${l.id}`} onClick={(e) => e.stopPropagation()} className="block truncate text-sm font-semibold hover:text-primary-ink">
                              {l.name}
                            </Link>
                            <div className="truncate text-xs text-fg-subtle">{l.requestedService || l.business || '—'}</div>
                          </div>
                          <div onClick={(e) => e.stopPropagation()}>{leadMenu(l)}</div>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {l.estimatedValue ? <Badge tone="success"><Money amount={l.estimatedValue} /></Badge> : null}
                          {l.sourceChannelId && <Badge>{ch.get(l.sourceChannelId)}</Badge>}
                          <FuBadge date={l.nextFu} today={today} />
                        </div>
                      </div>
                    ))}
                    {list.length === 0 && <p className="px-2 py-6 text-center text-xs text-fg-subtle">خالی — کارت‌ها را اینجا بکشید</p>}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-fg-subtle">برای تغییر وضعیت، کارت را بین ستون‌ها بکشید یا از منوی کارت استفاده کنید. سرنخ‌های موفق، از دست رفته و بدون نیاز به پیگیری در نمای فهرست قابل مشاهده‌اند.</p>
        </div>
      ) : (
        <Card>
          <DataTable
            rows={rows}
            columns={columns}
            rowKey={(l) => l.id}
            initialSort={{ key: 'fu', dir: 'asc' }}
            onRowClick={(l) => navigate(`/leads/${l.id}`)}
            mobileCard={(l) => (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-medium">{l.name}</div>
                  <div className="truncate text-xs text-fg-subtle">{l.requestedService || l.business}</div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <StatusBadge def={LEAD_STATUS[l.status]} />
                  <FuBadge date={l.nextFu} today={today} />
                </div>
              </div>
            )}
            empty={
              <EmptyState
                icon={<UserPlus className="size-7" />}
                title={d.leads.some((l) => !l.deletedAt) ? 'سرنخی با این فیلترها پیدا نشد' : 'هنوز سرنخی ثبت نشده است.'}
                description="هر کسی که برای اولین بار تماس می‌گیرد را به عنوان سرنخ ثبت کنید تا پیگیری‌اش فراموش نشود."
                action={
                  <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'lead' })}>
                    ثبت سرنخ
                  </Button>
                }
              />
            }
          />
        </Card>
      )}
    </div>
  );
}

export function FuBadge({ date, today }: { date: string | null; today: string }) {
  if (!date) return null;
  return <Badge tone={date < today ? 'danger' : date === today ? 'warning' : 'info'} className={cn('num')}>پیگیری {relativeDay(date, today)}</Badge>;
}
