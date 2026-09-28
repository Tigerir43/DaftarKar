import { toast } from 'sonner';
import { Check, Pencil, Power, SkipForward, Trash2 } from 'lucide-react';
import type { GrowthActivity } from '@/db/types';
import { cn } from '@/lib/cn';
import { relativeDay } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { toUserMessage } from '@/lib/errors';
import { FREQUENCY_LABELS } from '@/lib/recurrence';
import { activityDue } from '@/domain/growth';
import { resolveGrowthActivity, setGrowthActivityActive } from '@/services/growth';
import { softDelete } from '@/services/trash';
import { askConfirm, openForm } from '@/store/ui';
import { Badge, PriorityBadge } from '@/components/ui/Badge';
import { Menu } from '@/components/ui/Menu';
import { runOncePerKey } from '@/hooks/useBusyAction';

/** One-click completion. Repeated clicks while a completion is saving are ignored (no double occurrence). */
export function complete(a: GrowthActivity, today: string, outcome: 'done' | 'skipped' = 'done') {
  return runOncePerKey(`growth:${a.id}`, () =>
    resolveGrowthActivity(a.id, outcome, '', today)
      .then((next) => toast.success(`${outcome === 'done' ? 'انجام شد' : 'رد شد'} · نوبت بعدی: ${relativeDay(next, today)}`))
      .catch((e) => toast.error(toUserMessage(e))),
  );
}

export function ActivityRow({ a, today, categoryName, stats }: { a: GrowthActivity; today: string; categoryName?: string; stats?: { done: number; rate: number | null } }) {
  const due = activityDue(a, today);
  const actionable = a.isActive && due !== 'upcoming';
  return (
    <div className={cn('flex items-center gap-3 px-5 py-3', !a.isActive && 'opacity-60')}>
      <button
        type="button"
        onClick={() => complete(a, today)}
        disabled={!a.isActive}
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-full border-2 transition-colors disabled:opacity-40',
          actionable ? (due === 'overdue' ? 'border-danger text-danger hover:bg-danger-soft' : 'border-success text-success hover:bg-success-soft') : 'border-line-strong text-fg-subtle hover:border-success hover:text-success',
        )}
        aria-label={`ثبت انجام: ${a.title}`}
        title={actionable ? 'انجام شد' : 'انجام زودتر از موعد'}
      >
        <Check className="size-4" />
      </button>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{a.title}</div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
          <Badge tone="neutral">{a.frequency === 'custom' ? `هر ${faDigits(a.intervalDays ?? 1)} روز` : FREQUENCY_LABELS[a.frequency]}</Badge>
          {categoryName && <span>{categoryName}</span>}
          {a.isActive ? (
            <Badge tone={due === 'overdue' ? 'danger' : due === 'today' ? 'warning' : 'info'}>{due === 'today' ? 'امروز' : relativeDay(a.nextDueDate, today)}</Badge>
          ) : (
            <Badge>غیرفعال</Badge>
          )}
          {stats && stats.rate != null && <span className="num">نرخ انجام {faDigits(Math.round(stats.rate))}٪</span>}
        </div>
      </div>
      {(a.priority === 'high' || a.priority === 'urgent') && <span className="hidden sm:block"><PriorityBadge priority={a.priority} /></span>}
      <Menu
        items={[
          { label: 'انجام شد', icon: <Check />, onSelect: () => complete(a, today), hidden: !a.isActive },
          { label: 'رد کردن این نوبت', icon: <SkipForward />, onSelect: () => complete(a, today, 'skipped'), hidden: !a.isActive },
          { label: 'ویرایش', icon: <Pencil />, onSelect: () => openForm({ type: 'growth_activity', id: a.id }) },
          { label: a.isActive ? 'غیرفعال کردن' : 'فعال کردن', icon: <Power />, onSelect: () => setGrowthActivityActive(a.id, !a.isActive) },
          'sep',
          { label: 'حذف', icon: <Trash2 />, danger: true, onSelect: () => askConfirm({ title: 'حذف فعالیت', message: `«${a.title}» به سطل بازیافت منتقل می‌شود. تاریخچه انجام آن حفظ می‌شود.`, confirmLabel: 'حذف', tone: 'danger', onConfirm: () => softDelete('growth_activities', a.id) }) },
        ]}
      />
    </div>
  );
}
