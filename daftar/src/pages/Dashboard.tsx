import { useMemo } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CalendarClock,
  Check,
  CircleCheck,
  FlaskConical,
  FolderKanban,
  HandCoins,
  Landmark,
  Lightbulb,
  PhoneCall,
  PiggyBank,
  Plus,
  Rocket,
  Sparkles,
  SquareCheckBig,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData, useSettings, alive } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { useAttention, useBalances, usePaidMaps } from '@/hooks/useDerived';
import { cn } from '@/lib/cn';
import { addDays, diffDays, formatJalali, monthRangeOf, presetRange, relativeDay } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { formatMoney } from '@/lib/money';
import { toUserMessage } from '@/lib/errors';
import { periodSummary } from '@/domain/finance';
import { obligationSummary, planSummary } from '@/domain/obligations';
import { isProjectInProgress, openTaskCount, projectFinance, projectProgress, sortProjectsByUrgency } from '@/domain/projects';
import { bucketTasks } from '@/domain/tasks';
import { isFollowUpActive, sortFollowUps } from '@/domain/crm';
import { isActivityLive } from '@/domain/growth';
import { adSpend } from '@/domain/advertising';
import { ATTENTION_LABEL, type AttentionItem } from '@/domain/attention';
import { isReminderActive, reminderDay, reminderTriggerAt } from '@/domain/reminders';
import { resolveGrowthActivity } from '@/services/growth';
import { completeReminder, snoozeReminder } from '@/services/reminders';
import { updateSettings } from '@/services/settings';
import { go, openEntity } from '@/app/navigate';
import { switchMode } from '@/app/mode';
import { getAppMode } from '@/db/db';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge, PriorityBadge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/States';
import { Money, StatCard } from '@/components/ui/Display';
import { FollowUpCard, ProjectCard, TaskRow } from '@/components/domain/Rows';

const QUICK_ACTIONS = [
  { label: 'ثبت درآمد', icon: TrendingUp, tone: 'text-success-ink bg-success-soft', open: () => openForm({ type: 'transaction', txType: 'income' }) },
  { label: 'ثبت هزینه', icon: TrendingDown, tone: 'text-danger-ink bg-danger-soft', open: () => openForm({ type: 'transaction', txType: 'expense' }) },
  { label: 'ثبت مشتری', icon: Users, tone: 'text-violet-ink bg-violet-soft', open: () => openForm({ type: 'customer' }) },
  { label: 'ثبت سرنخ', icon: UserPlus, tone: 'text-orange-ink bg-orange-soft', open: () => openForm({ type: 'lead' }) },
  { label: 'ثبت پروژه', icon: FolderKanban, tone: 'text-primary-ink bg-primary-soft', open: () => openForm({ type: 'project' }) },
  { label: 'ثبت تسک', icon: SquareCheckBig, tone: 'text-info-ink bg-info-soft', open: () => openForm({ type: 'task' }) },
  { label: 'ثبت یادآوری', icon: Bell, tone: 'text-warning-ink bg-warning-soft', open: () => openForm({ type: 'reminder' }) },
  { label: 'ثبت ایده', icon: Lightbulb, tone: 'text-warning-ink bg-warning-soft', open: () => openForm({ type: 'idea' }) },
];

const SEVERITY_STYLE = {
  overdue: { badge: 'danger' as const, label: 'عقب‌افتاده', bar: 'bg-danger' },
  today: { badge: 'warning' as const, label: 'امروز', bar: 'bg-warning' },
  soon: { badge: 'info' as const, label: 'به‌زودی', bar: 'bg-info' },
};

