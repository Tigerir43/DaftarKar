import type { MarketingMetrics } from '@/domain/advertising';
import { Money } from '@/components/ui/Display';
import { formatNumber } from '@/lib/digits';

/** Metric value, or an explicit "not computable" note instead of an invented number. */
export function MetricValue({ value, reason }: { value: number | null; reason: string }) {
  if (value == null) return <span className="text-xs text-fg-subtle" title={reason}>قابل محاسبه نیست</span>;
  return <Money amount={value} />;
}

export function MetricsGrid({ m }: { m: MarketingMetrics }) {
  const cell = 'rounded-xl bg-surface-2 p-3';
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <div className={cell}>
        <div className="text-xs text-fg-subtle">هزینه</div>
        <Money amount={m.spend} className="text-sm font-semibold" />
      </div>
      <div className={cell}>
        <div className="text-xs text-fg-subtle">سرنخ</div>
        <span className="num text-sm font-semibold">{formatNumber(m.leads)}</span>
      </div>
      <div className={cell}>
        <div className="text-xs text-fg-subtle">مشتری</div>
        <span className="num text-sm font-semibold">{formatNumber(m.customers)}</span>
      </div>
      <div className={cell}>
        <div className="text-xs text-fg-subtle">درآمد حاصل</div>
        <Money amount={m.revenue} className="text-sm font-semibold" />
      </div>
      <div className={cell}>
        <div className="text-xs text-fg-subtle">هزینه هر سرنخ</div>
        <div className="text-sm font-semibold">
          <MetricValue value={m.costPerLead} reason={m.spend ? 'سرنخی ثبت نشده' : 'هزینه‌ای ثبت نشده'} />
        </div>
      </div>
      <div className={cell}>
        <div className="text-xs text-fg-subtle">هزینه هر مشتری</div>
        <div className="text-sm font-semibold">
          <MetricValue value={m.costPerCustomer} reason={m.spend ? 'مشتری‌ای ثبت نشده' : 'هزینه‌ای ثبت نشده'} />
        </div>
      </div>
    </div>
  );
}
