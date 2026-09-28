import { useMemo } from 'react';
import { toast } from 'sonner';
import { RotateCcw, Trash2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { askConfirm } from '@/store/ui';
import { formatDateTime } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { formatMoney } from '@/lib/money';
import { toUserMessage } from '@/lib/errors';
import { emptyTrash, purge, restore, TRASH_LABEL, type TrashItem } from '@/services/trash';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/States';

export function TrashSettings() {
  const d = useData(
    useShallow((s) => ({
      transactions: s.transactions,
      obligations: s.obligations,
      installment_plans: s.installment_plans,
      customers: s.customers,
      leads: s.leads,
      follow_ups: s.follow_ups,
      projects: s.projects,
      tasks: s.tasks,
      reminders: s.reminders,
      growth_activities: s.growth_activities,
      growth_goals: s.growth_goals,
      advertising_campaigns: s.advertising_campaigns,
      ideas: s.ideas,
      ai_tools: s.ai_tools,
      notes: s.notes,
      interactions: s.interactions,
    })),
  );
  const items: TrashItem[] = useMemo(() => {
    const out: TrashItem[] = [];
    const add = (table: TrashItem['table'], rows: { id: string; deletedAt: string | null }[], title: (r: never) => string) => {
      for (const r of rows) if (r.deletedAt) out.push({ table, id: r.id, deletedAt: r.deletedAt, title: title(r as never) });
    };
    add('transactions', d.transactions, (t: (typeof d.transactions)[number]) => `${t.description || 'تراکنش'} — ${formatMoney(t.amount)}`);
    add('obligations', d.obligations, (o: (typeof d.obligations)[number]) => `${o.title || o.counterpartyName} — ${formatMoney(o.amount)}`);
    add('installment_plans', d.installment_plans, (p: (typeof d.installment_plans)[number]) => p.title);
    add('customers', d.customers, (c: (typeof d.customers)[number]) => c.fullName);
    add('leads', d.leads, (l: (typeof d.leads)[number]) => l.name);
    add('follow_ups', d.follow_ups, (f: (typeof d.follow_ups)[number]) => f.reason || 'پیگیری');
    add('projects', d.projects, (p: (typeof d.projects)[number]) => p.name);
    add('tasks', d.tasks, (t: (typeof d.tasks)[number]) => t.title);
    add('reminders', d.reminders, (r: (typeof d.reminders)[number]) => r.title);
    add('growth_activities', d.growth_activities, (a: (typeof d.growth_activities)[number]) => a.title);
    add('growth_goals', d.growth_goals, (g: (typeof d.growth_goals)[number]) => g.title);
    add('advertising_campaigns', d.advertising_campaigns, (c: (typeof d.advertising_campaigns)[number]) => c.name);
    add('ideas', d.ideas, (i: (typeof d.ideas)[number]) => i.title);
    add('ai_tools', d.ai_tools, (t: (typeof d.ai_tools)[number]) => t.name);
    add('notes', d.notes, (n: (typeof d.notes)[number]) => n.title || n.content.slice(0, 40));
    add('interactions', d.interactions, (i: (typeof d.interactions)[number]) => i.summary.slice(0, 60));
    return out.sort((a, b) => (a.deletedAt < b.deletedAt ? 1 : -1));
  }, [d]);

  return (
    <Card>
      <CardHeader
        title="سطل بازیافت"
        description="موارد حذف‌شده اینجا نگه داشته می‌شوند و در محاسبات و گزارش‌ها حساب نمی‌شوند"
        actions={
          items.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="text-danger"
              icon={<Trash2 className="size-4" />}
              onClick={() =>
                askConfirm({
                  title: 'خالی کردن سطل بازیافت',
                  message: `${faDigits(items.length)} مورد برای همیشه حذف می‌شوند و قابل بازگشت نیستند. ارتباط رکوردهای دیگر با این موارد قطع می‌شود.`,
                  confirmLabel: 'حذف دائمی همه',
                  tone: 'danger',
                  onConfirm: () => emptyTrash(items).then(() => toast.success('سطل بازیافت خالی شد')),
                })
              }
            >
              خالی کردن
            </Button>
          )
        }
      />
      {items.length === 0 ? (
        <EmptyState icon={<Trash2 className="size-7" />} title="سطل بازیافت خالی است" />
      ) : (
        <ul className="divide-y divide-line">
          {items.map((it) => (
            <li key={`${it.table}-${it.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <Badge>{TRASH_LABEL[it.table]}</Badge>
              <span className="min-w-0 flex-1 truncate text-sm">{it.title}</span>
              <span className="num text-xs text-fg-subtle">{formatDateTime(it.deletedAt)}</span>
              <Button size="sm" variant="soft" icon={<RotateCcw className="size-4" />} onClick={() => restore(it.table, it.id).then(() => toast.success('بازگردانده شد')).catch((e) => toast.error(toUserMessage(e)))}>
                بازگردانی
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-danger"
                onClick={() => askConfirm({ title: 'حذف دائمی', message: `«${it.title}» برای همیشه حذف می‌شود.`, confirmLabel: 'حذف دائمی', tone: 'danger', onConfirm: () => purge(it.table, it.id) })}
              >
                حذف دائمی
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