export default function Dashboard() {
  const today = useToday();
  const settings = useSettings();
  const d = useData(
    useShallow((s) => ({
      accounts: s.accounts,
      transactions: s.transactions,
      obligations: s.obligations,
      installment_plans: s.installment_plans,
      installments: s.installments,
      projects: s.projects,
      tasks: s.tasks,
      customers: s.customers,
      leads: s.leads,
      follow_ups: s.follow_ups,
      growth_activities: s.growth_activities,
      reminders: s.reminders,
    })),
  );
  const balances = useBalances();
  const paid = usePaidMaps();
  const attention = useAttention();
  const month = monthRangeOf(today);
  const lastMonth = presetRange('last_month', today);

  const fin = useMemo(() => {
    const total = d.accounts.reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
    const cur = periodSummary(d.transactions, month);
    const prev = periodSummary(d.transactions, lastMonth);
    let receivable = 0;
    let payable = 0;
    for (const o of alive(d.obligations)) {
      const s = obligationSummary(o, paid.obligations.get(o.id) ?? 0, today);
      if (o.direction === 'receivable') receivable += s.remaining;
      else payable += s.remaining;
    }
    let nextInst: { date: string; count: number } = { date: '', count: 0 };
    for (const p of alive(d.installment_plans)) {
      const s = planSummary(p, d.installments, paid.installments, today);
      if (p.direction === 'receivable') receivable += s.remainingAmount;
      else payable += s.remainingAmount;
      for (const i of s.items) if (i.remaining > 0 && !p.cancelledAt && i.dueDate >= today && i.dueDate <= addDays(today, 7)) nextInst = { date: i.dueDate, count: nextInst.count + 1 };
    }
    const change = (a: number, b: number) => (b ? ((a - b) / Math.abs(b)) * 100 : null);
    return {
      total,
      cur,
      receivable,
      payable,
      incomeDelta: change(cur.income, prev.income),
      expenseDelta: change(cur.expense, prev.expense),
      installmentsSoon: nextInst.count,
      adSpend: adSpend(d.transactions, settings, month),
    };
  }, [d, balances, paid, today, month, lastMonth, settings]);

  const tasks = useMemo(() => bucketTasks(d.tasks, today), [d.tasks, today]);
  const projectsById = useMemo(() => new Map(d.projects.map((p) => [p.id, p])), [d.projects]);
  const customersById = useMemo(() => new Map(d.customers.map((c) => [c.id, c])), [d.customers]);
  const leadsById = useMemo(() => new Map(d.leads.map((l) => [l.id, l])), [d.leads]);
  const activeProjects = useMemo(() => sortProjectsByUrgency(d.projects.filter(isProjectInProgress), today), [d.projects, today]);
  const followUps = useMemo(() => sortFollowUps(d.follow_ups.filter((f) => isFollowUpActive(f) && f.dueDate <= today)), [d.follow_ups, today]);
  const growthToday = useMemo(() => d.growth_activities.filter((a) => isActivityLive(a) && a.nextDueDate <= today).sort((a, b) => (a.nextDueDate < b.nextDueDate ? -1 : 1)), [d.growth_activities, today]);
  const upcomingReminders = useMemo(
    () =>
      d.reminders
        .filter((r) => isReminderActive(r) && reminderDay(r) <= addDays(today, settings.reminders.upcomingWindowDays))
        .sort((a, b) => reminderTriggerAt(a).getTime() - reminderTriggerAt(b).getTime())
        .slice(0, 6),
    [d.reminders, today, settings.reminders.upcomingWindowDays],
  );

  const urgent = attention.filter((a) => a.category !== 'task_today' && a.category !== 'reminder' && !(a.category === 'growth_due' && a.severity === 'today'));
  const overdueCount = attention.filter((a) => a.severity === 'overdue').length;

  const insights = useMemo(() => {
    const out: { text: string; tone: 'danger' | 'warning' | 'info' | 'success' | 'neutral'; to?: string }[] = [];
    if (tasks.overdue.length) out.push({ text: `${faDigits(tasks.overdue.length)} تسک عقب‌افتاده دارید.`, tone: 'danger', to: '/tasks' });
    const fuToday = followUps.length;
    if (fuToday) out.push({ text: `${faDigits(fuToday)} مشتری یا سرنخ امروز نیاز به پیگیری دارند.`, tone: 'warning', to: '/follow-ups' });
    const near = activeProjects.find((p) => p.deadline && diffDays(p.deadline, today) >= 0 && diffDays(p.deadline, today) <= 7);
    if (near) {
      const n = diffDays(near.deadline!, today);
      out.push({ text: n === 0 ? `موعد تحویل «${near.name}» امروز است.` : `پروژه «${near.name}» تا موعد تحویل فقط ${faDigits(n)} روز فاصله دارد.`, tone: n <= 2 ? 'warning' : 'info', to: `/projects/${near.id}` });
    }
    if (fin.installmentsSoon) out.push({ text: `${faDigits(fin.installmentsSoon)} قسط در ۷ روز آینده سررسید می‌شود.`, tone: 'info', to: '/finance/installments' });
    out.push({ text: `این ماه ${formatMoney(fin.cur.income)} درآمد ثبت شده است.`, tone: 'success', to: '/finance/income' });
    if (fin.adSpend) out.push({ text: `هزینه تبلیغات این ماه ${formatMoney(fin.adSpend)} بوده است.`, tone: 'neutral', to: '/advertising' });
    if (fin.cur.net < 0) out.push({ text: `هزینه‌های این ماه ${formatMoney(-fin.cur.net)} بیشتر از درآمد بوده است.`, tone: 'danger', to: '/reports/financial' });
    return out;
  }, [tasks, followUps, activeProjects, fin, today]);

  const isEmpty = d.transactions.length === 0 && d.customers.length === 0 && d.projects.length === 0 && d.tasks.length === 0;

  return (
    <div className="space-y-6">
      {/* header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-fg-subtle">{formatJalali(today, { weekday: true })}</p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight">
            {overdueCount ? (
              <>
                <span className="text-danger-ink">{faDigits(overdueCount)} مورد</span> منتظر اقدام شماست
              </>
            ) : attention.length ? (
              'امروز چه چیزی مهم است؟'
            ) : (
              'همه‌چیز مرتب است ✨'
            )}
          </h1>
        </div>
        <div className="hidden sm:block">
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'transaction', txType: 'income' })}>
            ثبت درآمد
          </Button>
        </div>
      </div>

      {/* quick actions */}
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-2 sm:grid sm:grid-cols-4 lg:grid-cols-8">
          {QUICK_ACTIONS.map((q) => (
            <button key={q.label} type="button" onClick={q.open} className="flex shrink-0 items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2.5 text-sm font-medium shadow-card transition-colors hover:border-line-strong sm:flex-col sm:gap-1.5 sm:py-3">
              <span className={cn('grid size-8 place-items-center rounded-xl', q.tone)}>
                <q.icon className="size-4" aria-hidden />
              </span>
              {q.label}
            </button>
          ))}
        </div>
      </div>

      {isEmpty && !settings.onboardingDismissed && <Onboarding />}

      {/* attention + insights */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="موارد فوری"
            description="به ترتیب: عقب‌افتاده ← امروز ← به‌زودی"
            icon={<AlertTriangle className="size-4" />}
            actions={urgent.length > 0 && <Badge tone={overdueCount ? 'danger' : 'warning'}>{faDigits(urgent.length)} مورد</Badge>}
          />
          {urgent.length === 0 ? (
            <EmptyState compact icon={<CircleCheck className="size-5" />} title="مورد فوری ندارید" description="هیچ پرداخت، قسط، پروژه یا پیگیری عقب‌افتاده‌ای وجود ندارد." />
          ) : (
            <ul className="max-h-[26rem] divide-y divide-line overflow-y-auto">
              {urgent.slice(0, 12).map((a) => (
                <AttentionRow key={a.key} item={a} />
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="خلاصه هوشمند" description="محاسبه‌شده از داده‌های واقعی شما" icon={<Sparkles className="size-4" />} />
          <CardBody>
            <ul className="space-y-2">
              {insights.map((i) => (
                <li key={i.text}>
                  <Link to={i.to ?? '#'} className="flex items-start gap-2 rounded-xl p-2 text-sm leading-6 hover:bg-surface-2">
                    <span
                      className={cn(
                        'mt-2 size-2 shrink-0 rounded-full',
                        i.tone === 'danger' ? 'bg-danger' : i.tone === 'warning' ? 'bg-warning' : i.tone === 'info' ? 'bg-info' : i.tone === 'success' ? 'bg-success' : 'bg-fg-subtle',
                      )}
                      aria-hidden
                    />
                    <span className="num">{i.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>

      {/* tasks + follow-ups */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="تسک‌های امروز"
            description={`${faDigits(tasks.today.length)} تسک امروز${tasks.overdue.length ? ` · ${faDigits(tasks.overdue.length)} عقب‌افتاده` : ''}`}
            icon={<SquareCheckBig className="size-4" />}
            actions={
              <>
                <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'task' })}>
                  تسک
                </Button>
                <Link to="/tasks" className="text-xs font-medium text-primary-ink hover:underline">
                  همه
                </Link>
              </>
            }
          />
          {tasks.today.length + tasks.overdue.length === 0 ? (
            <EmptyState compact icon={<SquareCheckBig className="size-5" />} title="برای امروز تسکی ندارید" action={<Button size="sm" variant="soft" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'task' })}>ثبت تسک</Button>} />
          ) : (
            <div className="max-h-[24rem] divide-y divide-line overflow-y-auto">
              {[...tasks.overdue, ...tasks.today].slice(0, 12).map((t) => (
                <TaskRow key={t.id} task={t} today={today} projectName={t.projectId ? projectsById.get(t.projectId)?.name : undefined} compact />
              ))}
            </div>
          )}
        </Card>
        <Card>
          <CardHeader
            title="پیگیری‌های امروز"
            description="مشتریان و سرنخ‌هایی که باید با آن‌ها تماس بگیرید"
            icon={<PhoneCall className="size-4" />}
            actions={
              <Link to="/follow-ups" className="text-xs font-medium text-primary-ink hover:underline">
                مرکز پیگیری
              </Link>
            }
          />
          {followUps.length === 0 ? (
            <EmptyState compact icon={<PhoneCall className="size-5" />} title="امروز پیگیری ندارید" description="پیگیری‌های آینده در مرکز پیگیری نمایش داده می‌شوند." />
          ) : (
            <div className="max-h-[24rem] divide-y divide-line overflow-y-auto">
              {followUps.slice(0, 8).map((f) => (
                <FollowUpCard key={f.id} fu={f} today={today} customer={f.customerId ? customersById.get(f.customerId) : undefined} lead={!f.customerId && f.leadId ? leadsById.get(f.leadId) : undefined} />
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* active projects */}
      <section aria-labelledby="active-projects">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="active-projects" className="flex items-center gap-2 text-base font-semibold">
            <FolderKanban className="size-4 text-fg-subtle" />
            پروژه‌های فعال
            <span className="text-xs font-normal text-fg-subtle">(مرتب بر اساس نزدیکی موعد)</span>
          </h2>
          <Link to="/projects/active" className="flex items-center gap-1 text-xs font-medium text-primary-ink hover:underline">
            همه پروژه‌های فعال <ArrowLeft className="size-3" />
          </Link>
        </div>
        {activeProjects.length === 0 ? (
          <Card>
            <EmptyState compact icon={<FolderKanban className="size-5" />} title="هنوز پروژه فعالی ثبت نشده است." action={<Button size="sm" variant="soft" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'project' })}>ثبت پروژه</Button>} />
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {activeProjects.slice(0, 6).map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                today={today}
                customerName={p.customerId ? customersById.get(p.customerId)?.fullName : undefined}
                progress={projectProgress(p, d.tasks)}
                remaining={projectFinance(p, d.transactions).remaining}
                openTasks={openTaskCount(p, d.tasks)}
              />
            ))}
          </div>
        )}
      </section>

      {/* financial summary */}
      <section aria-labelledby="fin-summary">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="fin-summary" className="flex items-center gap-2 text-base font-semibold">
            <Wallet className="size-4 text-fg-subtle" />
            خلاصه مالی
          </h2>
          <Link to="/finance" className="flex items-center gap-1 text-xs font-medium text-primary-ink hover:underline">
            امور مالی <ArrowLeft className="size-3" />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <StatCard label="موجودی کل" value={<Money amount={fin.total} unit={false} />} hint={`${settings.currencyLabel} در ${faDigits(d.accounts.length)} حساب`} icon={<Landmark />} tone="primary" onClick={() => go('/finance/accounts')} />
          <StatCard label="درآمد این ماه" value={<Money amount={fin.cur.income} unit={false} />} icon={<TrendingUp />} tone="success" delta={{ value: fin.incomeDelta, label: 'نسبت به ماه قبل' }} onClick={() => go('/finance/income')} />
          <StatCard label="هزینه این ماه" value={<Money amount={fin.cur.expense} unit={false} />} icon={<TrendingDown />} tone="danger" delta={{ value: fin.expenseDelta, goodWhenUp: false, label: 'نسبت به ماه قبل' }} onClick={() => go('/finance/expenses')} />
          <StatCard label="سود خالص این ماه" value={<Money amount={fin.cur.net} unit={false} tone="auto" />} icon={<PiggyBank />} tone={fin.cur.net >= 0 ? 'success' : 'danger'} hint="درآمد منهای هزینه" onClick={() => go('/reports/financial')} />
          <StatCard label="مطالبات" value={<Money amount={fin.receivable} unit={false} />} icon={<HandCoins />} tone="info" hint="دیگران به شما بدهکارند" onClick={() => go('/finance/receivables')} />
          <StatCard label="بدهی‌ها" value={<Money amount={fin.payable} unit={false} />} icon={<CalendarClock />} tone="orange" hint="شما بدهکارید" onClick={() => go('/finance/payables')} />
        </div>
      </section>

      {/* growth + reminders */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="فعالیت‌های رشد امروز"
            description="با یک کلیک انجام دهید؛ نوبت بعدی خودکار ساخته می‌شود"
            icon={<Rocket className="size-4" />}
            actions={
              <Link to="/growth" className="text-xs font-medium text-primary-ink hover:underline">
                رشد کسب‌وکار
              </Link>
            }
          />
          {growthToday.length === 0 ? (
            <EmptyState compact icon={<Rocket className="size-5" />} title="فعالیت رشدی برای امروز ندارید" action={<Button size="sm" variant="soft" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'growth_activity' })}>تعریف فعالیت تکراری</Button>} />
          ) : (
            <ul className="divide-y divide-line">
              {growthToday.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                  <button
                    type="button"
                    onClick={() =>
                      resolveGrowthActivity(a.id, 'done', '', today)
                        .then((next) => toast.success(`انجام شد · نوبت بعدی ${relativeDay(next, today)}`))
                        .catch((e) => toast.error(toUserMessage(e)))
                    }
                    className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-success/60 text-success hover:bg-success-soft"
                    aria-label={`انجام شد: ${a.title}`}
                  >
                    <Check className="size-4" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{a.title}</div>
                    <div className="text-xs text-fg-subtle">{a.nextDueDate < today ? <span className="text-danger-ink">{relativeDay(a.nextDueDate, today)} — عقب‌افتاده</span> : 'امروز'}</div>
                  </div>
                  <PriorityBadge priority={a.priority} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader
            title="یادآوری‌ها"
            description="به ترتیب زمان"
            icon={<Bell className="size-4" />}
            actions={
              <>
                <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'reminder' })}>
                  یادآوری
                </Button>
                <Link to="/reminders" className="text-xs font-medium text-primary-ink hover:underline">
                  همه
                </Link>
              </>
            }
          />
          {upcomingReminders.length === 0 ? (
            <EmptyState compact icon={<Bell className="size-5" />} title="یادآوری نزدیکی ندارید" />
          ) : (
            <ul className="divide-y divide-line">
              {upcomingReminders.map((r) => {
                const day = reminderDay(r);
                return (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <button type="button" className="text-start text-sm font-medium hover:text-primary-ink" onClick={() => openForm({ type: 'reminder', id: r.id })}>
                        {r.title}
                      </button>
                      <div className={cn('num text-xs', day < today ? 'text-danger-ink' : 'text-fg-subtle')}>
                        {relativeDay(day, today)}
                        {r.time ? ` · ساعت ${faDigits(r.time)}` : ''}
                      </div>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => snoozeReminder(r.id, 24 * 60).then(() => toast.success('به فردا موکول شد'))}>
                      تعویق
                    </Button>
                    <Button size="sm" variant="success" icon={<Check className="size-3.5" />} onClick={() => completeReminder(r.id).then(() => toast.success('انجام شد'))}>
                      انجام
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function AttentionRow({ item }: { item: AttentionItem }) {
  const s = SEVERITY_STYLE[item.severity];
  return (
    <li>
      <button type="button" onClick={() => openEntity(item.target.type, item.target.id)} className="flex w-full items-center gap-3 px-5 py-3 text-start hover:bg-surface-2/60">
        <span className={cn('h-9 w-1 shrink-0 rounded-full', s.bar)} aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-medium">{item.title}</span>
          </div>
          <div className="num mt-0.5 truncate text-xs text-fg-subtle">
            {ATTENTION_LABEL[item.category]} · {item.subtitle}
          </div>
        </div>
        <Badge tone={s.badge} className="num">
          {item.reason}
        </Badge>
      </button>
    </li>
  );
}

function Onboarding() {
  const demo = getAppMode() === 'demo';
  return (
    <Card className="relative overflow-hidden border-primary/30 bg-gradient-to-l from-primary-soft to-surface">
      <button type="button" onClick={() => updateSettings({ onboardingDismissed: true })} className="absolute top-3 left-3 grid size-8 place-items-center rounded-lg text-fg-subtle hover:bg-surface-2" aria-label="بستن راهنما">
        <X className="size-4" />
      </button>
      <CardBody className="pt-5">
        <h2 className="text-lg font-bold">به «دفتر کار» خوش آمدید 👋</h2>
        <p className="mt-1 max-w-2xl text-sm leading-7 text-fg-muted">
          همه اطلاعات فقط روی همین دستگاه ذخیره می‌شود و بدون اینترنت هم کار می‌کند. برای شروع، موجودی حساب‌هایتان را وارد کنید و اولین مشتری، پروژه یا تسک را ثبت کنید.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" icon={<Landmark className="size-4" />} onClick={() => go('/finance/accounts')}>
            تنظیم حساب‌ها
          </Button>
          <Button icon={<Users className="size-4" />} onClick={() => openForm({ type: 'customer' })}>
            اولین مشتری
          </Button>
          <Button icon={<FolderKanban className="size-4" />} onClick={() => openForm({ type: 'project' })}>
            اولین پروژه
          </Button>
          {!demo && (
            <Button variant="soft" icon={<FlaskConical className="size-4" />} onClick={() => switchMode('demo')}>
              مشاهده نسخه نمایشی با داده نمونه
            </Button>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
