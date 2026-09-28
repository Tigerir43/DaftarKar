import { useMemo } from 'react';
import { ArrowLeftRight, Banknote, Bitcoin, CreditCard, Landmark, Pencil, Plus, Power, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/store/data';
import { askConfirm, openForm } from '@/store/ui';
import { useBalances } from '@/hooks/useDerived';
import { cn } from '@/lib/cn';
import { faDigits } from '@/lib/digits';
import { ACCOUNT_TYPE } from '@/domain/labels';
import type { AccountType } from '@/db/types';
import { deleteAccount, setAccountActive } from '@/services/finance';
import { updateSettings } from '@/services/settings';
import { useSettings } from '@/store/data';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Menu } from '@/components/ui/Menu';
import { Money } from '@/components/ui/Display';
import { EmptyState } from '@/components/ui/States';
import { Toolbar } from '@/components/ui/Page';

const ICONS: Record<AccountType, typeof Landmark> = { bank: Landmark, card: CreditCard, cash: Banknote, crypto: Bitcoin, other: Wallet };

export default function Accounts() {
  const accounts = useData((s) => s.accounts);
  const txs = useData((s) => s.transactions);
  const settings = useSettings();
  const balances = useBalances();
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of txs) {
      if (t.deletedAt) continue;
      m.set(t.accountId, (m.get(t.accountId) ?? 0) + 1);
      if (t.toAccountId) m.set(t.toAccountId, (m.get(t.toAccountId) ?? 0) + 1);
    }
    return m;
  }, [txs]);
  const total = accounts.reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
  const sorted = [...accounts].sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.order - b.order);
  return (
    <div>
      <Toolbar>
        <div className="rounded-2xl border border-line bg-surface px-4 py-2 shadow-card">
          <span className="text-xs text-fg-subtle">مجموع موجودی همه حساب‌ها: </span>
          <Money amount={total} className="font-bold" />
        </div>
        <div className="ms-auto flex gap-2">
          <Button icon={<ArrowLeftRight className="size-4" />} onClick={() => openForm({ type: 'transaction', txType: 'transfer' })} disabled={accounts.filter((a) => a.isActive).length < 2}>
            انتقال بین حساب‌ها
          </Button>
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'account' })}>
            حساب جدید
          </Button>
        </div>
      </Toolbar>
      {accounts.length === 0 ? (
        <Card>
          <EmptyState icon={<Landmark className="size-7" />} title="هنوز حسابی ثبت نشده است." description="حساب بانکی، کارت، صندوق نقدی یا کیف پول رمزارز خود را اضافه کنید." action={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'account' })}>حساب جدید</Button>} />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((a) => {
            const Icon = ICONS[a.type];
            const bal = balances.get(a.id) ?? 0;
            return (
              <Card key={a.id} className={cn('p-5', !a.isActive && 'opacity-70')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 place-items-center rounded-2xl bg-primary-soft text-primary-ink">
                      <Icon className="size-5" />
                    </span>
                    <div>
                      <h3 className="font-semibold">{a.name}</h3>
                      <p className="text-xs text-fg-subtle">{ACCOUNT_TYPE[a.type]}</p>
                    </div>
                  </div>
                  <Menu
                    items={[
                      { label: 'ویرایش', icon: <Pencil />, onSelect: () => openForm({ type: 'account', id: a.id }) },
                      { label: 'پیش‌فرض فرم‌ها', icon: <Landmark />, onSelect: () => updateSettings({ defaultAccountId: a.id }).then(() => toast.success('حساب پیش‌فرض تنظیم شد')), hidden: settings.defaultAccountId === a.id || !a.isActive },
                      { label: a.isActive ? 'غیرفعال کردن' : 'فعال کردن', icon: <Power />, onSelect: () => setAccountActive(a.id, !a.isActive) },
                      'sep',
                      {
                        label: 'حذف حساب',
                        icon: <Trash2 />,
                        danger: true,
                        onSelect: () =>
                          askConfirm({
                            title: 'حذف حساب',
                            message: counts.get(a.id)
                              ? `این حساب ${faDigits(counts.get(a.id)!)} تراکنش دارد و حذف آن موجودی‌ها را خراب می‌کند؛ فقط می‌توانید آن را غیرفعال کنید.`
                              : `حساب «${a.name}» برای همیشه حذف می‌شود.`,
                            confirmLabel: counts.get(a.id) ? 'غیرفعال کن' : 'حذف',
                            tone: 'danger',
                            onConfirm: async () => {
                              if (counts.get(a.id)) await setAccountActive(a.id, false);
                              else await deleteAccount(a.id);
                            },
                          }),
                      },
                    ]}
                  />
                </div>
                <div className="mt-5">
                  <div className="text-xs text-fg-subtle">موجودی فعلی</div>
                  <Money amount={bal} tone={bal < 0 ? 'auto' : undefined} className="text-2xl font-bold" />
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-fg-subtle">
                  <span>{faDigits(counts.get(a.id) ?? 0)} تراکنش</span>
                  <span>·</span>
                  <span>
                    موجودی اولیه <Money amount={a.openingBalance} />
                  </span>
                  {settings.defaultAccountId === a.id && <Badge tone="primary">پیش‌فرض</Badge>}
                  {!a.isActive && <Badge>غیرفعال</Badge>}
                </div>
                {a.description && <p className="mt-2 text-xs text-fg-muted">{a.description}</p>}
              </Card>
            );
          })}
        </div>
      )}
      <p className="mt-4 text-xs leading-6 text-fg-subtle">
        موجودی هر حساب = موجودی اولیه + درآمدها − هزینه‌ها ± انتقال‌ها. انتقال بین حساب‌ها مجموع موجودی شما را تغییر نمی‌دهد.
      </p>
    </div>
  );
}
