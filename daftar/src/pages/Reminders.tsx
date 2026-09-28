import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlarmClock, Bell, BellRing, Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useData, useSettings } from '@/store/data';
import { openForm, askConfirm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { faDigits } from '@/lib/digits';
import { formatJalali, relativeDay, formatDateTime } from '@/lib/dates';
import { REMINDER_ENTITY, REMINDER_REPEAT } from '@/domain/labels';
import { isReminderActive, reminderBucket, reminderDay, reminderTriggerAt, type ReminderBucket } from '@/domain/reminders';
import type { Reminder } from '@/db/types';
import { completeReminder, deleteReminder, dismissReminder, reactivateReminder, snoozeReminder } from '@/services/reminders';
import { updateSettings } from '@/services/settings';
import { openEntity } from '@/app/navigate';
import { useReminderGuard } from '@/hooks/useDerived';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge, PriorityBadge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/States';
import { Menu } from '@/components/ui/Menu';
import { PageHeader, Segmented } from '@/components/ui/Page';

const BUCKETS: { key: ReminderBucket; label: string }[] = [
  { key: 'overdue', label: 'گذشته' },
  { key: 'today', label: 'امروز' },
  { key: 'tomorrow', label: 'فردا' },
  { key: 'upcoming', label: 'آینده' },
];

export default function Reminders() {
  const today = useToday();
  const settings = useSettings();
  const reminders = useData((s) => s.reminders);
  const [tab, setTab] = useState<'active' | 'done'>('active');
  const linkOpen = useReminderGuard();
  // reminders of completed / paid / deleted items are hidden (they come back if the item is reopened or restored)
  const active = useMemo(() => reminders.filter((r) => isReminderActive(r) && linkOpen(r)).sort((a, b) => reminderTriggerAt(a).getTime() - reminderTriggerAt(b).getTime()), [reminders, linkOpen]);
  const done = useMemo(() => reminders.filter((r) => !r.deletedAt && r.status !== 'active').sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), [reminders]);
  const grouped = useMemo(() => {
    const g: Record<ReminderBucket, Reminder[]> = { overdue: [], today: [], tomorrow: [], upcoming: [] };
    for (const r of active) g[reminderBucket(r, today)].push(r);
    return g;
  }, [active, today]);
  const permission = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';

  async function enableSystem() {
    if (typeof Notification === 'undefined') return toast.error('مرورگر شما از اعلان سیستمی پشتیبانی نمی‌کند.');
    const p = await Notification.requestPermission();
    if (p === 'granted') {
      await updateSettings({ systemNotifications: true });
      toast.success('اعلان‌های سیستمی فعال شد');
    } else toast.error('اجازه نمایش اعلان داده نشد.');
  }

  return (
    <div>
      <PageHeader
        title="یادآوری‌ها"
        description="یادآوری‌های نسبی (چند روز قبل از موعد) و تاریخ‌دار"
        icon={<Bell />}
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'reminder' })}>
            یادآوری جدید
          </Button>
        }
      />
      {!(settings.systemNotifications && permission === 'granted') && permission !== 'unsupported' && (
        <Card className="mb-4 flex flex-wrap items-center gap-3 p-4">
          <BellRing className="size-5 text-warning" />
          <p className="flex-1 text-sm text-fg-muted">وقتی برنامه باز است، یادآوری‌ها به‌صورت اعلان داخل برنامه نمایش داده می‌شوند. می‌توانید اعلان سیستمی مرورگر را هم فعال کنید.</p>
          <Button size="sm" variant="soft" onClick={enableSystem} disabled={permission === 'denied'}>
            {permission === 'denied' ? 'اعلان در مرورگر مسدود است' : 'فعال‌سازی اعلان سیستمی'}
          </Button>
        </Card>
      )}
      <div className="mb-4">
        <Segmented
          label="وضعیت"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'active', label: 'فعال', count: active.length },
            { value: 'done', label: 'انجام‌شده / رد‌شده', count: done.length },
          ]}
        />
      </div>
      {tab === 'active' ? (
        active.length === 0 ? (
          <Card>
            <EmptyState icon={<Bell className="size-7" />} title="یادآوری فعالی ندارید" action={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'reminder' })}>ثبت یادآوری</Button>} />
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {BUCKETS.filter((b) => grouped[b.key].length).map((b) => (
              <Card key={b.key} className={b.key === 'overdue' ? 'border-danger/40' : undefined}>
                <CardHeader title={<span className={b.key === 'overdue' ? 'text-danger-ink' : undefined}>{b.label}</span>} description={`${faDigits(grouped[b.key].length)} یادآوری`} />
                <ul className="divide-y divide-line">
                  {grouped[b.key].map((r) => (
                    <ReminderRow key={r.id} r={r} today={today} />
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        )
      ) : (
        <Card>
          {done.length === 0 ? (
            <EmptyState compact title="موردی نیست" />
          ) : (
            <ul className="divide-y divide-line">
              {done.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-fg-muted line-through">{r.title}</div>
                    <div className="num text-xs text-fg-subtle">{r.status === 'done' ? `انجام شد ${formatDateTime(r.completedAt)}` : 'رد شد'}</div>
                  </div>
                  <Button size="sm" variant="ghost" icon={<RotateCcw className="size-4" />} onClick={() => reactivateReminder(r.id)}>
                    فعال‌سازی
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

function ReminderRow({ r, today }: { r: Reminder; today: string }) {
  const day = reminderDay(r);
  return (
    <li className="flex items-start gap-3 px-5 py-3">
      <div className="min-w-0 flex-1">
        <button type="button" onClick={() => (r.entityId && r.entityType !== 'generic' ? openEntity(r.entityType as never, r.entityId) : openForm({ type: 'reminder', id: r.id }))} className="text-start text-sm font-medium hover:text-primary-ink">
          {r.title}
        </button>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
          <span className="num">
            {formatJalali(day)} · {relativeDay(day, today)}
            {r.time && ` · ${faDigits(r.time)}`}
          </span>
          {r.entityType !== 'generic' && <Badge>{REMINDER_ENTITY[r.entityType]}</Badge>}
          {r.offsetDays != null && <Badge tone="info">{r.offsetDays === 0 ? 'روز موعد' : `${faDigits(r.offsetDays)} روز قبل از موعد`}</Badge>}
          {r.repeat !== 'none' && <Badge tone="violet">{REMINDER_REPEAT[r.repeat]}</Badge>}
          {r.snoozedUntil && <Badge tone="warning">تعویق‌شده</Badge>}
          {(r.priority === 'high' || r.priority === 'urgent') && <PriorityBadge priority={r.priority} />}
        </div>
        {r.notes && <p className="mt-1 text-xs text-fg-muted">{r.notes}</p>}
      </div>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="success" icon={<Check className="size-3.5" />} onClick={() => completeReminder(r.id).then(() => toast.success(r.repeat !== 'none' ? 'انجام شد؛ نوبت بعدی تنظیم شد' : 'انجام شد'))}>
          انجام
        </Button>
        <Menu
          items={[
            { label: 'تعویق یک ساعت', icon: <AlarmClock />, onSelect: () => snoozeReminder(r.id, 60).then(() => toast.success('یک ساعت به تعویق افتاد')) },
            { label: 'تعویق تا فردا', icon: <AlarmClock />, onSelect: () => snoozeReminder(r.id, 24 * 60).then(() => toast.success('به فردا موکول شد')) },
            { label: 'تعویق ۳ روز', icon: <AlarmClock />, onSelect: () => snoozeReminder(r.id, 3 * 24 * 60).then(() => toast.success('۳ روز به تعویق افتاد')) },
            { label: 'ویرایش', icon: <Pencil />, onSelect: () => openForm({ type: 'reminder', id: r.id }) },
            { label: 'رد کردن', icon: <X />, onSelect: () => dismissReminder(r.id) },
            'sep',
            { label: 'حذف', icon: <Trash2 />, danger: true, onSelect: () => askConfirm({ title: 'حذف یادآوری', message: `«${r.title}» به سطل بازیافت منتقل می‌شود.`, confirmLabel: 'حذف', tone: 'danger', onConfirm: () => deleteReminder(r.id) }) },
          ]}
        />
      </div>
    </li>
  );
}
