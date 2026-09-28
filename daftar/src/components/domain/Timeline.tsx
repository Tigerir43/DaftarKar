import { CheckCircle2, CircleDollarSign, FilePlus2, Flag, MessageSquare, Pencil, RefreshCw, StickyNote, Trash2, Archive, UserRoundCheck, CalendarClock } from 'lucide-react';
import type { ActivityAction, ActivityLogEntry } from '@/db/types';
import { formatDateTime } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { EmptyState } from '@/components/ui/States';
import { cn } from '@/lib/cn';

const ICON: Record<ActivityAction, typeof Pencil> = {
  created: FilePlus2,
  updated: Pencil,
  completed: CheckCircle2,
  archived: Archive,
  restored: RefreshCw,
  deleted: Trash2,
  payment: CircleDollarSign,
  status: Flag,
  deadline: CalendarClock,
  contact: MessageSquare,
  converted: UserRoundCheck,
  note: StickyNote,
};

const TONE: Partial<Record<ActivityAction, string>> = {
  payment: 'bg-success-soft text-success-ink',
  completed: 'bg-success-soft text-success-ink',
  deleted: 'bg-danger-soft text-danger-ink',
  deadline: 'bg-warning-soft text-warning-ink',
  converted: 'bg-violet-soft text-violet-ink',
  contact: 'bg-info-soft text-info-ink',
};

/** Chronological activity timeline (newest first). */
export function Timeline({ entries, emptyText = 'هنوز فعالیتی ثبت نشده است.' }: { entries: ActivityLogEntry[]; emptyText?: string }) {
  const sorted = [...entries].sort((a, b) => (a.at < b.at ? 1 : -1));
  if (!sorted.length) return <EmptyState compact title={emptyText} />;
  return (
    <ol className="relative space-y-4 ps-2">
      <span className="absolute top-2 bottom-2 right-[1.05rem] w-px bg-line" aria-hidden />
      {sorted.map((e) => {
        const Icon = ICON[e.action] ?? Pencil;
        return (
          <li key={e.id} className="relative flex items-start gap-3">
            <span className={cn('relative z-10 grid size-8 shrink-0 place-items-center rounded-full ring-4 ring-surface', TONE[e.action] ?? 'bg-surface-2 text-fg-muted')}>
              <Icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 pt-1">
              <p className="num text-sm">{faDigits(e.message)}</p>
              <time className="num text-xs text-fg-subtle" dateTime={e.at}>
                {formatDateTime(e.at)}
              </time>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
