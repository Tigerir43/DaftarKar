/** Shared entity rows/cards reused across dashboard and module pages. */
import { Link } from 'react-router';
import { toast } from 'sonner';
import { AlarmClock, Check, CheckCircle2, Clock, ExternalLink, FolderKanban, MessageCircle, Phone, Undo2, User, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';
import { faDigits } from '@/lib/digits';
import { diffDays, formatJalali, relativeDay } from '@/lib/dates';
import { phoneHref, whatsappHref } from '@/lib/text';
import { toUserMessage } from '@/lib/errors';
import type { Customer, FollowUp, Lead, Project, Task, Transaction } from '@/db/types';
import { PRIORITY, PROJECT_STATUS, TX_TYPE, options } from '@/domain/labels';
import { isTaskOverdue } from '@/domain/tasks';
import { projectDaysRemaining, isProjectOverdue } from '@/domain/projects';
import { followUpBucket } from '@/domain/crm';
import { setTaskPriority, setTaskStatus, snoozeTask } from '@/services/projects';
import { cancelFollowUp, snoozeFollowUp } from '@/services/crm';
import { addDays } from '@/lib/dates';
import { openForm } from '@/store/ui';
import { go } from '@/app/navigate';
import { Badge, DueBadge, PriorityBadge, StatusBadge } from '@/components/ui/Badge';
import { Menu } from '@/components/ui/Menu';
import { Money, Progress } from '@/components/ui/Display';


const run = (p: Promise<unknown>, ok?: string) => p.then(() => ok && toast.success(ok)).catch((e) => toast.error(toUserMessage(e)));

// ------------------------------------------------------------------ task row

export function TaskRow({ task, today, projectName, showProject = true, compact }: { task: Task; today: string; projectName?: string; showProject?: boolean; compact?: boolean }) {
  const done = task.status === 'done';
  const overdue = isTaskOverdue(task, today);
  return (
    <div className={cn('group flex items-start gap-3 px-4', compact ? 'py-2.5' : 'py-3')}>
      <button
        type="button"
        onClick={() =>
          run(setTaskStatus(task.id, done ? 'todo' : 'done'), done ? undefined : 'تسک انجام شد').then(() => {
            if (!done)
              toast('تسک انجام شد', { action: { label: 'بازگردانی', onClick: () => setTaskStatus(task.id, 'todo') } });
          })
        }
        aria-label={done ? 'علامت‌گذاری به عنوان انجام‌نشده' : 'علامت‌گذاری به عنوان انجام‌شده'}
        className={cn(
          'mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border-2 transition-colors',
          done ? 'border-success bg-success text-white' : overdue ? 'border-danger hover:bg-danger-soft' : 'border-line-strong hover:border-primary hover:bg-primary-soft',
        )}
      >
        {done && <Check className="size-3.5" strokeWidth={3} />}
      </button>
      <button type="button" onClick={() => openForm({ type: 'task', id: task.id })} className="min-w-0 flex-1 text-start">
        <span className={cn('block text-sm font-medium', done && 'text-fg-subtle line-through')}>{task.title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
          {task.status === 'in_progress' && <Badge tone="primary">در حال انجام</Badge>}
          {!done && task.dueDate && <DueBadge date={task.dueDate} today={today} />}
          {task.dueTime && <span className="num inline-flex items-center gap-1"><Clock className="size-3" />{faDigits(task.dueTime)}</span>}
          {(task.priority === 'high' || task.priority === 'urgent') && <PriorityBadge priority={task.priority} />}
          {showProject && projectName && (
            <span className="inline-flex items-center gap-1 truncate">
              <FolderKanban className="size-3" />
              {projectName}
            </span>
          )}
        </span>
      </button>
      {!done && (
        <Menu
          items={[
            { label: 'انجام شد', icon: <CheckCircle2 />, onSelect: () => run(setTaskStatus(task.id, 'done'), 'تسک انجام شد') },
            { label: 'در حال انجام', icon: <Clock />, onSelect: () => run(setTaskStatus(task.id, 'in_progress')), hidden: task.status === 'in_progress' },
            { label: 'تعویق به فردا', icon: <AlarmClock />, onSelect: () => run(snoozeTask(task.id, 1), 'به فردا منتقل شد') },
            { label: 'تعویق یک هفته', icon: <AlarmClock />, onSelect: () => run(snoozeTask(task.id, 7), 'یک هفته به تعویق افتاد') },
            'sep',
            ...options(PRIORITY).map((p) => ({
              label: `اولویت: ${p.label}`,
              onSelect: () => run(setTaskPriority(task.id, p.value)),
              disabled: task.priority === p.value,
            })),
            'sep',
            { label: 'باز کردن', icon: <ExternalLink />, onSelect: () => openForm({ type: 'task', id: task.id }) },
            { label: 'لغو تسک', icon: <XCircle />, onSelect: () => run(setTaskStatus(task.id, 'cancelled'), 'تسک لغو شد'), danger: true },
          ]}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ project card

export function ProjectCard({
  project,
  today,
  customerName,
  progress,
  remaining,
  openTasks,
}: {
  project: Project;
  today: string;
  customerName?: string;
  progress: number;
  remaining: number | null;
  openTasks: number;
}) {
  const days = projectDaysRemaining(project, today);
  const overdue = isProjectOverdue(project, today);
  return (
    <Link
      to={`/projects/${project.id}`}
      className={cn(
        'flex flex-col gap-3 rounded-card border bg-surface p-4 shadow-card transition-colors hover:border-line-strong',
        overdue ? 'border-danger/40' : days != null && days <= 3 ? 'border-warning/40' : 'border-line',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{project.name}</h3>
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-fg-subtle">
            <User className="size-3" />
            {customerName ?? 'بدون مشتری'}
          </p>
        </div>
        <PriorityBadge priority={project.priority} />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {project.status !== 'active' && <StatusBadge def={PROJECT_STATUS[project.status]} />}
        {days == null ? (
          <Badge tone="neutral">بدون موعد</Badge>
        ) : overdue ? (
          <Badge tone="danger">{faDigits(-days)} روز از موعد گذشته</Badge>
        ) : days === 0 ? (
          <Badge tone="warning">تحویل امروز</Badge>
        ) : (
          <Badge tone={days <= 3 ? 'warning' : days <= 7 ? 'info' : 'neutral'}>{faDigits(days)} روز تا تحویل</Badge>
        )}
        {project.deadline && <span className="num text-xs text-fg-subtle">{formatJalali(project.deadline)}</span>}
      </div>
      <div>
        <div className="mb-1 flex justify-between text-xs text-fg-subtle">
          <span>پیشرفت</span>
          <span className="num font-medium text-fg">{faDigits(progress)}٪</span>
        </div>
        <Progress value={progress} tone={overdue ? 'danger' : progress >= 100 ? 'success' : 'primary'} />
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-line pt-3 text-xs">
        <span className="text-fg-subtle">{faDigits(openTasks)} تسک باز</span>
        {remaining != null && remaining > 0 ? (
          <span className="text-fg-subtle">
            مانده دریافت: <Money amount={remaining} className="font-semibold text-fg" />
          </span>
        ) : remaining === 0 ? (
          <Badge tone="success">تسویه شده</Badge>
        ) : null}
      </div>
    </Link>
  );
}

// ------------------------------------------------------------------ follow-up card

export function FollowUpCard({ fu, today, customer, lead, defaultSnoozeDays = 1 }: { fu: FollowUp; today: string; customer?: Customer; lead?: Lead; defaultSnoozeDays?: number }) {
  const name = customer?.fullName ?? lead?.name ?? 'نامشخص';
  const phone = customer?.mobile || lead?.phone;
  const wa = customer?.whatsapp || customer?.mobile || lead?.phone;
  const bucket = followUpBucket(fu, today);
  const link = customer ? `/customers/${customer.id}` : lead ? `/leads/${lead.id}` : undefined;
  return (
    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {link ? (
            <Link to={link} className="font-semibold hover:text-primary-ink">
              {name}
            </Link>
          ) : (
            <span className="font-semibold">{name}</span>
          )}
          <Badge tone={customer ? 'violet' : 'orange'}>{customer ? 'مشتری' : 'سرنخ'}</Badge>
          <Badge tone={bucket === 'overdue' ? 'danger' : bucket === 'today' ? 'warning' : 'info'}>
            {relativeDay(fu.dueDate, today)}
            {fu.dueTime ? ` · ${faDigits(fu.dueTime)}` : ''}
          </Badge>
          {fu.status === 'snoozed' && <Badge tone="neutral">تعویق‌شده</Badge>}
        </div>
        {fu.reason && <p className="mt-1 text-sm text-fg-muted">{fu.reason}</p>}
        {phone && <p className="num mt-0.5 text-xs text-fg-subtle" dir="ltr" style={{ textAlign: 'right' }}>{faDigits(phone)}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {phone && (
          <a href={phoneHref(phone)} className="inline-flex h-8 items-center gap-1 rounded-lg bg-surface-2 px-2.5 text-xs font-medium hover:bg-surface-3" aria-label={`تماس با ${name}`}>
            <Phone className="size-3.5" />
            تماس
          </a>
        )}
        {wa && whatsappHref(wa) && (
          <a href={whatsappHref(wa)} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1 rounded-lg bg-success-soft px-2.5 text-xs font-medium text-success-ink hover:brightness-95" aria-label={`واتساپ ${name}`}>
            <MessageCircle className="size-3.5" />
            واتساپ
          </a>
        )}
        <button type="button" onClick={() => openForm({ type: 'follow_up_complete', id: fu.id })} className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-on-primary hover:bg-primary-hover">
          <Check className="size-3.5" />
          انجام شد
        </button>
        <Menu
          items={[
            { label: 'مشاهده پرونده', icon: <User />, onSelect: () => link && go(link), hidden: !link },
            { label: 'تعویق به فردا', icon: <AlarmClock />, onSelect: () => run(snoozeFollowUp(fu.id, addDays(today, defaultSnoozeDays)), 'به فردا منتقل شد') },
            { label: 'تعویق ۳ روز', icon: <AlarmClock />, onSelect: () => run(snoozeFollowUp(fu.id, addDays(today, 3)), '۳ روز به تعویق افتاد') },
            { label: 'تعویق یک هفته', icon: <AlarmClock />, onSelect: () => run(snoozeFollowUp(fu.id, addDays(today, 7)), 'یک هفته به تعویق افتاد') },
            { label: 'ویرایش', icon: <Undo2 />, onSelect: () => openForm({ type: 'follow_up', id: fu.id }) },
            'sep',
            { label: 'لغو پیگیری', icon: <XCircle />, danger: true, onSelect: () => run(cancelFollowUp(fu.id), 'پیگیری لغو شد') },
          ]}
        />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ transaction row (mobile card)

export function TxMobile({ t, accountName, categoryName, toAccountName }: { t: Transaction; accountName?: string; categoryName?: string; toAccountName?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl text-xs font-bold', t.type === 'income' ? 'bg-success-soft text-success-ink' : t.type === 'expense' ? 'bg-danger-soft text-danger-ink' : 'bg-info-soft text-info-ink')}>
        {t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '⇄'}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{t.description || categoryName || TX_TYPE[t.type].label}</div>
        <div className="num truncate text-xs text-fg-subtle">
          {formatJalali(t.date)} · {t.type === 'transfer' ? `${accountName} ← ${toAccountName}` : accountName}
        </div>
      </div>
      <Money amount={t.type === 'expense' ? -t.amount : t.amount} tone={t.type === 'transfer' ? undefined : 'auto'} className="text-sm font-semibold" />
    </div>
  );
}

export function daysLabel(date: string, today: string) {
  const d = diffDays(date, today);
  return d === 0 ? 'امروز' : relativeDay(date, today);
}

