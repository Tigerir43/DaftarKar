import { Link } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { useToday } from '@/hooks/useToday';
import { faDigits } from '@/lib/digits';
import { formatJalali } from '@/lib/dates';
import { projectReport } from '@/domain/reports';
import { isProjectOverdue } from '@/domain/projects';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Money, StatCard } from '@/components/ui/Display';
import { EmptyState } from '@/components/ui/States';
import { RankBars } from '@/components/charts/Charts';
import { useReportRange } from './ReportsLayout';

export default function ProjectsReport() {
  const { range } = useReportRange();
  const today = useToday();
  const d = useData(useShallow((s) => ({ projects: s.projects, txs: s.transactions })));
  const r = projectReport(d.projects, d.txs, range, today);
  const overdue = d.projects.filter((p) => !p.deletedAt && isProjectOverdue(p, today));
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="کل پروژه‌ها" value={faDigits(r.total)} tone="primary" />
        <StatCard label="در جریان" value={faDigits(r.inProgress)} tone="info" />
        <StatCard label="تکمیل‌شده" value={faDigits(r.completed)} tone="success" hint={`${faDigits(r.completedInRange)} در این بازه`} />
        <StatCard label="لغو‌شده" value={faDigits(r.cancelled)} tone="neutral" />
        <StatCard label="عقب‌افتاده" value={faDigits(r.overdue)} tone={r.overdue ? 'danger' : 'neutral'} />
        <StatCard label="مانده دریافت" value={<Money amount={r.totalOutstanding} />} tone="warning" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="درآمد به تفکیک پروژه" description="دریافتی‌های این بازه" />
          <CardBody>
            <RankBars items={r.revenueByProject.map((x) => ({ key: x.projectId, label: <Link to={`/projects/${x.projectId}`} className="hover:text-primary-ink">{x.name}</Link>, value: x.amount }))} empty={<p className="text-sm text-fg-subtle">در این بازه درآمدی به پروژه‌ها ثبت نشده است.</p>} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="مانده حساب پروژه‌ها" description="مبلغ قرارداد منهای دریافتی" />
          {r.outstanding.length === 0 ? (
            <EmptyState compact title="همه پروژه‌ها تسویه شده‌اند" />
          ) : (
            <table className="w-full text-sm">
              <thead className="text-xs text-fg-subtle">
                <tr>
                  <th className="px-5 py-2 text-start font-medium">پروژه</th>
                  <th className="px-3 py-2 text-start font-medium">قرارداد</th>
                  <th className="px-3 py-2 text-start font-medium">دریافتی</th>
                  <th className="px-5 py-2 text-end font-medium">مانده</th>
                </tr>
              </thead>
              <tbody>
                {r.outstanding.map((x) => (
                  <tr key={x.projectId} className="border-t border-line">
                    <td className="px-5 py-2"><Link to={`/projects/${x.projectId}`} className="hover:text-primary-ink">{x.name}</Link></td>
                    <td className="px-3 py-2"><Money amount={x.contractValue} /></td>
                    <td className="px-3 py-2"><Money amount={x.received} /></td>
                    <td className="px-5 py-2 text-end font-semibold"><Money amount={x.remaining} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
      <Card>
        <CardHeader title="پروژه‌های عقب‌افتاده" />
        {overdue.length === 0 ? (
          <EmptyState compact title="پروژه عقب‌افتاده‌ای ندارید" />
        ) : (
          <ul className="divide-y divide-line">
            {overdue.map((p) => (
              <li key={p.id}>
                <Link to={`/projects/${p.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-surface-2/60">
                  <span className="font-medium">{p.name}</span>
                  <span className="text-xs text-danger-ink">موعد: {formatJalali(p.deadline)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
