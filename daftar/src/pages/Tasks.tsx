import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CalendarClock, Kanban, List, Plus, SquareCheckBig, Sun } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { cn } from '@/lib/cn';
import { faDigits } from '@/lib/digits';
import { formatJalali, relativeDay, addDays, formatJalaliShort } from '@/lib/dates';
import { matchesQuery } from '@/lib/text';
import { toCsv, downloadFile } from '@/lib/csv';
import { toUserMessage } from '@/lib/errors';
import { PRIORITY, TASK_STATUS, options } from '@/domain/labels';
import { bucketTasks, compareTasks, isTaskOpen } from '@/domain/tasks';
import type { Task, TaskStatus } from '@/db/types';
import { moveTask } from '@/services/projects';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Checkbox, Select } from '@/components/ui/Field';
import { SearchInput } from '@/components/ui/SearchInput';
import { EmptyState } from '@/components/ui/States';
import { PriorityBadge, DueBadge } from '@/components/ui/Badge';
import { PageHeader, Segmented, Toolbar } from '@/components/ui/Page';
import { TaskRow } from '@/components/domain/Rows';

type View = 'today' | 'list' | 'kanban' | 'upcoming';

export default function Tasks() {
  const today = useToday();
  const d = useData(useShallow((s) => ({ tasks: s.tasks, projects: s.projects, customers: s.customers })));
  const [view, setView] = useState<View>('today');
  const [q, setQ] = useState('');
  const [project, setProject] = useState('');
  const [priority, setPriority] = useState('');
  const [status, setStatus] = useState('');
  const [showDone, setShowDone] = useState(false);
  const projMap = useMemo(() => new Map(d.projects.map((p) => [p.id, p.name])), [d.projects]);
  const filtered = useMemo(
    () =>
      d.tasks.filter((t) => {
        if (t.deletedAt) return false;
        if (project && t.projectId !== project) return false;
        if (priority && t.priority !== priority) return false;
        return !q || matchesQuery(q, t.title, t.description, t.notes, projMap.get(t.projectId ?? ''));
      }),
    [d.tasks, project, priority, q, projMap],
  );
  const buckets = useMemo(() => bucketTasks(filtered, today, 14), [filtered, today]);
  const counts = { today: buckets.today.length + buckets.overdue.length, upcoming: buckets.upcoming.length, open: filtered.filter(isTaskOpen).length };

  function exportCsv() {
    downloadFile(
      toCsv(filtered, [
        { header: 'عنوان', value: (t) => t.title },
        { header: 'وضعیت', value: (t) => TASK_STATUS[t.status].label },
        { header: 'اولویت', value: (t) => PRIORITY[t.priority].label },
        { header: 'تاریخ', value: (t) => (t.dueDate ? formatJalaliShort(t.dueDate) : '') },
        { header: 'ساعت', value: (t) => t.dueTime },
        { header: 'پروژه', value: (t) => projMap.get(t.projectId ?? '') },
        { header: 'توضیحات', value: (t) => t.description },
      ]),
      `tasks-${today}.csv`,
      'text/csv;charset=utf-8',
    );
  }

  return (
    <div>
      <PageHeader
        title="تسک‌ها"
        description={`${faDigits(counts.open)} تسک باز${buckets.overdue.length ? ` · ${faDigits(buckets.overdue.length)} عقب‌افتاده` : ''}`}
        icon={<SquareCheckBig />}
        actions={
          <>
            <Button onClick={exportCsv} disabled={!filtered.length}>
              CSV
            </Button>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'task' })}>
              تسک جدید
            </Button>
          </>
        }
      />
      <Toolbar>
        <Segmented
          label="نما"
          value={view}
          onChange={setView}
          options={[
            { value: 'today', label: <span className="inline-flex items-center gap-1"><Sun className="size-4" />امروز</span>, count: counts.today },
            { value: 'upcoming', label: <span className="inline-flex items-center gap-1"><CalendarClock className="size-4" />پیش رو</span>, count: counts.upcoming },
            { value: 'list', label: <span className="inline-flex items-center gap-1"><List className="size-4" />فهرست</span> },
            { value: 'kanban', label: <span className="inline-flex items-center gap-1"><Kanban className="size-4" />کانبان</span> },
          ]}
        />
        <SearchInput value={q} onChange={setQ} className="w-full sm:w-56" />
        <div className="w-44">
          <Select aria-label="پروژه" value={project} placeholder="همه پروژه‌ها" options={d.projects.filter((p) => !p.deletedAt).map((p) => ({ value: p.id, label: p.name }))} onValueChange={setProject} />
        </div>
        <div className="w-32">
          <Select aria-label="اولویت" value={priority} placeholder="همه اولویت‌ها" options={options(PRIORITY)} onValueChange={setPriority} />
        </div>
        {view === 'list' && (
          <>
            <div className="w-36">
              <Select aria-label="وضعیت" value={status} placeholder="همه وضعیت‌ها" options={options(TASK_STATUS)} onValueChange={setStatus} />
            </div>
            <Checkbox checked={showDone} onChange={setShowDone} label="نمایش انجام‌شده‌ها" />
          </>
        )}
      </Toolbar>

      {view === 'today' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <TaskGroup title="عقب‌افتاده" tone="danger" tasks={buckets.overdue} today={today} projMap={projMap} empty="تسک عقب‌افتاده‌ای ندارید 👏" />
          <TaskGroup title={`امروز — ${formatJalali(today, { weekday: true })}`} tasks={buckets.today} today={today} projMap={projMap} empty="برای امروز تسکی ندارید" onAdd={() => openForm({ type: 'task', initial: { dueDate: today } })} />
          {buckets.noDate.length > 0 && <TaskGroup title="بدون تاریخ" tasks={buckets.noDate} today={today} projMap={projMap} empty="" />}
        </div>
      )}

      {view === 'upcoming' && <Upcoming tasks={buckets.upcoming} today={today} projMap={projMap} />}

      {view === 'list' && (
        <Card>
          {(() => {
            const list = filtered.filter((t) => (status ? t.status === status : showDone || isTaskOpen(t))).sort((a, b) => Number(!isTaskOpen(a)) - Number(!isTaskOpen(b)) || compareTasks(a, b));
            return list.length ? (
              <div className="divide-y divide-line">
                {list.map((t) => (
                  <TaskRow key={t.id} task={t} today={today} projectName={projMap.get(t.projectId ?? '')} />
                ))}
              </div>
            ) : (
              <EmptyState icon={<SquareCheckBig className="size-7" />} title={d.tasks.some((t) => !t.deletedAt) ? 'تسکی با این فیلترها نیست' : 'هنوز تسکی ثبت نشده است.'} action={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'task' })}>ثبت تسک</Button>} />
            );
          })()}
        </Card>
      )}

      {view === 'kanban' && <KanbanBoard tasks={filtered} today={today} projMap={projMap} />}
    </div>
  );
}

