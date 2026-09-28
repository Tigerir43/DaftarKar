import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { LabelDef, Tone } from '@/domain/labels';
import { PRIORITY } from '@/domain/labels';
import type { Priority } from '@/db/types';
import { dueState, relativeDay, type ISODate } from '@/lib/dates';

export const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'bg-neutral-soft text-neutral-ink',
  primary: 'bg-primary-soft text-primary-ink',
  success: 'bg-success-soft text-success-ink',
  warning: 'bg-warning-soft text-warning-ink',
  danger: 'bg-danger-soft text-danger-ink',
  info: 'bg-info-soft text-info-ink',
  orange: 'bg-orange-soft text-orange-ink',
  violet: 'bg-violet-soft text-violet-ink',
};

export const TONE_DOT: Record<Tone, string> = {
  neutral: 'bg-fg-subtle',
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
  orange: 'bg-orange',
  violet: 'bg-violet',
};

export function Badge({ tone = 'neutral', children, className, icon, dot }: { tone?: Tone; children: ReactNode; className?: string; icon?: ReactNode; dot?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', TONE_CLASSES[tone], className)}>
      {dot && <span className={cn('size-1.5 rounded-full', TONE_DOT[tone])} aria-hidden />}
      {icon}
      {children}
    </span>
  );
}

export function StatusBadge({ def, className }: { def: LabelDef; className?: string }) {
  return (
    <Badge tone={def.tone} dot className={className}>
      {def.label}
    </Badge>
  );
}

export function PriorityBadge({ priority, className }: { priority: Priority; className?: string }) {
  const def = PRIORITY[priority];
  return (
    <Badge tone={def.tone} className={className} icon={priority === 'urgent' ? <AlertTriangle className="size-3" aria-hidden /> : undefined}>
      {priority === 'urgent' ? def.label : `اولویت ${def.label}`}
    </Badge>
  );
}

/** Consistent due-date state indicator: overdue (red), today (amber), soon (blue), later (neutral). */
export function DueBadge({ date, today, done, cancelled, soonDays = 3 }: { date: ISODate | null | undefined; today: ISODate; done?: boolean; cancelled?: boolean; soonDays?: number }) {
  if (cancelled) return <Badge tone="neutral" icon={<XCircle className="size-3" aria-hidden />}>لغو شده</Badge>;
  if (done) return <Badge tone="success" icon={<CheckCircle2 className="size-3" aria-hidden />}>انجام شده</Badge>;
  if (!date) return null;
  const state = dueState(date, today, soonDays);
  const label = relativeDay(date, today);
  if (state === 'overdue') return <Badge tone="danger" icon={<AlertTriangle className="size-3" aria-hidden />}>{label} · عقب‌افتاده</Badge>;
  if (state === 'today') return <Badge tone="warning" icon={<Clock className="size-3" aria-hidden />}>امروز</Badge>;
  if (state === 'soon') return <Badge tone="info" icon={<Clock className="size-3" aria-hidden />}>{label}</Badge>;
  return <Badge tone="neutral">{label}</Badge>;
}
