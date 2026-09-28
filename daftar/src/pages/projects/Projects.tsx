import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Archive, Download, FolderKanban, LayoutGrid, List, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { faDigits } from '@/lib/digits';
import { addDays, formatJalaliShort } from '@/lib/dates';
import { matchesQuery } from '@/lib/text';
import { toCsv, downloadFile } from '@/lib/csv';
import { IN_PROGRESS_PROJECT_STATUSES, PRIORITY, PROJECT_STATUS, options } from '@/domain/labels';
import { isProjectOverdue, projectDaysRemaining, projectFinanceIndex, projectProgressIndex, sortProjectsByUrgency } from '@/domain/projects';
import { isTaskOpen } from '@/domain/tasks';
import type { Project } from '@/db/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/States';
import { Badge, PriorityBadge, StatusBadge } from '@/components/ui/Badge';
import { DateText, Money, Progress } from '@/components/ui/Display';
import { PageHeader, Segmented, SubNav, Toolbar } from '@/components/ui/Page';
import { ProjectCard } from '@/components/domain/Rows';

export default function Projects({ activeOnly = false }: { activeOnly?: boolean }) {
  const today = useToday();
  const navigate = useNavigate();
  const d = useData(useShallow((s) => ({ projects: s.projects, customers: s.customers, tasks: s.tasks, transactions: s.transactions })));
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [customer, setCustomer] = useState('');
  const [deadline, setDeadline] = useState('');
  const [archived, setArchived] = useState(false);
  const [view, setView] = useState<'cards' | 'table'>(activeOnly ? 'cards' : 'table');
  const cust = useMemo(() => new Map(d.customers.map((c) => [c.id, c.fullName])), [d.customers]);
  // one pass over transactions / tasks instead of one scan per row (and per sort comparison)
  const finIdx = useMemo(() => projectFinanceIndex(d.projects, d.transactions), [d.projects, d.transactions]);
  const progIdx = useMemo(() => projectProgressIndex(d.projects, d.tasks), [d.projects, d.tasks]);
  const openIdx = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of d.tasks) if (t.projectId && isTaskOpen(t)) m.set(t.projectId, (m.get(t.projectId) ?? 0) + 1);
    return m;
  }, [d.tasks]);
  const fin = (p: Project) => finIdx.get(p.id)!;
  const prog = (p: Project) => progIdx.get(p.id) ?? 0;

  const filtered = useMemo(() => {
    const base = d.projects.filter((p) => !p.deletedAt && (archived ? !!p.archivedAt : !p.archivedAt));
    return sortProjectsByUrgency(
      base.filter((p) => {
        if (activeOnly && !IN_PROGRESS_PROJECT_STATUSES.includes(p.status)) return false;
        if (status && p.status !== status) return false;
        if (priority && p.priority !== priority) return false;
        if (customer && p.customerId !== customer) return false;
        if (deadline === 'overdue' && !isProjectOverdue(p, today)) return false;
        if (deadline === 'week' && !(p.deadline && p.deadline >= today && p.deadline <= addDays(today, 7))) return false;
        if (deadline === 'month' && !(p.deadline && p.deadline >= today && p.deadline <= addDays(today, 30))) return false;
        if (deadline === 'none' && p.deadline) return false;
        return !q || matchesQuery(q, p.name, p.description, p.notes, cust.get(p.customerId ?? ''));
      }),
      today,
    );
  }, [d.projects, archived, activeOnly, status, priority, customer, deadline, q, cust, today]);

  const columns: Column<Project>[] = [
    {
      key: 'name',
      header: 'پروژه',
      cell: (p) => (
        <div>
          <div className="font-medium">{p.name}</div>
          <div className="text-xs text-fg-subtle">{cust.get(p.customerId ?? '') ?? 'بدون مشتری'}</div>
        </div>
      ),
      sortValue: (p) => p.name,
    },
    { key: 'status', header: 'وضعیت', cell: (p) => <StatusBadge def={PROJECT_STATUS[p.status]} />, sortValue: (p) => p.status },
    { key: 'priority', header: 'اولویت', cell: (p) => <PriorityBadge priority={p.priority} />, sortValue: (p) => ['urgent', 'high', 'medium', 'low'].indexOf(p.priority) },
    {
      key: 'deadline',
      header: 'موعد تحویل',
      cell: (p) => {
        const days = projectDaysRemaining(p, today);
        return (
          <div>
            <DateText date={p.deadline} />
            {days != null && p.status !== 'completed' && p.status !== 'cancelled' && (
              <div className={days < 0 ? 'text-xs text-danger-ink' : days <= 3 ? 'text-xs text-warning-ink' : 'text-xs text-fg-subtle'}>
                {days < 0 ? `${faDigits(-days)} روز گذشته` : days === 0 ? 'امروز' : `${faDigits(days)} روز مانده`}
              </div>
            )}
          </div>
        );
      },
      sortValue: (p) => p.deadline ?? '9999',
    },
    {
      key: 'progress',
      header: 'پیشرفت',
      cell: (p) => {
        const v = prog(p);
        return (
          <div className="w-28">
            <div className="num mb-1 text-xs">{faDigits(v)}٪</div>
            <Progress value={v} tone={v >= 100 ? 'success' : 'primary'} />
          </div>
        );
      },
      sortValue: (p) => prog(p),
    },
    { key: 'contract', header: 'قرارداد', cell: (p) => <Money amount={p.contractValue} />, sortValue: (p) => p.contractValue ?? 0 },
    { key: 'remaining', header: 'مانده دریافت', cell: (p) => <Money amount={fin(p).remaining} />, sortValue: (p) => fin(p).remaining ?? 0 },
    { key: 'tasks', header: 'تسک باز', cell: (p) => faDigits(openIdx.get(p.id) ?? 0), sortValue: (p) => openIdx.get(p.id) ?? 0 },
  ];

  function exportCsv() {
    downloadFile(
      toCsv(filtered, [
        { header: 'نام پروژه', value: (p) => p.name },
        { header: 'مشتری', value: (p) => cust.get(p.customerId ?? '') },
        { header: 'وضعیت', value: (p) => PROJECT_STATUS[p.status].label },
        { header: 'اولویت', value: (p) => PRIORITY[p.priority].label },
        { header: 'شروع', value: (p) => (p.startDate ? formatJalaliShort(p.startDate) : '') },
        { header: 'موعد تحویل', value: (p) => (p.deadline ? formatJalaliShort(p.deadline) : '') },
        { header: 'مبلغ قرارداد', value: (p) => p.contractValue },
        { header: 'دریافت‌شده', value: (p) => fin(p).received },
        { header: 'مانده', value: (p) => fin(p).remaining },
        { header: 'هزینه‌ها', value: (p) => fin(p).expenses },
        { header: 'پیشرفت٪', value: (p) => prog(p) },
      ]),
      `projects-${today}.csv`,
      'text/csv;charset=utf-8',
    );
  }

  const inProgressCount = d.projects.filter((p) => !p.deletedAt && !p.archivedAt && IN_PROGRESS_PROJECT_STATUSES.includes(p.status)).length;
  return (
    <div>
      <PageHeader
        title={activeOnly ? 'پروژه‌های فعال' : 'پروژه‌ها'}
        description={activeOnly ? 'مرتب‌شده به ترتیب: عقب‌افتاده، نزدیکی موعد، اولویت' : 'همه پروژه‌ها و وضعیت مالی آن‌ها'}
        icon={<FolderKanban />}
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'project' })}>
            پروژه جدید
          </Button>
        }
      />
      <SubNav
        items={[
          { to: '/projects/active', label: 'پروژه‌های فعال', count: inProgressCount },
          { to: '/projects', label: 'همه پروژه‌ها', end: true },
        ]}
      />
      <Toolbar>
        <Segmented
          label="نمایش"
          value={view}
          onChange={setView}
          options={[
            { value: 'cards', label: <LayoutGrid className="size-4" aria-label="کارتی" /> },
            { value: 'table', label: <List className="size-4" aria-label="جدولی" /> },
          ]}
        />
        <SearchInput value={q} onChange={setQ} className="w-full sm:w-56" />
        <div className="w-40">
          <Select aria-label="وضعیت" value={status} placeholder="همه وضعیت‌ها" options={options(PROJECT_STATUS).filter((o) => !activeOnly || IN_PROGRESS_PROJECT_STATUSES.includes(o.value))} onValueChange={setStatus} />
        </div>
        <div className="w-36">
          <Select aria-label="اولویت" value={priority} placeholder="همه اولویت‌ها" options={options(PRIORITY)} onValueChange={setPriority} />
        </div>
        <div className="w-40">
          <Select aria-label="مشتری" value={customer} placeholder="همه مشتریان" options={d.customers.filter((c) => !c.deletedAt).map((c) => ({ value: c.id, label: c.fullName }))} onValueChange={setCustomer} />
        </div>
        <div className="w-40">
          <Select
            aria-label="موعد"
            value={deadline}
            placeholder="همه موعدها"
            options={[
              { value: 'overdue', label: 'عقب‌افتاده' },
              { value: 'week', label: '۷ روز آینده' },
              { value: 'month', label: '۳۰ روز آینده' },
              { value: 'none', label: 'بدون موعد' },
            ]}
            onValueChange={setDeadline}
          />
        </div>
        {!activeOnly && (
          <Button size="sm" variant={archived ? 'soft' : 'ghost'} icon={<Archive className="size-4" />} onClick={() => setArchived(!archived)}>
            {archived ? 'پروژه‌های جاری' : 'بایگانی'}
          </Button>
        )}
        <Button className="ms-auto" icon={<Download className="size-4" />} onClick={exportCsv} disabled={!filtered.length}>
          CSV
        </Button>
      </Toolbar>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderKanban className="size-7" />}
            title={d.projects.some((p) => !p.deletedAt) ? (activeOnly ? 'پروژه فعالی با این فیلترها نیست' : 'پروژه‌ای با این فیلترها پیدا نشد') : 'هنوز پروژه‌ای ثبت نشده است.'}
            action={
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'project' })}>
                ثبت پروژه
              </Button>
            }
          />
        </Card>
      ) : view === 'cards' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => (
            <ProjectCard key={p.id} project={p} today={today} customerName={cust.get(p.customerId ?? '')} progress={prog(p)} remaining={fin(p).remaining} openTasks={openIdx.get(p.id) ?? 0} />
          ))}
        </div>
      ) : (
        <Card>
          <DataTable
            rows={filtered}
            columns={columns}
            rowKey={(p) => p.id}
            onRowClick={(p) => navigate(`/projects/${p.id}`)}
            rowClassName={(p) => (isProjectOverdue(p, today) ? 'bg-danger-soft/30' : undefined)}
            mobileCard={(p) => (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-medium">{p.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <StatusBadge def={PROJECT_STATUS[p.status]} />
                    {isProjectOverdue(p, today) && <Badge tone="danger">عقب‌افتاده</Badge>}
                  </div>
                </div>
                <div className="w-20">
                  <Progress value={prog(p)} />
                </div>
              </div>
            )}
          />
        </Card>
      )}
    </div>
  );
}