function TaskGroup({ title, tasks, today, projMap, empty, tone, onAdd }: { title: string; tasks: Task[]; today: string; projMap: Map<string, string>; empty: string; tone?: 'danger'; onAdd?: () => void }) {
  return (
    <Card className={tone === 'danger' && tasks.length ? 'border-danger/40' : undefined}>
      <CardHeader
        title={<span className={tone === 'danger' && tasks.length ? 'text-danger-ink' : undefined}>{title}</span>}
        description={`${faDigits(tasks.length)} تسک`}
        actions={onAdd && <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={onAdd}>افزودن</Button>}
      />
      {tasks.length === 0 ? (
        <EmptyState compact title={empty} />
      ) : (
        <div className="divide-y divide-line">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} today={today} projectName={projMap.get(t.projectId ?? '')} />
          ))}
        </div>
      )}
    </Card>
  );
}

function Upcoming({ tasks, today, projMap }: { tasks: Task[]; today: string; projMap: Map<string, string> }) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i + 1));
  const byDay = new Map<string, Task[]>();
  for (const t of tasks) byDay.set(t.dueDate!, [...(byDay.get(t.dueDate!) ?? []), t]);
  if (!tasks.length) return <Card><EmptyState icon={<CalendarClock className="size-7" />} title="در ۱۴ روز آینده تسکی ندارید" /></Card>;
  return (
    <div className="space-y-4">
      {days
        .filter((dd) => byDay.has(dd))
        .map((dd) => (
          <Card key={dd}>
            <CardHeader title={formatJalali(dd, { weekday: true })} description={relativeDay(dd, today)} />
            <div className="divide-y divide-line">
              {byDay.get(dd)!.map((t) => (
                <TaskRow key={t.id} task={t} today={today} projectName={projMap.get(t.projectId ?? '')} compact />
              ))}
            </div>
          </Card>
        ))}
    </div>
  );
}

