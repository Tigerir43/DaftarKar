import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  CalendarDays,
  ExternalLink,
  Paperclip,
  Pencil,
  Plus,
  Send,
  SquareCheckBig,
  Trash2,
  TrendingDown,
  TrendingUp,
  User,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { askConfirm, openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { usePaidMaps } from '@/hooks/useDerived';
import { cn } from '@/lib/cn';
import { faDigits, formatPercent } from '@/lib/digits';
import { formatDateTime, formatJalali, localDateOf } from '@/lib/dates';
import { safeHref } from '@/lib/text';
import { useBusyAction } from '@/hooks/useBusyAction';
import { PROJECT_STATUS, OBLIGATION_STATUS, options } from '@/domain/labels';
import { isProjectOverdue, projectDaysRemaining, projectFinance, projectProgress } from '@/domain/projects';
import { obligationSummary, planSummary } from '@/domain/obligations';
import { compareTasks } from '@/domain/tasks';
import type { ProjectStatus } from '@/db/types';
import { addProjectNote, createTask, setProjectArchived, setProjectProgress, setProjectStatus } from '@/services/projects';
import { softDelete } from '@/services/trash';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge, PriorityBadge, StatusBadge } from '@/components/ui/Badge';
import { DateText, KeyValue, Money, Progress } from '@/components/ui/Display';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Select, Textarea, Input } from '@/components/ui/Field';
import { Tabs } from '@/components/ui/Tabs';
import { Menu } from '@/components/ui/Menu';
import { Timeline } from '@/components/domain/Timeline';
import { TaskRow, TxMobile } from '@/components/domain/Rows';

