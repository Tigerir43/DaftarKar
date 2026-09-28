import { useMemo } from 'react';
import { toast } from 'sonner';
import { Pencil, Plus, Power, Radio, Trash2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { askConfirm, openForm } from '@/store/ui';
import { faDigits } from '@/lib/digits';
import { channelMetrics } from '@/domain/advertising';
import { deleteChannel, updateChannel } from '@/services/marketing';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Menu } from '@/components/ui/Menu';
import { Money } from '@/components/ui/Display';
import { EmptyState } from '@/components/ui/States';
import { Toolbar } from '@/components/ui/Page';
import { MetricValue } from './metrics';

export default function Channels() {
  const d = useData(useShallow((s) => ({ channels: s.advertising_channels, campaigns: s.advertising_campaigns, txs: s.transactions, leads: s.leads, customers: s.customers })));
  const rows = useMemo(() => d.channels.slice().sort((a, b) => a.order - b.order).map((c) => ({ c, m: channelMetrics(c, d.campaigns, d.txs, d.leads, d.customers) })), [d]);
  return (
    <div>
      <Toolbar>
        <p className="text-sm text-fg-muted">کانال‌ها منبع سرنخ‌ها و مشتریان هم هستند. آمار زیر مربوط به کل دوره است.</p>
        <Button variant="primary" className="ms-auto" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'channel' })}>
          کانال جدید
        </Button>
      </Toolbar>
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={<Radio className="size-7" />} title="کانالی تعریف نشده است." action={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'channel' })}>کانال جدید</Button>} />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ c, m }) => (
            <Card key={c.id} className={`p-4 ${c.isActive ? '' : 'opacity-60'}`}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <span className="size-3 rounded-full" style={{ background: c.color ?? 'var(--series-1)' }} aria-hidden />
                  <h3 className="font-semibold">{c.name}</h3>
                  {!c.isActive && <Badge>غیرفعال</Badge>}
                </div>
                <Menu
                  items={[
                    { label: 'ویرایش', icon: <Pencil />, onSelect: () => openForm({ type: 'channel', id: c.id }) },
                    { label: c.isActive ? 'غیرفعال کردن' : 'فعال کردن', icon: <Power />, onSelect: () => updateChannel(c.id, { ...c, isActive: !c.isActive }) },
                    {
                      label: 'حذف',
                      icon: <Trash2 />,
                      danger: true,
                      onSelect: () => askConfirm({ title: 'حذف کانال', message: `کانال «${c.name}» حذف شود؟ اگر در سرنخ‌ها یا کمپین‌ها استفاده شده باشد، فقط می‌توانید آن را غیرفعال کنید.`, confirmLabel: 'حذف', tone: 'danger', onConfirm: () => deleteChannel(c.id).then(() => toast.success('کانال حذف شد')) }),
                    },
                  ]}
                />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-xs text-fg-subtle">هزینه</dt><dd><Money amount={m.spend} /></dd></div>
                <div><dt className="text-xs text-fg-subtle">درآمد مشتریان</dt><dd><Money amount={m.revenue} /></dd></div>
                <div><dt className="text-xs text-fg-subtle">سرنخ / مشتری</dt><dd className="num">{faDigits(m.leads)} / {faDigits(m.customers)}</dd></div>
                <div><dt className="text-xs text-fg-subtle">هزینه هر مشتری</dt><dd><MetricValue value={m.costPerCustomer} reason="مشتری یا هزینه‌ای ثبت نشده" /></dd></div>
              </dl>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
