import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import * as Dialog from '@radix-ui/react-dialog';
import { toast } from 'sonner';
import {
  ArrowLeftRight,
  Bell,
  BellRing,
  Bot,
  CheckCheck,
  FolderKanban,
  HandCoins,
  Lightbulb,
  NotebookPen,
  PhoneCall,
  Search,
  SquareCheckBig,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { cn } from '@/lib/cn';
import { faDigits } from '@/lib/digits';
import { useUI, openForm } from '@/store/ui';
import { useData, useSettings } from '@/store/data';
import { getDb } from '@/db/db';
import { globalSearch, SEARCH_GROUP_LABEL, type SearchGroup, type SearchResult } from '@/domain/search';
import { ATTENTION_LABEL, type AttentionItem } from '@/domain/attention';
import { isReminderActive, reminderTriggerAt } from '@/domain/reminders';
import { useAttention, useReminderGuard } from '@/hooks/useDerived';
import { registerNavigate, openEntity } from '@/app/navigate';
import { markReminderNotified, completeReminder, snoozeReminder } from '@/services/reminders';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';
import { TONE_DOT } from '@/components/ui/Badge';
import { toUserMessage } from '@/lib/errors';
import { notifications } from '@/platform/notifications';
import type { FormRequest } from '@/components/forms/types';

// ============================================================ confirm

export function ConfirmHost() {
  const confirm = useUI((s) => s.confirm);
  const closeConfirm = useUI((s) => s.closeConfirm);
  const [busy, setBusy] = useState(false);
  if (!confirm) return null;
  return (
    <Modal
      open
      onOpenChange={(o) => !o && !busy && closeConfirm()}
      title={confirm.title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={closeConfirm} disabled={busy} data-autofocus>
            انصراف
          </Button>
          <Button
            variant={confirm.tone === 'danger' ? 'danger' : 'primary'}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await confirm.onConfirm();
                closeConfirm();
              } catch (e) {
                toast.error(toUserMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirm.confirmLabel ?? 'تأیید'}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-7 text-fg-muted">{confirm.message}</p>
    </Modal>
  );
}

// ============================================================ quick add

const QUICK: { label: string; hint: string; icon: typeof Users; req: FormRequest; tone: string; key?: string }[] = [
  { label: 'درآمد', hint: 'ثبت دریافتی', icon: TrendingUp, req: { type: 'transaction', txType: 'income' }, tone: 'bg-success-soft text-success-ink', key: 'I' },
  { label: 'هزینه', hint: 'ثبت پرداختی', icon: TrendingDown, req: { type: 'transaction', txType: 'expense' }, tone: 'bg-danger-soft text-danger-ink', key: 'E' },
  { label: 'انتقال', hint: 'بین حساب‌ها', icon: ArrowLeftRight, req: { type: 'transaction', txType: 'transfer' }, tone: 'bg-info-soft text-info-ink' },
  { label: 'تسک', hint: 'کار جدید', icon: SquareCheckBig, req: { type: 'task' }, tone: 'bg-primary-soft text-primary-ink', key: 'T' },
  { label: 'مشتری', hint: 'مشتری جدید', icon: Users, req: { type: 'customer' }, tone: 'bg-violet-soft text-violet-ink' },
  { label: 'سرنخ', hint: 'تماس جدید', icon: UserPlus, req: { type: 'lead' }, tone: 'bg-orange-soft text-orange-ink', key: 'L' },
  { label: 'پروژه', hint: 'پروژه جدید', icon: FolderKanban, req: { type: 'project' }, tone: 'bg-primary-soft text-primary-ink', key: 'P' },
  { label: 'پیگیری', hint: 'زمان تماس بعدی', icon: PhoneCall, req: { type: 'follow_up' }, tone: 'bg-warning-soft text-warning-ink' },
  { label: 'یادآوری', hint: 'فراموش نکنید', icon: BellRing, req: { type: 'reminder' }, tone: 'bg-warning-soft text-warning-ink', key: 'R' },
  { label: 'طلب / بدهی', hint: 'مطالبات و بدهی‌ها', icon: HandCoins, req: { type: 'obligation' }, tone: 'bg-info-soft text-info-ink' },
  { label: 'ایده', hint: 'فقط یک عنوان', icon: Lightbulb, req: { type: 'idea' }, tone: 'bg-warning-soft text-warning-ink' },
  { label: 'یادداشت', hint: 'یادداشت سریع', icon: NotebookPen, req: { type: 'note' }, tone: 'bg-neutral-soft text-neutral-ink' },
  { label: 'ابزار هوش مصنوعی', hint: 'نام و آدرس', icon: Bot, req: { type: 'ai_tool' }, tone: 'bg-violet-soft text-violet-ink' },
];

export function QuickAddDialog() {
  const open = useUI((s) => s.quickAddOpen);
  const setOpen = useUI((s) => s.setQuickAddOpen);
  return (
    <Modal open={open} onOpenChange={setOpen} title="ثبت سریع" description="چه چیزی می‌خواهید ثبت کنید؟" size="lg">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
        {QUICK.map((q, i) => (
          <button
            key={q.label}
            type="button"
            data-autofocus={i === 0 ? true : undefined}
            onClick={() => openForm(q.req)}
            className="group flex flex-col items-start gap-2 rounded-2xl border border-line p-3 text-start transition-colors hover:border-primary/40 hover:bg-surface-2"
          >
            <span className={cn('grid size-10 place-items-center rounded-xl', q.tone)}>
              <q.icon className="size-5" aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-semibold">{q.label}</span>
              <span className="block text-xs text-fg-subtle">{q.hint}</span>
            </span>
            {q.key && <kbd className="ms-auto -mt-1 rounded border border-line px-1 font-sans text-[0.65rem] text-fg-subtle">{q.key}</kbd>}
          </button>
        ))}
      </div>
    </Modal>
  );
}

// ============================================================ global search

const GROUP_ORDER: SearchGroup[] = ['customers', 'leads', 'projects', 'tasks', 'transactions', 'ideas', 'ai_tools', 'notes', 'reminders'];

export function SearchDialog() {
  const open = useUI((s) => s.searchOpen);
  const setOpen = useUI((s) => s.setSearchOpen);
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [active, setActive] = useState(0);
  const data = useData(
    useShallow((s) => ({
      customers: s.customers,
      leads: s.leads,
      projects: s.projects,
      tasks: s.tasks,
      transactions: s.transactions,
      ideas: s.ideas,
      ai_tools: s.ai_tools,
      notes: s.notes,
      reminders: s.reminders,
      categories: s.categories,
      accounts: s.accounts,
    })),
  );
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 120);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    if (!open) {
      setQ('');
      setDebounced('');
    }
  }, [open]);
  const results = useMemo(() => globalSearch(data, debounced), [data, debounced]);
  const flat: SearchResult[] = useMemo(() => GROUP_ORDER.flatMap((g) => results[g]), [results]);
  useEffect(() => setActive(0), [debounced]);
  function choose(r: SearchResult) {
    setOpen(false);
    openEntity(r.group, r.id);
  }
  let index = -1;
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] animate-fade" />
        <Dialog.Content dir="rtl" className="fixed inset-x-3 top-[8vh] z-50 mx-auto flex max-h-[80vh] max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-pop animate-pop">
          <Dialog.Title className="sr-only">جستجوی سراسری</Dialog.Title>
          <Dialog.Description className="sr-only">جستجو در همه بخش‌های برنامه</Dialog.Description>
          <div className="flex items-center gap-2 border-b border-line px-4">
            <Search className="size-5 text-fg-subtle" aria-hidden />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActive((a) => Math.min(flat.length - 1, a + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActive((a) => Math.max(0, a - 1));
                } else if (e.key === 'Enter' && flat[active]) {
                  e.preventDefault();
                  choose(flat[active]);
                }
              }}
              placeholder="نام مشتری، پروژه، تسک، مبلغ، یادداشت…"
              aria-label="عبارت جستجو"
              className="h-14 flex-1 bg-transparent text-base outline-none"
            />
            <Dialog.Close className="rounded-md border border-line px-1.5 py-0.5 text-xs text-fg-subtle" aria-label="بستن">
              Esc
            </Dialog.Close>
          </div>
          <div className="overflow-y-auto p-2" role="listbox" aria-label="نتایج جستجو">
            {!debounced.trim() ? (
              <p className="px-3 py-8 text-center text-sm text-fg-subtle">برای جستجو تایپ کنید. نتایج بر اساس نوع گروه‌بندی می‌شوند.</p>
            ) : flat.length === 0 ? (
              <EmptyState compact title="نتیجه‌ای پیدا نشد" description={`برای «${debounced}» موردی وجود ندارد.`} />
            ) : (
              GROUP_ORDER.filter((g) => results[g].length).map((g) => (
                <div key={g} className="mb-2">
                  <div className="px-3 py-1.5 text-xs font-semibold text-fg-subtle">{SEARCH_GROUP_LABEL[g]}</div>
                  {results[g].map((r) => {
                    index++;
                    const i = index;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        role="option"
                        aria-selected={i === active}
                        onMouseEnter={() => setActive(i)}
                        onClick={() => choose(r)}
                        className={cn('flex w-full flex-col items-start rounded-xl px-3 py-2 text-start', i === active && 'bg-surface-2')}
                      >
                        <span className="text-sm font-medium">{r.title}</span>
                        {r.subtitle && <span className="num line-clamp-1 text-xs text-fg-subtle">{faDigits(r.subtitle)}</span>}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// ============================================================ notifications

async function markRead(keys: string[]) {
  const at = new Date().toISOString();
  await getDb().notification_state.bulkPut(keys.map((key) => ({ key, readAt: at })));
}

export function NotificationsPanel() {
  const open = useUI((s) => s.notificationsOpen);
  const setOpen = useUI((s) => s.setNotificationsOpen);
  const items = useAttention();
  const readState = useData((s) => s.notification_state);
  const read = useMemo(() => new Set(readState.map((r) => r.key)), [readState]);
  const [tab, setTab] = useState<'unread' | 'all'>('unread');
  const unread = items.filter((i) => !read.has(i.key));
  const list = tab === 'unread' ? unread : items;
  function openItem(i: AttentionItem) {
    markRead([i.key]);
    setOpen(false);
    openEntity(i.target.type, i.target.id);
  }
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/30 animate-fade" />
        <Dialog.Content dir="rtl" className="fixed inset-y-0 left-0 z-50 flex w-full max-w-md flex-col bg-surface shadow-pop animate-fade">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <Dialog.Title className="text-base font-semibold">مرکز اعلان‌ها</Dialog.Title>
              <Dialog.Description className="text-xs text-fg-subtle">{faDigits(unread.length)} اعلان خوانده‌نشده</Dialog.Description>
            </div>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" icon={<CheckCheck className="size-4" />} disabled={!unread.length} onClick={() => markRead(unread.map((i) => i.key))}>
                همه خوانده شد
              </Button>
              <Dialog.Close className="grid size-8 place-items-center rounded-lg text-fg-subtle hover:bg-surface-2" aria-label="بستن">
                <X className="size-4" />
              </Dialog.Close>
            </div>
          </div>
          <div className="flex gap-1 border-b border-line px-4 py-2">
            {(['unread', 'all'] as const).map((t) => (
              <button key={t} type="button" onClick={() => setTab(t)} className={cn('rounded-lg px-3 py-1.5 text-sm', tab === t ? 'bg-primary-soft font-medium text-primary-ink' : 'text-fg-muted hover:bg-surface-2')}>
                {t === 'unread' ? 'خوانده‌نشده' : 'همه'}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto">
            {list.length === 0 ? (
              <EmptyState icon={<Bell className="size-7" />} title={tab === 'unread' ? 'اعلان تازه‌ای ندارید' : 'چیزی نیازمند توجه نیست'} description="همه‌چیز مرتب است 👌" />
            ) : (
              <ul className="divide-y divide-line">
                {list.map((i) => (
                  <li key={i.key} className={cn('flex items-start gap-3 px-5 py-3', !read.has(i.key) && 'bg-primary-soft/40')}>
                    <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', TONE_DOT[i.severity === 'overdue' ? 'danger' : i.severity === 'today' ? 'warning' : 'info'])} aria-hidden />
                    <button type="button" onClick={() => openItem(i)} className="min-w-0 flex-1 text-start">
                      <span className="block text-xs text-fg-subtle">{ATTENTION_LABEL[i.category]}</span>
                      <span className="block text-sm font-medium">{i.title}</span>
                      <span className={cn('num block text-xs', i.severity === 'overdue' ? 'text-danger-ink' : 'text-fg-subtle')}>{i.reason}</span>
                    </button>
                    {!read.has(i.key) && (
                      <button type="button" onClick={() => markRead([i.key])} className="shrink-0 rounded-md px-1.5 py-0.5 text-xs text-fg-subtle hover:bg-surface-2" aria-label="علامت خوانده‌شده">
                        خواندم
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// ============================================================ background behaviours

/** Fires in-app toasts (and optional system notifications) when a reminder's time arrives. */
/** Reminders older than this are marked as seen without a pop-up (they stay listed in the notification center). */
const STALE_POPUP_MS = 12 * 60 * 60 * 1000;
/** ids already announced in this session — prevents duplicate toasts before the DB write lands (StrictMode, fast intervals). */
const announced = new Set<string>();

export function ReminderWatcher() {
  const reminders = useData((s) => s.reminders);
  const settings = useSettings();
  const linkOpen = useReminderGuard();
  const ref = useRef({ reminders, linkOpen });
  ref.current = { reminders, linkOpen };
  useEffect(() => {
    function check() {
      const now = Date.now();
      for (const r of ref.current.reminders) {
        if (!isReminderActive(r) || r.notifiedAt) continue;
        // reminders of completed / paid / deleted items never pop up
        if (!ref.current.linkOpen(r)) continue;
        const at = reminderTriggerAt(r).getTime();
        // keyed by trigger time so a snoozed / rescheduled reminder announces again
        const key = `${r.id}@${at}`;
        if (at > now || announced.has(key)) continue;
        announced.add(key);
        markReminderNotified(r.id).catch(() => undefined);
        if (now - at > STALE_POPUP_MS) continue;
        toast(r.title, {
          description: r.notes || 'یادآوری',
          duration: 12000,
          icon: <BellRing className="size-4" />,
          action: { label: 'انجام شد', onClick: () => completeReminder(r.id) },
          cancel: { label: 'یک ساعت بعد', onClick: () => snoozeReminder(r.id, 60) },
        });
        // on Android the system already delivers this reminder (scheduled ahead, see NativeBridge)
        if (!notifications.background && settings.systemNotifications && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(r.title, { body: r.notes || 'یادآوری دفتر کار', lang: 'fa', dir: 'rtl', tag: r.id });
          } catch {
            /* some platforms only allow notifications from a service worker */
          }
        }
      }
    }
    check();
    const t = setInterval(check, 30_000);
    return () => clearInterval(t);
  }, [settings.systemNotifications]);
  return null;
}

/** Keyboard shortcuts: "/" or Ctrl/Cmd+K search, N quick add, T task, P project, I income, E expense, L lead, R reminder. */
export function Shortcuts() {
  const navigate = useNavigate();
  useEffect(() => registerNavigate((to) => navigate(to)), [navigate]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const ui = useUI.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        ui.setSearchOpen(true);
        return;
      }
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (ui.forms.length || ui.searchOpen || ui.quickAddOpen || ui.confirm || document.querySelector('[role="dialog"]')) return;
      const k = e.key.toLowerCase();
      const map: Record<string, () => void> = {
        '/': () => ui.setSearchOpen(true),
        n: () => ui.setQuickAddOpen(true),
        t: () => openForm({ type: 'task' }),
        p: () => openForm({ type: 'project' }),
        i: () => openForm({ type: 'transaction', txType: 'income' }),
        e: () => openForm({ type: 'transaction', txType: 'expense' }),
        l: () => openForm({ type: 'lead' }),
        r: () => openForm({ type: 'reminder' }),
      };
      // Persian keyboard layout equivalents of the same physical keys
      const fa: Record<string, string> = { د: 'n', ف: 't', ح: 'p', ه: 'i', ث: 'e', م: 'l', ق: 'r' };
      const action = map[k] ?? map[fa[e.key] ?? ''];
      if (action) {
        e.preventDefault();
        action();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return null;
}

export function reportError(e: unknown) {
  toast.error(toUserMessage(e));
}
