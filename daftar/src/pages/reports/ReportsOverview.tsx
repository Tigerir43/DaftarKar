import { Link } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { ArrowLeft } from 'lucide-react';
import { useData, useSettings } from '@/store/data';
import { useToday } from '@/hooks/useToday';
import { faDigits, formatPercent } from '@/lib/digits';
import { periodSummary } from '@/domain/finance';
import { customerReport, projectReport } from '@/domain/reports';
import { adSpend } from '@/domain/advertising';
import { growthStats } from '@/domain/growth';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { KeyValue, Money } from '@/components/ui/Display';
import { useReportRange } from './ReportsLayout';

export default function ReportsOverview() {
  const { range } = useReportRange();
  const today = useToday();
  const settings = useSettings();
  const d = useData(useShallow((s) => ({ txs: s.transactions, customers: s.customers, leads: s.leads, projects: s.projects, occ: s.growth_occurrences })));
  const fin = periodSummary(d.txs, range);
  const cr = customerReport(d.customers, d.leads, d.projects, d.txs, range);
  const pr = projectReport(d.projects, d.txs, range, today);
  const g = growthStats(d.occ, range);
  const spend = adSpend(d.txs, settings, range);
  const sections = [
    {
      title: 'مالی',
      to: '/reports/financial',
      rows: [
        ['درآمد', <Money amount={fin.income} />],
        ['هزینه', <Money amount={fin.expense} />],
        ['سود خالص', <Money amount={fin.net} tone="auto" />],
      ],
    },
    {
      title: 'مشتریان',
      to: '/reports/customers',
      rows: [
        ['مشتریان جدید', faDigits(cr.newCustomers)],
        ['سرنخ‌های جدید', faDigits(cr.leadCount)],
        ['نرخ تبدیل', formatPercent(cr.conversionRate)],
      ],
    },
    {
      title: 'پروژه‌ها',
      to: '/reports/projects',
      rows: [
        ['در جریان', faDigits(pr.inProgress)],
        ['تکمیل‌شده در بازه', faDigits(pr.completedInRange)],
        ['مانده دریافت پروژه‌ها', <Money amount={pr.totalOutstanding} />],
      ],
    },
    {
      title: 'بازاریابی',
      to: '/reports/marketing',
      rows: [
        ['هزینه تبلیغات', <Money amount={spend} />],
        ['هزینه هر سرنخ', cr.leadCount && spend ? <Money amount={Math.round(spend / cr.leadCount)} /> : 'قابل محاسبه نیست'],
      ],
    },
    {
      title: 'رشد',
      to: '/reports/growth',
      rows: [
        ['فعالیت انجام‌شده', faDigits(g.done)],
        ['نرخ انجام', formatPercent(g.completionRate)],
      ],
    },
  ] as const;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {sections.map((s) => (
        <Card key={s.title}>
          <CardHeader title={s.title} actions={<Link to={s.to} className="flex items-center gap-1 text-xs font-medium text-primary-ink hover:underline">گزارش کامل <ArrowLeft className="size-3" /></Link>} />
          <CardBody>
            <dl className="divide-y divide-line">
              {s.rows.map(([label, value]) => (
                <KeyValue key={label} label={label}>
                  {value}
                </KeyValue>
              ))}
            </dl>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
