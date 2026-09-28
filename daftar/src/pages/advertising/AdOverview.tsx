import { useMemo } from 'react';
import { Link } from 'react-router';
import { Megaphone, Plus, Receipt, TrendingUp, UserPlus, Users } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData, useSettings } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { inRange } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { adSpend, campaignMetrics, channelMetrics } from '@/domain/advertising';
import { CAMPAIGN_STATUS } from '@/domain/labels';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Money, StatCard } from '@/components/ui/Display';
import { EmptyState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/Badge';
import { RankBars } from '@/components/charts/Charts';
import { Toolbar } from '@/components/ui/Page';
import { RangeFilter, useRange } from '@/components/domain/RangeFilter';
import { MetricValue } from './metrics';

export default function AdOverview() {
  const today = useToday();
  const settings = useSettings();
  const d = useData(useShallow((s) => ({ txs: s.transactions, leads: s.leads, customers: s.customers, campaigns: s.advertising_campaigns, channels: s.advertising_channels })));
  const { value, setValue, range } = useRange(today, { preset: 'this_month' });
  const r = range ?? undefined;
  const totalSpend = adSpend(d.txs, settings, r);
  const campaignSpend = d.txs.filter((t) => !t.deletedAt && t.type === 'expense' && t.campaignId && (!r || inRange(t.date, r))).reduce((s, t) => s + t.amount, 0);
  const leads = d.leads.filter((l) => !l.deletedAt && (!r || inRange(l.initialContactDate, r)));
  const channelRows = useMemo(
    () => d.channels.map((c) => ({ c, m: channelMetrics(c, d.campaigns, d.txs, d.leads, d.customers, r) })).filter((x) => x.m.spend || x.m.leads || x.m.customers || x.m.revenue),
    [d, r],
  );
  const campaigns = useMemo(() => d.campaigns.filter((c) => !c.deletedAt && (c.status === 'active' || c.status === 'planned')).map((c) => ({ c, m: campaignMetrics(c, d.txs, d.leads, d.customers) })), [d]);
  return (
    <div className="space-y-6">
      <Toolbar>
        <RangeFilter value={value} onChange={setValue} allowAll />
      </Toolbar>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="هزینه تبلیغات" value={<Money amount={totalSpend} />} icon={<Receipt />} tone="orange" hint={totalSpend !== campaignSpend ? `${faDigits(Math.round(((totalSpend - campaignSpend) / (totalSpend || 1)) * 100))}٪ بدون کمپین مشخص` : undefined} />
        <StatCard label="سرنخ‌های جدید" value={faDigits(leads.length)} icon={<UserPlus />} tone="info" />
        <StatCard label="سرنخ تبدیل‌شده" value={faDigits(leads.filter((l) => l.status === 'won').length)} icon={<Users />} tone="success" />
        <StatCard label="هزینه هر سرنخ (کل)" value={<MetricValue value={leads.length && totalSpend ? Math.round(totalSpend / leads.length) : null} reason="سرنخ یا هزینه‌ای در این بازه نیست" />} icon={<TrendingUp />} tone="primary" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="هزینه بر اساس کانال" description="هزینه‌های متصل به کمپین‌های هر کانال" />
          <CardBody>
            <RankBars
              items={channelRows.filter((x) => x.m.spend).map((x) => ({ key: x.c.id, label: x.c.name, value: x.m.spend, hint: `${faDigits(x.m.leads)} سرنخ · ${faDigits(x.m.customers)} مشتری` }))}
              color="var(--series-2)"
              empty={<p className="text-sm text-fg-subtle">در این بازه هزینه‌ای به کمپین‌ها متصل نشده است.</p>}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="سرنخ بر اساس منبع" />
          <CardBody>
            <RankBars
              items={channelRows.filter((x) => x.m.leads).map((x) => ({ key: x.c.id, label: x.c.name, value: x.m.leads }))}
              format={(n) => `${faDigits(n)} سرنخ`}
              empty={<p className="text-sm text-fg-subtle">در این بازه سرنخی ثبت نشده است.</p>}
            />
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="کمپین‌های جاری" actions={<Link to="/advertising/campaigns" className="text-xs font-medium text-primary-ink hover:underline">همه کمپین‌ها</Link>} />
        {campaigns.length === 0 ? (
          <EmptyState compact icon={<Megaphone className="size-5" />} title="کمپین فعالی ندارید" action={<Button size="sm" variant="soft" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'campaign' })}>کمپین جدید</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line text-xs text-fg-subtle">
                <tr>
                  <th className="px-5 py-2 text-start font-medium">کمپین</th>
                  <th className="px-3 py-2 text-start font-medium">هزینه / بودجه</th>
                  <th className="px-3 py-2 text-start font-medium">سرنخ</th>
                  <th className="px-3 py-2 text-start font-medium">مشتری</th>
                  <th className="px-3 py-2 text-start font-medium">هزینه هر سرنخ</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map(({ c, m }) => (
                  <tr key={c.id} className="border-b border-line/70 last:border-0">
                    <td className="px-5 py-3">
                      <Link to={`/advertising/campaigns/${c.id}`} className="font-medium hover:text-primary-ink">
                        {c.name}
                      </Link>
                      <div className="mt-1">
                        <StatusBadge def={CAMPAIGN_STATUS[c.status]} />
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <Money amount={m.spend} />
                      {c.budget ? <div className="text-xs text-fg-subtle">از <Money amount={c.budget} /></div> : null}
                    </td>
                    <td className="num px-3 py-3">{faDigits(m.leads)}</td>
                    <td className="num px-3 py-3">{faDigits(m.customers)}</td>
                    <td className="px-3 py-3">
                      <MetricValue value={m.costPerLead} reason="سرنخ یا هزینه‌ای ثبت نشده" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="text-xs leading-6 text-fg-subtle">هزینه تبلیغات = هزینه‌های متصل به کمپین + هزینه‌های دسته تبلیغات (قابل تنظیم در تنظیمات). هر جا داده کافی نباشد، شاخص با عبارت «قابل محاسبه نیست» مشخص می‌شود و عددی حدس زده نمی‌شود.</p>
    </div>
  );
}
