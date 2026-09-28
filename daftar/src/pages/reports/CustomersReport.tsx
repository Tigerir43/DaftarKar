import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { faDigits, formatNumber, formatPercent } from '@/lib/digits';
import { eachJalaliMonth, formatJalaliMonth, inRange, localDateOf } from '@/lib/dates';
import { LEAD_STATUS } from '@/domain/labels';
import { customerReport } from '@/domain/reports';
import type { LeadStatus } from '@/db/types';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/Display';
import { BarChart, Legend, RankBars } from '@/components/charts/Charts';
import { useReportRange } from './ReportsLayout';

export default function CustomersReport() {
  const { range } = useReportRange();
  const d = useData(useShallow((s) => ({ customers: s.customers, leads: s.leads, projects: s.projects, txs: s.transactions, channels: s.advertising_channels })));
  const r = customerReport(d.customers, d.leads, d.projects, d.txs, range);
  const cohort = d.leads.filter((l) => !l.deletedAt && inRange(l.initialContactDate, range));
  const byStatus = (Object.keys(LEAD_STATUS) as LeadStatus[]).map((s) => ({ key: s, label: LEAD_STATUS[s].label, value: cohort.filter((l) => l.status === s).length })).filter((x) => x.value);
  const bySource = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of cohort) m.set(l.sourceChannelId ?? '', (m.get(l.sourceChannelId ?? '') ?? 0) + 1);
    return [...m.entries()].map(([k, v]) => ({ key: k || 'none', label: d.channels.find((c) => c.id === k)?.name ?? 'نامشخص', value: v })).sort((a, b) => b.value - a.value);
  }, [cohort, d.channels]);
  const monthly = useMemo(
    () =>
      eachJalaliMonth(range).map((m) => ({
        key: `${m.jy}-${m.jm}`,
        label: formatJalaliMonth(m.jy, m.jm).split(' ')[0],
        tooltipTitle: formatJalaliMonth(m.jy, m.jm),
        values: {
          customers: d.customers.filter((c) => !c.deletedAt && inRange(localDateOf(c.createdAt), m.range)).length,
          leads: d.leads.filter((l) => !l.deletedAt && inRange(l.initialContactDate, m.range)).length,
        },
      })),
    [d.customers, d.leads, range],
  );
  const series = [
    { key: 'leads', name: 'سرنخ جدید', color: 'var(--series-2)' },
    { key: 'customers', name: 'مشتری جدید', color: 'var(--series-1)' },
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="کل مشتریان" value={faDigits(r.totalCustomers)} tone="primary" />
        <StatCard label="مشتریان جدید" value={faDigits(r.newCustomers)} tone="success" />
        <StatCard label="مشتریان فعال" value={faDigits(r.activeCustomers)} tone="info" hint="پرداخت در بازه یا پروژه در جریان" />
        <StatCard label="نرخ تبدیل سرنخ" value={formatPercent(r.conversionRate)} tone="violet" hint={r.conversionRate == null ? 'سرنخی در بازه ثبت نشده' : `${faDigits(r.wonLeads)} از ${faDigits(r.leadCount)} سرنخ`} />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <StatCard label="سرنخ‌ها" value={faDigits(r.leadCount)} tone="orange" />
        <StatCard label="موفق" value={faDigits(r.wonLeads)} tone="success" />
        <StatCard label="از دست رفته" value={faDigits(r.lostLeads)} tone="danger" />
      </div>
      {monthly.length > 1 && (
        <Card>
          <CardHeader title="روند ماهانه سرنخ و مشتری" actions={<Legend series={series} />} />
          <CardBody>
            <BarChart ariaLabel="روند سرنخ و مشتری" series={series} data={monthly} format={(n) => formatNumber(n)} height={220} />
          </CardBody>
        </Card>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="سرنخ‌های بازه به تفکیک وضعیت" />
          <CardBody>
            <RankBars items={byStatus} format={(n) => `${formatNumber(n)} سرنخ`} empty={<p className="text-sm text-fg-subtle">سرنخی در این بازه ثبت نشده است.</p>} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="سرنخ‌ها به تفکیک منبع" />
          <CardBody>
            <RankBars items={bySource} format={(n) => `${formatNumber(n)} سرنخ`} color="var(--series-2)" empty={<p className="text-sm text-fg-subtle">سرنخی در این بازه ثبت نشده است.</p>} />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
