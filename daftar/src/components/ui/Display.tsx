import type { ReactNode } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatDatePref, formatDateTime, relativeDay, type ISODate } from '@/lib/dates';
import { faDigits, formatNumber, formatPercent } from '@/lib/digits';
import { formatMoney } from '@/lib/money';
import type { Tone } from '@/domain/labels';

export function Money({ amount, className, tone, signed, unit = true }: { amount: number | null | undefined; className?: string; tone?: 'auto' | 'income' | 'expense'; signed?: boolean; unit?: boolean }) {
  const color =
    tone === 'income' ? 'text-success-ink' : tone === 'expense' ? 'text-danger-ink' : tone === 'auto' && amount != null ? (amount < 0 ? 'text-danger-ink' : amount > 0 ? 'text-success-ink' : '') : '';
  return <span className={cn('num whitespace-nowrap', color, className)}>{formatMoney(amount, { signed, unit })}</span>;
}

export function DateText({ date, today, relative = true, className }: { date: ISODate | null | undefined; today?: ISODate; relative?: boolean; className?: string }) {
  if (!date) return <span className="text-fg-subtle">—</span>;
  return (
    <span className={cn('num whitespace-nowrap', className)} title={today && relative ? relativeDay(date, today) : undefined}>
      {formatDatePref(date)}
    </span>
  );
}

export function DateTimeText({ value, className }: { value: string | null | undefined; className?: string }) {
  return <span className={cn('num whitespace-nowrap', className)}>{formatDateTime(value)}</span>;
}

export function Num({ value, className }: { value: number; className?: string }) {
  return <span className={cn('num', className)}>{formatNumber(value)}</span>;
}

export function Progress({ value, tone = 'primary', className, label }: { value: number; tone?: Tone; className?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  const bar: Record<Tone, string> = {
    primary: 'bg-primary',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
    info: 'bg-info',
    orange: 'bg-orange',
    violet: 'bg-violet',
    neutral: 'bg-fg-subtle',
  };
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-surface-3', className)} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'پیشرفت'}>
      <div className={cn('h-full rounded-full transition-[width] duration-500', bar[tone])} style={{ width: `${v}%` }} />
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon,
  tone = 'primary',
  hint,
  delta,
  onClick,
  className,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  hint?: ReactNode;
  delta?: { value: number | null; goodWhenUp?: boolean; label: string };
  onClick?: () => void;
  className?: string;
}) {
  const iconTone: Record<Tone, string> = {
    primary: 'bg-primary-soft text-primary-ink',
    success: 'bg-success-soft text-success-ink',
    warning: 'bg-warning-soft text-warning-ink',
    danger: 'bg-danger-soft text-danger-ink',
    info: 'bg-info-soft text-info-ink',
    orange: 'bg-orange-soft text-orange-ink',
    violet: 'bg-violet-soft text-violet-ink',
    neutral: 'bg-neutral-soft text-neutral-ink',
  };
  const Tag = onClick ? 'button' : 'div';
  const good = delta && delta.value != null ? (delta.value >= 0) === (delta.goodWhenUp ?? true) : null;
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn('group flex min-w-0 flex-col gap-3 rounded-card border border-line bg-surface p-4 text-start shadow-card transition-colors', onClick && 'hover:border-line-strong', className)}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[0.8125rem] font-medium text-fg-muted">{label}</span>
        {icon && <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl [&>svg]:size-[1.1rem]', iconTone[tone])}>{icon}</span>}
      </div>
      <div className="num truncate text-xl font-bold tracking-tight sm:text-[1.35rem]">{value}</div>
      {(hint || delta) && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-fg-subtle">
          {delta && delta.value != null && (
            <span className={cn('inline-flex items-center gap-0.5 font-medium', good ? 'text-success-ink' : 'text-danger-ink')}>
              {delta.value >= 0 ? <TrendingUp className="size-3.5" aria-hidden /> : <TrendingDown className="size-3.5" aria-hidden />}
              {formatPercent(Math.abs(delta.value))}
              <span className="font-normal text-fg-subtle">{delta.label}</span>
            </span>
          )}
          {hint}
        </div>
      )}
    </Tag>
  );
}

export function KeyValue({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 py-2 text-sm', className)}>
      <dt className="shrink-0 text-fg-subtle">{label}</dt>
      <dd className="min-w-0 text-end font-medium break-words">{children}</dd>
    </div>
  );
}

export function Fa({ children }: { children: string | number }) {
  return <>{faDigits(children)}</>;
}