const COLUMNS: { status: TaskStatus; label: string; tone: string }[] = [
  { status: 'todo', label: 'انجام نشده', tone: 'bg-fg-subtle' },
  { status: 'in_progress', label: 'در حال انجام', tone: 'bg-primary' },
  { status: 'done', label: 'انجام شده', tone: 'bg-success' },
];

function KanbanBoard({ tasks, today, projMap }: { tasks: Task[]; today: string; projMap: Map<string, string> }) {
  const [over, setOver] = useState<TaskStatus | null>(null);
  const move = (id: string, status: TaskStatus) => moveTask(id, status).catch((e) => toast.error(toUserMessage(e)));
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
      <div className="grid min-w-[48rem] grid-cols-3 gap-4">
        {COLUMNS.map((col) => {
          const list = tasks
            .filter((t) => t.status === col.status)
            .sort((a, b) => (col.status === 'done' ? (b.completedAt ?? '').localeCompare(a.completedAt ?? '') : compareTasks(a, b)))
            .slice(0, col.status === 'done' ? 30 : 500);
          return (
            <div
              key={col.status}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(col.status);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                const id = e.dataTransfer.getData('text/task');
                setOver(null);
                if (id) move(id, col.status);
              }}
              className={cn('flex flex-col rounded-2xl bg-surface-2/70 p-2 transition-colors', over === col.status && 'bg-primary-soft ring-2 ring-primary/30')}
              aria-label={`ستون ${col.label}`}
            >
              <div className="mb-2 flex items-center gap-2 px-2 pt-1">
                <span className={cn('size-2 rounded-full', col.tone)} aria-hidden />
                <span className="text-sm font-semibold">{col.label}</span>
                <span className="num ms-auto text-xs text-fg-subtle">{faDigits(tasks.filter((t) => t.status === col.status).length)}</span>
              </div>
              <div className="flex min-h-32 flex-col gap-2">
                {list.map((t) => (
                  <div key={t.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/task', t.id)} className="group cursor-grab rounded-xl border border-line bg-surface p-3 shadow-card active:cursor-grabbing">
                    <button type="button" onClick={() => openForm({ type: 'task', id: t.id })} className="block w-full text-start">
                      <span className={cn('block text-sm font-medium', t.status === 'done' && 'text-fg-subtle line-through')}>{t.title}</span>
                      {t.projectId && <span className="mt-0.5 block truncate text-xs text-fg-subtle">{projMap.get(t.projectId)}</span>}
                    </button>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {t.status !== 'done' && t.dueDate && <DueBadge date={t.dueDate} today={today} />}
                      {t.priority !== 'medium' && t.priority !== 'low' && <PriorityBadge priority={t.priority} />}
                    </div>
                    {/* touch-friendly move buttons (drag & drop needs a mouse) */}
                    <div className="mt-2 flex gap-1 border-t border-line pt-2">
                      {COLUMNS.filter((c) => c.status !== t.status).map((c) => (
                        <button key={c.status} type="button" onClick={() => move(t.id, c.status)} className="rounded-md bg-surface-2 px-2 py-1 text-[0.7rem] text-fg-muted hover:bg-primary-soft hover:text-primary-ink">
                          ← {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {list.length === 0 && <p className="px-2 py-8 text-center text-xs text-fg-subtle">تسکی اینجا نیست</p>}
                {col.status === 'todo' && (
                  <button type="button" onClick={() => openForm({ type: 'task' })} className="flex items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong py-2 text-sm text-fg-subtle hover:bg-surface hover:text-fg">
                    <Plus className="size-4" /> تسک جدید
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
