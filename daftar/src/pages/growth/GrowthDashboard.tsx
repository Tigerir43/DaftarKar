import { useMemo } from 'react';
import { CheckCircle2, Minus, Pencil, Plus, Rocket, Target, TriangleAlert, TrendingUp } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { openForm, askConfirm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { addDays, monthRangeOf, formatJalali } from '@/lib/dates';
import { faDigits, formatNumber, formatPercent } from '@/lib/digits';
import { activityDue, growthMonthlyTrend, growthStats, isActivityLive } from '@/domain/growth';
import { GOAL_STATUS } from '@/domain/labels';
import { incrementGoal } from '@/services/growth';
import { softDelete } from '@/services/trash';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button, IconButton } from '@/components/ui/Button';
import { Progress, StatCard } from '@/components/ui/Display';
import { EmptyState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/Badge';
import { BarChart, Legend, RankBars } from '@/components/charts/Charts';
import { Menu } from '@/components/ui/Menu';
import { ActivityRow } from './shared';

export default function GrowthDashboard() {
  const today = useToday();
  const d = useData(useShallow((s) => ({ activities: s.growth_activities, occurrences: s.growth_occurrences, goals: s.growth_goals, categories: s.categories })));
  const live = useMemo(() => d.activities.filter(isActivityLive), [d.activities]);
  const dueToday = live.filter((a) => activityDue(a, today) === 'today');
  const overdue = live.filter((a) => activityDue(a, today) === 'overdue');
  const month = monthRangeOf(today);
  const stats = growthStats(d.occurrences, month);
  const trend = useMemo(() => growthMonthlyTrend(d.occurrences, { from: addDays(today, -170), to: today }).slice(-6), [d.occurrences, today]);
  const catMap = useMemo(() => new Map(d.categories.map((c) => [c.id, c.name])), [d.categories]);
  const byCategory = useMemo(() => {
    const m = new Map<string, number>();
    const actCat = new Map(d.activities.map((a) => [a.id, a.categoryId]));
    for (const o of d.occurrences) {
      if (o.status !== 'done' || o.dueDate < month.from || o.dueDate > month.to) continue;
      const k = actCat.get(o.activityId) ?? '';
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()].map(([k, v]) => ({ key: k || 'none', label: catMap.get(k) ?? 'بدون دسته', value: v })).sort((a, b) => b.value - a.value);
  }, [d.occurrences, d.activities, catMap, month]);
  const goals = d.goals.filter((g) => !g.deletedAt);
  const upcoming = live.filter((a) => activityDue(a, today) === 'upcoming').sort((a, b) => (a.nextDueDate < b.nextDueDate ? -1 : 1)).slice(0, 5);

  if (d.activities.filter((a) => !a.deletedAt).length === 0 && goals.length === 0)
    return (
      <Card>
        <EmptyState
          icon={<Rocket className="size-7" />}
          title="هنوز فعالیت رشدی تعریف نشده است."
          description="کارهای تکراری مثل «انتشار پست اینستاگرام هر ۲ روز» یا «تماس با یک مشتری قدیمی هر هفته» را تعریف کنید؛ برنامه یادآوری و پیگیری را انجام می‌دهد."
          action={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'growth_activity' })}>تعریف اولین فعالیت</Button>}
        />
      </Card>
    );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="موعد امروز" value={faDigits(dueToday.length)} icon={<Rocket />} tone="warning" />
        <StatCard label="عقب‌افتاده" value={faDigits(overdue.length)} icon={<TriangleAlert />} tone={overdue.length ? 'danger' : 'neutral'} />
        <StatCard label="انجام‌شده این ماه" value={faDigits(stats.done)} icon={<CheckCircle2 />} tone="success" />
        <StatCard label="نرخ انجام این ماه" value={stats.completionRate == null ? '—' : formatPercent(stats.completionRate)} icon={<TrendingUp />} tone="primary" hint={stats.completionRate == null ? 'هنوز نوبتی سر نرسیده' : `${faDigits(stats.missed + stats.skipped)} نوبت انجام نشده`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="برای انجام" description="عقب‌افتاده و امروز — با یک کلیک ثبت کنید" />
          {overdue.length + dueToday.length === 0 ? (
            <EmptyState compact icon={<CheckCircle2 className="size-5" />} title="همه فعالیت‌های امروز انجام شده 🎉" />
          ) : (
            <div className="divide-y divide-line">
              {[...overdue, ...dueToday].map((a) => (
                <ActivityRow key={a.id} a={a} today={today} categoryName={catMap.get(a.categoryId ?? '')} />
              ))}
            </div>
          )}
          {upcoming.length > 0 && (
            <div className="border-t border-line">
              <div className="px-5 pt-3 text-xs font-semibold text-fg-subtle">نوبت‌های بعدی</div>
              <div className="divide-y divide-line">
                {upcoming.map((a) => (
                  <ActivityRow key={a.id} a={a} today={today} categoryName={catMap.get(a.categoryId ?? '')} />
                ))}
              </div>
            </div>
          )}
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="روند ماهانه" actions={<Legend series={TREND_SERIES} />} />
            <CardBody>
              <BarChart
                ariaLabel="روند انجام فعالیت‌های رشد"
                series={TREND_SERIES}
                height={200}
                format={(n) => `${formatNumber(n)} بار`}
                data={trend.map((m) => ({ key: `${m.jy}-${m.jm}`, label: formatJalali(m.range.from, { year: false }).split(' ')[1], tooltipTitle: `${formatJalali(m.range.from).split(' ').slice(1).join(' ')}`, values: { done: m.done, missed: m.missed + m.skipped } }))}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="فعالیت‌های انجام‌شده این ماه به تفکیک دسته" />
            <CardBody>
              <RankBars items={byCategory} format={(n) => `${formatNumber(n)} بار`} color="var(--series-1)" empty={<p className="text-sm text-fg-subtle">این ماه هنوز فعالیتی ثبت نشده است.</p>} />
            </CardBody>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader title="اهداف رشد" icon={<Target className="size-4" />} actions={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'growth_goal' })}>هدف</Button>} />
        {goals.length === 0 ? (
          <EmptyState compact title="هدفی تعریف نشده" description="مثلاً «۵ مشتری جدید در این فصل»" />
        ) : (
          <div className="grid gap-4 p-5 pt-0 md:grid-cols-2 xl:grid-cols-3">
            {goals.map((g) => {
              const pct = Math.min(100, (g.currentValue / g.targetValue) * 100);
              return (
                <div key={g.id} className="rounded-2xl border border-line p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium">{g.title}</div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-fg-subtle">
                        <StatusBadge def={GOAL_STATUS[g.status]} />
                        {g.dueDate && <span>تا {formatJalali(g.dueDate)}</span>}
                      </div>
                    </div>
                    <Menu
                      items={[
                        { label: 'ویرایش', icon: <Pencil />, onSelect: () => openForm({ type: 'growth_goal', id: g.id }) },
                        { label: 'حذف', danger: true, onSelect: () => askConfirm({ title: 'حذف هدف', message: `«${g.title}» حذف شود؟`, confirmLabel: 'حذف', tone: 'danger', onConfirm: () => softDelete('growth_goals', g.id) }) },
                      ]}
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-sm">
                    <span className="num">
                      {formatNumber(g.currentValue)} از {formatNumber(g.targetValue)} {g.unit}
                    </span>
                    <span className="num font-semibold">{formatPercent(pct)}</span>
                  </div>
                  <Progress value={pct} tone={g.status === 'achieved' ? 'success' : 'primary'} className="mt-2" />
                  {g.status === 'active' && (
                    <div className="mt-3 flex gap-1">
                      <IconButton size="sm" variant="secondary" label="کم کردن" onClick={() => incrementGoal(g.id, -1)}>
                        <Minus className="size-4" />
                      </IconButton>
                      <Button size="sm" variant="soft" icon={<Plus className="size-4" />} onClick={() => incrementGoal(g.id, 1)}>
                        یکی اضافه کن
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

const TREND_SERIES = [
  { key: 'done', name: 'انجام‌شده', color: 'var(--series-1)' },
  { key: 'missed', name: 'انجام‌نشده', color: 'var(--series-2)' },
];