export default function ProjectDetail() {
  const { id = '' } = useParams();
  const today = useToday();
  const navigate = useNavigate();
  const d = useData(
    useShallow((s) => ({
      projects: s.projects,
      customers: s.customers,
      tasks: s.tasks,
      transactions: s.transactions,
      obligations: s.obligations,
      plans: s.installment_plans,
      installments: s.installments,
      notes: s.notes,
      activity: s.activity_log,
      accounts: s.accounts,
      categories: s.categories,
    })),
  );
  const paid = usePaidMaps();
  const [noteText, setNoteText] = useState('');
  const [quickTask, setQuickTask] = useState('');
  const taskAction = useBusyAction();
  const noteAction = useBusyAction();
  const p = d.projects.find((x) => x.id === id);
  const fin = useMemo(() => (p ? projectFinance(p, d.transactions) : null), [p, d.transactions]);
  const tasks = useMemo(() => d.tasks.filter((t) => !t.deletedAt && t.projectId === id), [d.tasks, id]);
  if (!p || !fin) return <ErrorState title="پروژه پیدا نشد" description="ممکن است این پروژه حذف شده باشد." onRetry={() => navigate('/projects')} />;

  const customer = d.customers.find((c) => c.id === p.customerId);
  const progress = projectProgress(p, d.tasks);
  const days = projectDaysRemaining(p, today);
  const overdue = isProjectOverdue(p, today);
  const txs = d.transactions.filter((t) => !t.deletedAt && t.projectId === id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const obligations = d.obligations.filter((o) => !o.deletedAt && o.projectId === id).map((o) => ({ o, s: obligationSummary(o, paid.obligations.get(o.id) ?? 0, today) }));
  const plans = d.plans.filter((x) => !x.deletedAt && x.projectId === id).map((x) => ({ x, s: planSummary(x, d.installments, paid.installments, today) }));
  const notes = d.notes.filter((n) => !n.deletedAt && n.projectId === id).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const accMap = new Map(d.accounts.map((a) => [a.id, a.name]));
  const catMap = new Map(d.categories.map((c) => [c.id, c.name]));
  const openTasks = tasks.filter((t) => t.status === 'todo' || t.status === 'in_progress');

  const addTask = () => {
    if (!quickTask.trim()) return;
    taskAction.run(async () => {
      await createTask({ title: quickTask, projectId: p.id, dueDate: null });
      setQuickTask('');
    }, 'تسک اضافه شد');
  };

  return (
    <div className="space-y-6">
      <Link to="/projects/active" className="inline-flex items-center gap-1 text-sm text-fg-subtle hover:text-fg">
        <ArrowRight className="size-4" /> پروژه‌ها
      </Link>
      {p.deletedAt && <p className="rounded-xl bg-danger-soft px-4 py-2 text-sm text-danger-ink">این پروژه در سطل بازیافت است و در فهرست‌ها و گزارش‌های پروژه نمایش داده نمی‌شود (تراکنش‌های آن همچنان در حساب‌ها منظور می‌شوند).</p>}
      <Card className={cn('p-5', overdue && 'border-danger/40')}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold">{p.name}</h1>
              <PriorityBadge priority={p.priority} />
              {p.archivedAt && <Badge>بایگانی</Badge>}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted">
              {customer ? (
                <Link to={`/customers/${customer.id}`} className="inline-flex items-center gap-1 hover:text-primary-ink">
                  <User className="size-4" />
                  {customer.fullName}
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <User className="size-4" />
                  بدون مشتری
                </span>
              )}
              {p.serviceTypeId && <span>{catMap.get(p.serviceTypeId)}</span>}
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="size-4" />
                {p.deadline ? `تحویل: ${formatJalali(p.deadline)}` : 'بدون موعد'}
              </span>
              {days != null && p.status !== 'completed' && p.status !== 'cancelled' && (
                <Badge tone={days < 0 ? 'danger' : days <= 3 ? 'warning' : 'info'}>{days < 0 ? `${faDigits(-days)} روز از موعد گذشته` : days === 0 ? 'تحویل امروز' : `${faDigits(days)} روز تا تحویل`}</Badge>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-44">
              <Select aria-label="وضعیت پروژه" value={p.status} options={options(PROJECT_STATUS)} onValueChange={(v) => setProjectStatus(p.id, v as ProjectStatus).then(() => toast.success(`وضعیت: ${PROJECT_STATUS[v as ProjectStatus].label}`))} />
            </div>
            <Button icon={<Pencil className="size-4" />} onClick={() => openForm({ type: 'project', id: p.id })}>
              ویرایش
            </Button>
            <Menu
              items={[
                { label: 'ثبت دریافت از مشتری', icon: <TrendingUp />, onSelect: () => openForm({ type: 'transaction', txType: 'income', initial: { projectId: p.id, customerId: p.customerId } }) },
                { label: 'ثبت هزینه پروژه', icon: <TrendingDown />, onSelect: () => openForm({ type: 'transaction', txType: 'expense', initial: { projectId: p.id } }) },
                { label: 'ثبت طلب / پیش‌فاکتور', icon: <Plus />, onSelect: () => openForm({ type: 'obligation', direction: 'receivable', initial: { projectId: p.id, customerId: p.customerId, counterpartyName: customer?.fullName ?? '', amount: fin.remaining ?? undefined } }) },
                { label: 'تسک جدید', icon: <SquareCheckBig />, onSelect: () => openForm({ type: 'task', initial: { projectId: p.id, customerId: p.customerId } }) },
                'sep',
                p.archivedAt
                  ? { label: 'خروج از بایگانی', icon: <ArchiveRestore />, onSelect: () => setProjectArchived(p.id, false) }
                  : { label: 'بایگانی', icon: <Archive />, onSelect: () => setProjectArchived(p.id, true).then(() => toast.success('پروژه بایگانی شد')) },
                {
                  label: 'حذف',
                  icon: <Trash2 />,
                  danger: true,
                  onSelect: () =>
                    askConfirm({
                      title: 'حذف پروژه',
                      message: `«${p.name}» به سطل بازیافت منتقل می‌شود. تراکنش‌ها و تسک‌های مرتبط حذف نمی‌شوند. برای پروژه‌های تمام‌شده «بایگانی» توصیه می‌شود.`,
                      confirmLabel: 'انتقال به سطل بازیافت',
                      tone: 'danger',
                      onConfirm: async () => {
                        await softDelete('projects', p.id);
                        navigate('/projects');
                      },
                    }),
                },
              ]}
            />
          </div>
        </div>
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <span className="text-fg-muted">پیشرفت {p.progressMode === 'tasks' ? `(از روی ${faDigits(tasks.filter((t) => t.status !== 'cancelled').length)} تسک)` : '(دستی)'}</span>
            <span className="num font-semibold">{faDigits(progress)}٪</span>
          </div>
          <Progress value={progress} tone={overdue ? 'danger' : progress >= 100 ? 'success' : 'primary'} className="h-2.5" />
          {p.progressMode === 'manual' && p.status !== 'completed' && (
            <input type="range" min={0} max={100} step={5} defaultValue={p.progress} onMouseUp={(e) => setProjectProgress(p.id, Number((e.target as HTMLInputElement).value))} onKeyUp={(e) => setProjectProgress(p.id, Number((e.target as HTMLInputElement).value))} onTouchEnd={(e) => setProjectProgress(p.id, Number((e.target as HTMLInputElement).value))} className="mt-2 w-full accent-[var(--primary)]" aria-label="تنظیم درصد پیشرفت" />
          )}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Fin label="مبلغ قرارداد" value={<Money amount={fin.contractValue} />} />
        <Fin label="دریافت‌شده" value={<Money amount={fin.received} tone="income" />} />
        <Fin label="مانده دریافت" value={<Money amount={fin.remaining} />} highlight={!!fin.remaining} />
        <Fin label="هزینه‌های پروژه" value={<Money amount={fin.expenses} tone={fin.expenses ? 'expense' : undefined} />} hint={fin.budget ? `${formatPercent(fin.budgetUsedPercent)} از بودجه` : undefined} />
        <Fin label="درآمد خالص تاکنون" value={<Money amount={fin.netRevenue} tone="auto" />} hint="دریافتی − هزینه" />
        <Fin label="سود تخمینی" value={fin.estimatedProfit != null ? <Money amount={fin.estimatedProfit} tone="auto" /> : 'نامشخص'} hint={fin.estimatedProfit != null ? 'برآورد: قرارداد − هزینه‌ها' : 'مبلغ قرارداد ثبت نشده'} />
      </div>

      <Tabs
        tabs={[
          {
            value: 'overview',
            label: 'نمای کلی',
            content: (
              <div className="grid gap-6 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardHeader title="توضیحات" />
                  <CardBody>
                    {p.description ? <p className="text-sm leading-7 whitespace-pre-wrap">{p.description}</p> : <p className="text-sm text-fg-subtle">توضیحی ثبت نشده است.</p>}
                    {p.notes && <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm whitespace-pre-wrap">{p.notes}</p>}
                    <h3 className="mt-6 mb-2 flex items-center gap-1 text-sm font-semibold">
                      <Paperclip className="size-4" /> پیوست‌ها
                    </h3>
                    {p.attachments.length === 0 ? (
                      <p className="text-sm text-fg-subtle">پیوستی ثبت نشده. از «ویرایش» لینک فایل‌ها را اضافه کنید.</p>
                    ) : (
                      <ul className="space-y-1">
                        {p.attachments.map((a) => (
                          <li key={a.id} className="flex items-center gap-2 text-sm">
                            <Paperclip className="size-4 text-fg-subtle" />
                            {safeHref(a.link) ? (
                              <a href={safeHref(a.link)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary-ink hover:underline">
                                {a.name} <ExternalLink className="size-3" />
                              </a>
                            ) : (
                              a.name
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardBody>
                </Card>
                <Card className="self-start">
                  <CardHeader title="مشخصات" />
                  <CardBody>
                    <dl className="divide-y divide-line">
                      <KeyValue label="وضعیت"><StatusBadge def={PROJECT_STATUS[p.status]} /></KeyValue>
                      <KeyValue label="تاریخ شروع"><DateText date={p.startDate} /></KeyValue>
                      <KeyValue label="موعد تحویل"><DateText date={p.deadline} /></KeyValue>
                      {p.completedAt && <KeyValue label="تاریخ تکمیل"><DateText date={localDateOf(p.completedAt)} /></KeyValue>}
                      <KeyValue label="بودجه هزینه"><Money amount={p.budget} /></KeyValue>
                      <KeyValue label="تسک‌های باز">{faDigits(openTasks.length)}</KeyValue>
                    </dl>
                  </CardBody>
                </Card>
              </div>
            ),
          },
          {
            value: 'tasks',
            label: 'تسک‌ها',
            count: openTasks.length,
            content: (
              <Card>
                <form
                  className="flex gap-2 border-b border-line p-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    addTask();
                  }}
                >
                  <Input value={quickTask} onChange={(e) => setQuickTask(e.target.value)} placeholder="افزودن سریع تسک به این پروژه…" aria-label="عنوان تسک جدید" />
                  <Button type="submit" variant="primary" icon={<Plus className="size-4" />} disabled={!quickTask.trim()} loading={taskAction.busy}>
                    افزودن
                  </Button>
                </form>
                {tasks.length === 0 ? (
                  <EmptyState compact title="تسکی برای این پروژه ثبت نشده" />
                ) : (
                  <div className="divide-y divide-line">
                    {tasks
                      .slice()
                      .sort((a, b) => Number(a.status === 'done' || a.status === 'cancelled') - Number(b.status === 'done' || b.status === 'cancelled') || compareTasks(a, b))
                      .map((t) => (
                        <TaskRow key={t.id} task={t} today={today} showProject={false} />
                      ))}
                  </div>
                )}
              </Card>
            ),
          },
          {
            value: 'finance',
            label: 'امور مالی',
            count: txs.length,
            content: (
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader
                    title="تراکنش‌های پروژه"
                    actions={
                      <>
                        <Button size="sm" variant="ghost" icon={<TrendingUp className="size-4" />} onClick={() => openForm({ type: 'transaction', txType: 'income', initial: { projectId: p.id, customerId: p.customerId } })}>
                          دریافت
                        </Button>
                        <Button size="sm" variant="ghost" icon={<TrendingDown className="size-4" />} onClick={() => openForm({ type: 'transaction', txType: 'expense', initial: { projectId: p.id } })}>
                          هزینه
                        </Button>
                      </>
                    }
                  />
                  {txs.length === 0 ? (
                    <EmptyState compact title="تراکنشی برای این پروژه ثبت نشده" />
                  ) : (
                    <ul className="divide-y divide-line">
                      {txs.map((t) => (
                        <li key={t.id}>
                          <button type="button" className="w-full px-5 py-3 text-start hover:bg-surface-2/60" onClick={() => openForm({ type: 'transaction', id: t.id })}>
                            <TxMobile t={t} accountName={accMap.get(t.accountId)} categoryName={catMap.get(t.categoryId ?? '')} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <Card>
                  <CardHeader title="مطالبات و اقساط پروژه" />
                  {obligations.length + plans.length === 0 ? (
                    <EmptyState compact title="مطالبه یا قسطی ثبت نشده" />
                  ) : (
                    <ul className="divide-y divide-line">
                      {obligations.map(({ o, s }) => (
                        <li key={o.id}>
                          <button type="button" onClick={() => openForm({ type: 'obligation_view', id: o.id })} className="flex w-full items-center justify-between gap-2 px-5 py-3 text-start hover:bg-surface-2/60">
                            <span>
                              <span className="block text-sm font-medium">{o.title || o.counterpartyName}</span>
                              <StatusBadge def={OBLIGATION_STATUS[s.status]} />
                            </span>
                            <Money amount={s.remaining} className="font-semibold" />
                          </button>
                        </li>
                      ))}
                      {plans.map(({ x, s }) => (
                        <li key={x.id}>
                          <button type="button" onClick={() => openForm({ type: 'installment_plan_view', id: x.id })} className="flex w-full items-center justify-between gap-2 px-5 py-3 text-start hover:bg-surface-2/60">
                            <span className="text-sm font-medium">{x.title}</span>
                            <Money amount={s.remainingAmount} className="font-semibold" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="border-t border-line px-5 py-3 text-xs leading-6 text-fg-subtle">«درآمد» پروژه یعنی مبالغ دریافت‌شده؛ «سود تخمینی» = مبلغ قرارداد منهای هزینه‌های ثبت‌شده برای پروژه و فقط یک برآورد است.</p>
                </Card>
              </div>
            ),
          },
          {
            value: 'timeline',
            label: 'خط زمانی',
            content: (
              <Card>
                <CardBody className="pt-5">
                  <Timeline entries={d.activity.filter((a) => a.projectId === id)} />
                </CardBody>
              </Card>
            ),
          },
          {
            value: 'notes',
            label: 'یادداشت‌ها',
            count: notes.length,
            content: (
              <Card>
                <form
                  className="border-b border-line p-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!noteText.trim()) return;
                    noteAction.run(async () => {
                      await addProjectNote(p.id, noteText);
                      setNoteText('');
                    }, 'یادداشت اضافه شد');
                  }}
                >
                  <Textarea value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="یادداشت جدید درباره این پروژه…" rows={2} aria-label="متن یادداشت" />
                  <div className="mt-2 flex justify-end">
                    <Button type="submit" size="sm" variant="primary" icon={<Send className="size-4" />} disabled={!noteText.trim()} loading={noteAction.busy}>
                      ثبت یادداشت
                    </Button>
                  </div>
                </form>
                {notes.length === 0 ? (
                  <EmptyState compact title="یادداشتی ثبت نشده" />
                ) : (
                  <ul className="divide-y divide-line">
                    {notes.map((n) => (
                      <li key={n.id}>
                        <button type="button" onClick={() => openForm({ type: 'note', id: n.id })} className="w-full px-5 py-3 text-start hover:bg-surface-2/60">
                          <p className="text-sm whitespace-pre-wrap">{n.content || n.title}</p>
                          <span className="num mt-1 block text-xs text-fg-subtle">{formatDateTime(n.createdAt)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            ),
          },
        ]}
      />
    </div>
  );
}

function Fin({ label, value, hint, highlight }: { label: string; value: React.ReactNode; hint?: string; highlight?: boolean }) {
  return (
    <div className={cn('rounded-2xl border bg-surface px-4 py-3 shadow-card', highlight ? 'border-warning/40' : 'border-line')}>
      <div className="text-xs text-fg-subtle">{label}</div>
      <div className="mt-1 truncate text-sm font-bold sm:text-base">{value}</div>
      {hint && <div className="mt-0.5 text-[0.7rem] text-fg-subtle">{hint}</div>}
    </div>
  );
}
