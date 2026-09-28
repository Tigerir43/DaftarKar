import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useData, useSettings } from '@/store/data';
import { faDigits } from '@/lib/digits';
import { adSpend, campaignMetrics, channelMetrics } from '@/domain/advertising';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Money, StatCard } from '@/components/ui/Display';
import { EmptyState } from '@/components/ui/States';
import { RankBars } from '@/components/charts/Charts';
import { MetricValue } from '../advertising/metrics';
import { useReportRange } from './ReportsLayout';

export default function MarketingReport() {
  const { range } = useReportRange();
  const settings = useSettings();
  const d = useData(useShallow((s) => ({ txs: s.transactions, leads: s.leads, customers: s.customers, campaigns: s.advertising_campaigns, channels: s.advertising_channels })));
  const spend = adSpend(d.txs, settings, range);
  const rows = useMemo(() => d.channels.map((c) => ({ c, m: channelMetrics(c, d.campaigns, d.txs, d.leads, d.customers, range) })), [d, range]);
  const camps = useMemo(() => d.campaigns.filter((c) => !c.deletedAt).map((c) => ({ c, m: campaignMetrics(c, d.txs, d.leads, d.customers, range) })).filter((x) => x.m.spend || x.m.leads || x.m.customers), [d, range]);
  const totalLeads = rows.reduce((s, x) => s + x.m.leads, 0);
  const totalCustomers = rows.reduce((s, x) => s + x.m.customers, 0);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="هزینه تبلیغات" value={<Money amount={spend} />} tone="orange" />
        <StatCard label="سرنخ‌ها" value={faDigits(totalLeads)} tone="info" />
        <StatCard label="هزینه هر سرنخ" value={<MetricValue value={spend && totalLeads ? Math.round(spend / totalLeads) : null} reason="سرنخ یا هزینه‌ای در بازه نیست" />} tone="primary" />
        <StatCard label="هزینه هر مشتری" value={<MetricValue value={spend && totalCustomers ? Math.round(spend / totalCustomers) : null} reason="مشتری یا هزینه‌ای در بازه نیست" />} tone="violet" />
      </div>
      <Card>
        <CardHeader title="عملکرد کانال‌ها" description="هزینه از کمپین‌های هر کانال؛ سرنخ و مشتری از «منبع» آن‌ها؛ درآمد از پرداخت‌های مشتریان آن کانال" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-fg-subtle">
              <tr>
                <th className="px-5 py-2 text-start font-medium">کانال</th>
                <th className="px-3 py-2 text-start font-medium">هزینه</th>
                <th className="px-3 py-2 text-start font-medium">سرنخ</th>
                <th className="px-3 py-2 text-start font-medium">مشتری</th>
                <th className="px-3 py-2 text-start font-medium">درآمد</th>
                <th className="px-3 py-2 text-start font-medium">هزینه هر سرنخ</th>
                <th className="px-3 py-2 text-start font-medium">هزینه هر مشتری</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ c, m }) => (
                <tr key={c.id} className="border-t border-line">
                  <td className="px-5 py-2 font-medium">{c.name}</td>
                  <td className="px-3 py-2"><Money amount={m.spend} /></td>
                  <td className="num px-3 py-2">{faDigits(m.leads)}</td>
                  <td className="num px-3 py-2">{faDigits(m.customers)}</td>
                  <td className="px-3 py-2"><Money amount={m.revenue} /></td>
                  <td className="px-3 py-2"><MetricValue value={m.costPerLead} reason="سرنخ یا هزینه‌ای ثبت نشده" /></td>
                  <td className="px-3 py-2"><MetricValue value={m.costPerCustomer} reason="مشتری یا هزینه‌ای ثبت نشده" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="درآمد به تفکیک کانال" />
          <CardBody>
            <RankBars items={rows.filter((x) => x.m.revenue).map((x) => ({ key: x.c.id, label: x.c.name, value: x.m.revenue }))} empty={<p className="text-sm text-fg-subtle">درآمدی از مشتریان کانال‌ها در این بازه ثبت نشده است.</p>} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="کمپین‌ها در این بازه" />
          {camps.length === 0 ? (
            <EmptyState compact title="فعالیتی از کمپین‌ها در این بازه نیست" />
          ) : (
            <ul className="divide-y divide-line">
              {camps.map(({ c, m }) => (
                <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <span className="font-medium">{c.name}</span>
                  <span className="text-xs text-fg-subtle">
                    <Money amount={m.spend} /> · {faDigits(m.leads)} سرنخ · هر سرنخ <MetricValue value={m.costPerLead} reason="نامشخص" />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
