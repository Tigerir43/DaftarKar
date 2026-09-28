import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Archive, Download, MessageCircle, Phone, Plus, Users } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { matchesQuery, phoneHref, whatsappHref } from '@/lib/text';
import { formatJalaliShort, localDateOf, relativeDay } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { toCsv, downloadFile } from '@/lib/csv';
import { nextFollowUpIndex } from '@/domain/crm';
import type { Customer } from '@/db/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/States';
import { Badge } from '@/components/ui/Badge';
import { DateText, Money } from '@/components/ui/Display';
import { PageHeader, Toolbar } from '@/components/ui/Page';
import { cn } from '@/lib/cn';

type Row = Customer & { revenue: number; projects: number; nextFu: string | null };

export default function Customers() {
  const today = useToday();
  const navigate = useNavigate();
  const d = useData(useShallow((s) => ({ customers: s.customers, transactions: s.transactions, projects: s.projects, follow_ups: s.follow_ups, categories: s.categories, channels: s.advertising_channels })));
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [source, setSource] = useState('');
  const [archived, setArchived] = useState(false);
  const cat = useMemo(() => new Map(d.categories.map((c) => [c.id, c.name])), [d.categories]);
  const ch = useMemo(() => new Map(d.channels.map((c) => [c.id, c.name])), [d.channels]);
  const rows: Row[] = useMemo(() => {
    const revenue = new Map<string, number>();
    for (const t of d.transactions) if (!t.deletedAt && t.type === 'income' && t.customerId) revenue.set(t.customerId, (revenue.get(t.customerId) ?? 0) + t.amount);
    const projects = new Map<string, number>();
    for (const p of d.projects) if (!p.deletedAt && p.customerId) projects.set(p.customerId, (projects.get(p.customerId) ?? 0) + 1);
    const nextFu = nextFollowUpIndex(d.follow_ups).byCustomer;
    return d.customers
      .filter((c) => !c.deletedAt && (archived ? !!c.archivedAt : !c.archivedAt))
      .filter((c) => (!type || c.typeId === type) && (!source || c.sourceChannelId === source))
      .filter((c) => !q || matchesQuery(q, c.fullName, c.businessName, c.mobile, c.phone2, c.city, c.email, c.instagram, c.notes))
      .map((c) => ({ ...c, revenue: revenue.get(c.id) ?? 0, projects: projects.get(c.id) ?? 0, nextFu: nextFu.get(c.id) ?? null }));
  }, [d, q, type, source, archived]);
  const archivedCount = d.customers.filter((c) => !c.deletedAt && c.archivedAt).length;

  const columns: Column<Row>[] = [
    {
      key: 'name',
      header: 'نام',
      cell: (c) => (
        <div className="flex items-center gap-3">
          <Avatar name={c.fullName} />
          <div className="min-w-0">
            <div className="truncate font-medium">{c.fullName}</div>
            <div className="truncate text-xs text-fg-subtle">{[c.businessName, c.city].filter(Boolean).join(' · ') || '—'}</div>
          </div>
        </div>
      ),
      sortValue: (c) => c.fullName,
    },
    { key: 'mobile', header: 'موبایل', cell: (c) => (c.mobile ? <span className="num" dir="ltr">{faDigits(c.mobile)}</span> : '—') },
    { key: 'type', header: 'نوع / منبع', cell: (c) => <div className="flex flex-wrap gap-1">{c.typeId && <Badge tone="violet">{cat.get(c.typeId)}</Badge>}{c.sourceChannelId && <Badge>{ch.get(c.sourceChannelId)}</Badge>}</div> },
    { key: 'projects', header: 'پروژه', cell: (c) => faDigits(c.projects), sortValue: (c) => c.projects },
    { key: 'revenue', header: 'درآمد کل', cell: (c) => <Money amount={c.revenue} />, sortValue: (c) => c.revenue },
    { key: 'last', header: 'آخرین تماس', cell: (c) => <DateText date={c.lastContactDate} />, sortValue: (c) => c.lastContactDate ?? '' },
    {
      key: 'next',
      header: 'پیگیری بعدی',
      cell: (c) => (c.nextFu ? <Badge tone={c.nextFu < today ? 'danger' : c.nextFu === today ? 'warning' : 'info'}>{relativeDay(c.nextFu, today)}</Badge> : <span className="text-fg-subtle">—</span>),
      sortValue: (c) => c.nextFu ?? '9999',
    },
    {
      key: 'act',
      header: '',
      cell: (c) => (
        <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
          {c.mobile && (
            <a href={phoneHref(c.mobile)} className="grid size-8 place-items-center rounded-lg text-fg-subtle hover:bg-surface-2" aria-label={`تماس با ${c.fullName}`}>
              <Phone className="size-4" />
            </a>
          )}
          {whatsappHref(c.whatsapp || c.mobile) && (
            <a href={whatsappHref(c.whatsapp || c.mobile)} target="_blank" rel="noopener noreferrer" className="grid size-8 place-items-center rounded-lg text-success-ink hover:bg-success-soft" aria-label={`واتساپ ${c.fullName}`}>
              <MessageCircle className="size-4" />
            </a>
          )}
        </div>
      ),
    },
  ];

  function exportCsv() {
    downloadFile(
      toCsv(rows, [
        { header: 'نام', value: (c) => c.fullName },
        { header: 'موبایل', value: (c) => c.mobile },
        { header: 'تلفن دوم', value: (c) => c.phone2 },
        { header: 'کسب‌وکار', value: (c) => c.businessName },
        { header: 'شهر', value: (c) => c.city },
        { header: 'ایمیل', value: (c) => c.email },
        { header: 'اینستاگرام', value: (c) => c.instagram },
        { header: 'نوع', value: (c) => cat.get(c.typeId ?? '') },
        { header: 'منبع', value: (c) => ch.get(c.sourceChannelId ?? '') },
        { header: 'درآمد کل', value: (c) => c.revenue },
        { header: 'تاریخ ثبت', value: (c) => formatJalaliShort(localDateOf(c.createdAt)) },
        { header: 'آخرین تماس', value: (c) => (c.lastContactDate ? formatJalaliShort(c.lastContactDate) : '') },
        { header: 'یادداشت', value: (c) => c.notes },
      ]),
      `customers-${today}.csv`,
      'text/csv;charset=utf-8',
    );
  }

  return (
    <div>
      <PageHeader
        title="مشتریان"
        description={`${faDigits(d.customers.filter((c) => !c.deletedAt && !c.archivedAt).length)} مشتری فعال`}
        icon={<Users />}
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'customer' })}>
            مشتری جدید
          </Button>
        }
      />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="نام، شماره، کسب‌وکار، شهر…" className="w-full sm:w-72" />
        <div className="w-40">
          <Select aria-label="نوع مشتری" value={type} placeholder="همه انواع" options={d.categories.filter((c) => c.kind === 'customerType').map((c) => ({ value: c.id, label: c.name }))} onValueChange={setType} />
        </div>
        <div className="w-36">
          <Select aria-label="منبع" value={source} placeholder="همه منابع" options={d.channels.map((c) => ({ value: c.id, label: c.name }))} onValueChange={setSource} />
        </div>
        {(archivedCount > 0 || archived) && (
          <Button size="sm" variant={archived ? 'soft' : 'ghost'} icon={<Archive className="size-4" />} onClick={() => setArchived(!archived)}>
            {archived ? 'نمایش مشتریان فعال' : `بایگانی (${faDigits(archivedCount)})`}
          </Button>
        )}
        <Button className="ms-auto" icon={<Download className="size-4" />} onClick={exportCsv} disabled={!rows.length}>
          CSV
        </Button>
      </Toolbar>
      <Card>
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(c) => c.id}
          initialSort={{ key: 'name', dir: 'asc' }}
          onRowClick={(c) => navigate(`/customers/${c.id}`)}
          mobileCard={(c) => (
            <div className="flex items-center gap-3">
              <Avatar name={c.fullName} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{c.fullName}</div>
                <div className="truncate text-xs text-fg-subtle">{[c.businessName, c.mobile && faDigits(c.mobile)].filter(Boolean).join(' · ')}</div>
              </div>
              {c.nextFu && <Badge tone={c.nextFu < today ? 'danger' : c.nextFu === today ? 'warning' : 'info'}>{relativeDay(c.nextFu, today)}</Badge>}
            </div>
          )}
          empty={
            <EmptyState
              icon={<Users className="size-7" />}
              title={d.customers.some((c) => !c.deletedAt) ? 'مشتری‌ای با این مشخصات پیدا نشد' : 'هنوز مشتری‌ای ثبت نشده است.'}
              action={
                <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'customer' })}>
                  ثبت مشتری
                </Button>
              }
            />
          }
        />
      </Card>
    </div>
  );
}

const AVATAR_TONES = ['bg-primary-soft text-primary-ink', 'bg-violet-soft text-violet-ink', 'bg-success-soft text-success-ink', 'bg-orange-soft text-orange-ink', 'bg-info-soft text-info-ink'];

export function Avatar({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  const initial = name.trim().charAt(0) || '؟';
  const tone = AVATAR_TONES[[...name].reduce((s, ch) => s + ch.charCodeAt(0), 0) % AVATAR_TONES.length];
  return <span className={cn('grid shrink-0 place-items-center rounded-full font-bold', tone, size === 'lg' ? 'size-14 text-xl' : 'size-9 text-sm')}>{initial}</span>;
}
