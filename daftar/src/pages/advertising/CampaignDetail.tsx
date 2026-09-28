import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { askConfirm, openForm } from '@/store/ui';
import { faDigits, formatPercent } from '@/lib/digits';
import { formatJalali } from '@/lib/dates';
import { campaignMetrics } from '@/domain/advertising';
import { CAMPAIGN_STATUS, LEAD_STATUS } from '@/domain/labels';
import { softDelete } from '@/services/trash';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { Money, Progress } from '@/components/ui/Display';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { TxMobile } from '@/components/domain/Rows';
import { MetricsGrid } from './metrics';

export default function CampaignDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const d = useData(useShallow((s) => ({ campaigns: s.advertising_campaigns, channels: s.advertising_channels, txs: s.transactions, leads: s.leads, customers: s.customers, accounts: s.accounts })));
  const c = d.campaigns.find((x) => x.id === id);
  const m = useMemo(() => (c ? campaignMetrics(c, d.txs, d.leads, d.customers) : null), [c, d]);
  if (!c || !m) return <ErrorState title="کمپین پیدا نشد" onRetry={() => navigate('/advertising/campaigns')} />;
  const expenses = d.txs.filter((t) => !t.deletedAt && t.campaignId === id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const leads = d.leads.filter((l) => !l.deletedAt && l.campaignId === id);
  const accMap = new Map(d.accounts.map((a) => [a.id, a.name]));
  return (
    <div className="space-y-6">
      <Link to="/advertising/campaigns" className="inline-flex items-center gap-1 text-sm text-fg-subtle hover:text-fg">
        <ArrowRight className="size-4" /> کمپین‌ها
      </Link>
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold">{c.name}</h1>
              <StatusBadge def={CAMPAIGN_STATUS[c.status]} />
            </div>
            <p className="mt-1 text-sm text-fg-muted">
              {d.channels.find((x) => x.id === c.channelId)?.name ?? 'بدون کانال'} · {c.startDate ? formatJalali(c.startDate) : '—'} تا {c.endDate ? formatJalali(c.endDate) : 'نامشخص'}
            </p>
            {c.goal && <p className="mt-2 text-sm">🎯 {c.goal}</p>}
          </div>
          <div className="flex gap-2">
            <Button icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'transaction', txType: 'expense', initial: { campaignId: c.id } })}>
              ثبت هزینه
            </Button>
            <Button icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'lead', initial: { campaignId: c.id, sourceChannelId: c.channelId } })}>
              سرنخ
            </Button>
            <Button icon={<Pencil className="size-4" />} onClick={() => openForm({ type: 'campaign', id: c.id })}>
              ویرایش
            </Button>
            <Button
              variant="ghost"
              className="text-danger"
              icon={<Trash2 className="size-4" />}
              onClick={() => askConfirm({ title: 'حذف کمپین', message: 'کمپین به سطل بازیافت منتقل می‌شود؛ هزینه‌ها و سرنخ‌های مرتبط حذف نمی‌شوند.', confirmLabel: 'حذف', tone: 'danger', onConfirm: async () => { await softDelete('advertising_campaigns', c.id); navigate('/advertising/campaigns'); } })}
            >
              حذف
            </Button>
          </div>
        </div>
        {c.budget ? (
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs text-fg-subtle">
              <span>مصرف بودجه</span>
              <span className="num">
                <Money amount={m.spend} /> از <Money amount={c.budget} /> ({formatPercent((m.spend / c.budget) * 100)})
              </span>
            </div>
            <Progress value={(m.spend / c.budget) * 100} tone={m.spend > c.budget ? 'danger' : 'primary'} />
          </div>
        ) : null}
      </Card>
      <Card>
        <CardHeader title="نتایج" description="محاسبه‌شده از هزینه‌ها، سرنخ‌ها و مشتریان متصل به این کمپین" />
        <CardBody>
          <MetricsGrid m={m} />
          {c.resultNotes && <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm whitespace-pre-wrap">{c.resultNotes}</p>}
        </CardBody>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="هزینه‌ها" description={`${faDigits(expenses.length)} تراکنش`} />
          {expenses.length === 0 ? (
            <EmptyState compact title="هزینه‌ای به این کمپین متصل نشده" description="هنگام ثبت هزینه، کمپین را انتخاب کنید." />
          ) : (
            <ul className="divide-y divide-line">
              {expenses.map((t) => (
                <li key={t.id}>
                  <button type="button" className="w-full px-5 py-3 text-start hover:bg-surface-2/60" onClick={() => openForm({ type: 'transaction', id: t.id })}>
                    <TxMobile t={t} accountName={accMap.get(t.accountId)} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="سرنخ‌ها" description={`${faDigits(leads.length)} سرنخ`} />
          {leads.length === 0 ? (
            <EmptyState compact title="سرنخی به این کمپین متصل نشده" />
          ) : (
            <ul className="divide-y divide-line">
              {leads.map((l) => (
                <li key={l.id}>
                  <Link to={`/leads/${l.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-surface-2/60">
                    <span className="text-sm font-medium">{l.name}</span>
                    <StatusBadge def={LEAD_STATUS[l.status]} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
