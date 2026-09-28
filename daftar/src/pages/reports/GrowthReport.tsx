import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { useToday } from '@/hooks/useToday';
import { faDigits, formatNumber, formatPercent } from '@/lib/digits';
import { formatJalaliMonth } from '@/lib/dates';
import { activityDue, growthMonthlyTrend, growthStats, isActivityLive } from '@/domain/growth';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { StatCard, Progress } from '@/components/ui/Display';
import { EmptyState } from '@/components/ui/States';
import { BarChart, Legend } from '@/components/charts/Charts';
import { useReportRange } from './ReportsLayout';

const SERIES = [
  { key: 'done', name: 'انجام‌شده', color: 'var(--series-1)' },
  { key: 'missed', name: 'انجام‌نشده', color: 'var(--series-2)' },
];

export default function GrowthReport() {
  const { range } = useReportRange();
  const today = useToday();
  const d = useData(useShallow((s) => ({ occ: s.growth_occurrences, activities: s.growth_activities })));
  const s = growthStats(d.occ, range);
  const overdueNow = d.activities.filter((a) => isActivityLive(a) && activityDue(a, today) === 'overdue').length;
  const trend = useMemo(() => growthMonthlyTrend(d.occ, range), [d.occ, range]);
  const perActivity = useMemo(
    () =>
      d.activities
        .filter((a) => !a.deletedAt)
        .map((a) => ({ a, s: growthStats(d.occ.filter((o) => o.activityId === a.id), range) }))
        .filter((x) => x.s.done + x.s.missed + x.s.skipped > 0)
        .sort((a, b) => (b.s.completionRate ?? 0) - (a.s.completionRate ?? 0)),
    [d, range],
  );
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="انجام‌شده" value={faDigits(s.done)} tone="success" />
        <StatCard label="انجام‌نشده" value={faDigits(s.missed + s.skipped)} tone="warning" hint={`${faDigits(s.skipped)} رد شده · ${faDigits(s.missed)} از دست رفته`} />
        <StatCard label="عقب‌افتاده (الان)" value={faDigits(overdueNow)} tone={overdueNow ? 'danger' : 'neutral'} />
        <StatCard label="نرخ انجام" value={formatPercent(s.completionRate)} tone="primary" hint={s.completionRate == null ? 'نوبتی در این بازه نبوده' : undefined} />
      </div>
      {trend.length > 1 && (
        <Card>
          <CardHeader title="روند ماهانه" actions={<Legend series={SERIES} />} />
          <CardBody>
            <BarChart ariaLabel="روند فعالیت‌های رشد" series={SERIES} format={(n) => `${formatNumber(n)} بار`} height={220} data={trend.map((m) => ({ key: `${m.jy}-${m.jm}`, label: formatJalaliMonth(m.jy, m.jm).split(' ')[0], tooltipTitle: formatJalaliMonth(m.jy, m.jm), values: { done: m.done, missed: m.missed + m.skipped } }))} />
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader title="عملکرد هر فعالیت" />
        {perActivity.length === 0 ? (
          <EmptyState compact title="در این بازه نوبتی ثبت نشده" />
        ) : (
          <ul className="divide-y divide-line">
            {perActivity.map(({ a, s: st }) => (
              <li key={a.id} className="px-5 py-3">
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{a.title}</span>
                  <span className="num text-xs text-fg-subtle">
                    {faDigits(st.done)} از {faDigits(st.done + st.missed + st.skipped)} · {formatPercent(st.completionRate)}
                  </span>
                </div>
                <Progress value={st.completionRate ?? 0} tone={(st.completionRate ?? 0) >= 70 ? 'success' : (st.completionRate ?? 0) >= 40 ? 'warning' : 'danger'} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
