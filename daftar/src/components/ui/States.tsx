import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertOctagon, Inbox, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { logger } from '@/lib/logger';
import { Button } from './Button';

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'px-4 py-6' : 'px-6 py-14', className)}>
      <div className={cn('grid place-items-center rounded-2xl bg-surface-2 text-fg-subtle', compact ? 'mb-2 size-10' : 'mb-4 size-14')}>
        {icon ?? <Inbox className={compact ? 'size-5' : 'size-7'} aria-hidden />}
      </div>
      <p className={cn('font-semibold', compact ? 'text-sm' : 'text-base')}>{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-fg-subtle">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-surface-2', className)} />;
}

export function LoadingState({ rows = 4, label = 'در حال بارگذاری…' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-4 p-1">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-14" />
      ))}
    </div>
  );
}

export function ErrorState({ title = 'مشکلی پیش آمد', description, onRetry }: { title?: string; description?: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-danger-soft text-danger-ink">
        <AlertOctagon className="size-7" aria-hidden />
      </div>
      <p className="text-base font-semibold">{title}</p>
      <p className="mt-1 max-w-md text-sm text-fg-subtle">{description ?? 'نمایش این بخش ممکن نشد. اطلاعات شما سالم است؛ صفحه را دوباره بارگذاری کنید.'}</p>
      <Button className="mt-4" icon={<RefreshCw className="size-4" />} onClick={onRetry ?? (() => window.location.reload())}>
        تلاش دوباره
      </Button>
    </div>
  );
}

/** Catches rendering errors so one broken widget never blanks the whole app. */
export class ErrorBoundary extends Component<{ children: ReactNode; fallback?: ReactNode; resetKey?: unknown }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('خطای نمایش رابط کاربری', `${error.stack}\n${info.componentStack}`);
  }
  componentDidUpdate(prev: { resetKey?: unknown }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (this.state.error) return this.props.fallback ?? <ErrorState onRetry={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}
