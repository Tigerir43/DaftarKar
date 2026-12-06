import { Suspense, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import * as Dialog from '@radix-ui/react-dialog';
import { Bell, FlaskConical, LayoutDashboard, Menu, Moon, MoreHorizontal, Plus, Search, Sun, Users, Wallet, X, FolderKanban } from 'lucide-react';
import { cn } from '@/lib/cn';
import { faDigits } from '@/lib/digits';
import { formatJalali } from '@/lib/dates';
import { useUI } from '@/store/ui';
import { useSettings } from '@/store/data';
import { getAppMode } from '@/db/db';
import { useNavBadges, useAttention } from '@/hooks/useDerived';
import { useToday } from '@/hooks/useToday';
import { updateSettings } from '@/services/settings';
import { IconButton } from '@/components/ui/Button';
import { ErrorBoundary, LoadingState } from '@/components/ui/States';
import { NAV_GROUPS } from './nav';
import { switchMode } from '@/app/mode';
import { FormHost } from '@/components/forms/FormHost';
import { ConfirmHost, NotificationsPanel, QuickAddDialog, ReminderWatcher, SearchDialog, Shortcuts } from './Overlays';
import { NativeBridge } from '@/app/NativeBridge';

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <NavLink to="/dashboard" className="flex items-center gap-2.5 px-2">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-lg font-black text-white shadow-sm">د</span>
      <span>
        <span className="block text-[0.95rem] font-bold leading-tight">دفتر کار</span>
        <span className={cn('block text-[0.7rem] text-fg-subtle', compact && 'max-sm:hidden')}>مدیریت کسب‌وکار شخصی</span>
      </span>
    </NavLink>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const badges = useNavBadges();
  return (
    <nav aria-label="منوی اصلی" className="space-y-4">
      {NAV_GROUPS.map((g, gi) => (
        <div key={gi}>
          {g.title && <div className="mb-1 px-3 text-[0.7rem] font-semibold tracking-wide text-fg-subtle">{g.title}</div>}
          <ul className="space-y-0.5">
            {g.items.map((item) => {
              const count = item.badgeKey ? badges[item.badgeKey] : 0;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                        isActive ? 'bg-primary-soft text-primary-ink' : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
                      )
                    }
                  >
                    <item.icon className="size-[1.1rem] shrink-0" aria-hidden />
                    <span className="flex-1 truncate">{item.label}</span>
                    {count > 0 && (
                      <span className="num min-w-5 rounded-full bg-danger px-1.5 text-center text-[0.7rem] leading-5 font-semibold text-white dark:text-bg" aria-label={`${faDigits(count)} مورد نیازمند توجه`}>
                        {faDigits(count)}
                      </span>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function ThemeToggle() {
  const settings = useSettings();
  const isDark = document.documentElement.classList.contains('dark');
  return (
    <IconButton label={isDark ? 'حالت روشن' : 'حالت تاریک'} onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })} data-theme-mode={settings.theme}>
      {isDark ? <Sun className="size-[1.15rem]" /> : <Moon className="size-[1.15rem]" />}
    </IconButton>
  );
}

function Topbar() {
  const ui = useUI();
  const today = useToday();
  const unread = useAttention().length;
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg pt-[env(safe-area-inset-top)] lg:bg-bg/85 lg:backdrop-blur-md">
      <div className="flex h-16 items-center gap-2 px-4 lg:px-8">
        <IconButton label="منو" className="lg:hidden" onClick={() => ui.setMobileNavOpen(true)}>
          <Menu className="size-5" />
        </IconButton>
        <div className="lg:hidden">
          <Brand compact />
        </div>
        <button
          type="button"
          onClick={() => ui.setSearchOpen(true)}
          className="ms-auto hidden h-10 w-full max-w-md items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm text-fg-subtle shadow-card hover:border-line-strong md:flex lg:ms-0"
        >
          <Search className="size-4" aria-hidden />
          <span className="flex-1 text-start">جستجو در مشتریان، پروژه‌ها، تراکنش‌ها…</span>
          <kbd className="rounded-md border border-line bg-surface-2 px-1.5 font-sans text-[0.7rem]">Ctrl K</kbd>
        </button>
        <div className="ms-auto flex items-center gap-1">
          <span className="me-2 hidden text-sm text-fg-subtle xl:inline">{formatJalali(today, { weekday: true })}</span>
          <IconButton label="جستجو" className="md:hidden" onClick={() => ui.setSearchOpen(true)}>
            <Search className="size-[1.15rem]" />
          </IconButton>
          <ThemeToggle />
          <div className="relative">
            <IconButton label="اعلان‌ها" onClick={() => ui.setNotificationsOpen(true)}>
              <Bell className="size-[1.15rem]" />
            </IconButton>
            {unread > 0 && <span className="pointer-events-none absolute top-1.5 right-1.5 size-2.5 rounded-full bg-danger ring-2 ring-bg" aria-hidden />}
          </div>
          <button
            type="button"
            onClick={() => ui.setQuickAddOpen(true)}
            className="ms-1 hidden h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-on-primary shadow-sm hover:bg-primary-hover sm:flex"
          >
            <Plus className="size-4" aria-hidden />
            ثبت سریع
            <kbd className="rounded bg-white/20 px-1 font-sans text-[0.7rem]">N</kbd>
          </button>
        </div>
      </div>
    </header>
  );
}

/** The four places a phone user opens most; everything else is one tap away under «بیشتر». */
const BOTTOM = [
  { to: '/dashboard', label: 'داشبورد', icon: LayoutDashboard, also: [] as string[] },
  { to: '/finance', label: 'مالی', icon: Wallet, also: [] },
  { to: '/customers', label: 'مشتریان', icon: Users, also: ['/leads', '/follow-ups'] },
  { to: '/projects', label: 'پروژه‌ها', icon: FolderKanban, also: [] },
];

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

function BottomNav() {
  const setMobileNavOpen = useUI((s) => s.setMobileNavOpen);
  const { pathname } = useLocation();
  const badges = useNavBadges();
  const current = BOTTOM.find((b) => [b.to, ...b.also].some((base) => under(pathname, base)));
  // sections that live under «بیشتر» and are waiting for the user (the customers tab shows its own follow-ups)
  const moreCount = badges.tasks + badges.reminders + badges.growth;
  const item = 'relative flex h-16 w-full flex-col items-center justify-center gap-1 text-[0.7rem] font-medium';
  const dot = <span className="absolute top-2.5 left-1/2 ms-2.5 size-2 rounded-full bg-danger ring-2 ring-surface" aria-hidden />;
  return (
    <nav aria-label="منوی پایین" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid grid-cols-5">
        {BOTTOM.map((b) => (
          <li key={b.to}>
            <Link to={b.to} aria-current={current === b ? 'page' : undefined} className={cn(item, current === b ? 'text-primary-ink' : 'text-fg-subtle')}>
              <b.icon className="size-5" aria-hidden />
              <span>{b.label}</span>
              {b.to === '/customers' && badges.followups > 0 && dot}
            </Link>
          </li>
        ))}
        <li>
          <button type="button" onClick={() => setMobileNavOpen(true)} className={cn(item, current ? 'text-fg-subtle' : 'text-primary-ink')}>
            <MoreHorizontal className="size-5" aria-hidden />
            <span>بیشتر</span>
            {moreCount > 0 && dot}
            {moreCount > 0 && <span className="sr-only">{faDigits(moreCount)} مورد نیازمند توجه</span>}
          </button>
        </li>
      </ul>
    </nav>
  );
}

function MobileDrawer() {
  const open = useUI((s) => s.mobileNavOpen);
  const setOpen = useUI((s) => s.setMobileNavOpen);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/40 animate-fade lg:hidden" />
        <Dialog.Content dir="rtl" className="fixed inset-y-0 right-0 z-50 flex w-[82vw] max-w-xs flex-col bg-surface shadow-pop animate-fade lg:hidden">
          <Dialog.Title className="sr-only">منوی برنامه</Dialog.Title>
          <Dialog.Description className="sr-only">دسترسی به همه بخش‌ها</Dialog.Description>
          <div className="flex items-center justify-between border-b border-line p-4">
            <Brand />
            <Dialog.Close className="grid size-9 place-items-center rounded-lg text-fg-subtle hover:bg-surface-2" aria-label="بستن منو">
              <X className="size-5" />
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            <NavList onNavigate={() => setOpen(false)} />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DemoBanner() {
  if (getAppMode() !== 'demo') return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-violet-soft px-4 py-2 text-center text-xs text-violet-ink sm:text-sm">
      <FlaskConical className="size-4" aria-hidden />
      <span>شما در <b>نسخه نمایشی</b> هستید؛ این داده‌ها نمونه‌اند و از داده‌های واقعی شما کاملاً جدا نگه داشته می‌شوند.</span>
      <button type="button" className="font-semibold underline underline-offset-4" onClick={() => switchMode('real')}>
        بازگشت به داده‌های واقعی
      </button>
    </div>
  );
}

export function AppShell() {
  const location = useLocation();
  const setQuickAddOpen = useUI((s) => s.setQuickAddOpen);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);
  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:right-2 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-on-primary">
        پرش به محتوای اصلی
      </a>
      <aside className="fixed inset-y-0 right-0 z-40 hidden w-64 flex-col border-l border-line bg-surface lg:flex">
        <div className="flex h-16 items-center border-b border-line px-3">
          <Brand />
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <NavList />
        </div>
      </aside>
      <div className="lg:pr-64">
        <DemoBanner />
        <Topbar />
        <main id="main" className="mx-auto max-w-[1400px] px-4 pt-5 pb-28 lg:px-8 lg:pt-7 lg:pb-12">
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<LoadingState />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <BottomNav />
      <MobileDrawer />
      <Shortcuts />
      <NativeBridge />
      <ReminderWatcher />
      <QuickAddDialog />
      <SearchDialog />
      <NotificationsPanel />
      <FormHost />
      <ConfirmHost />
      <button
        type="button"
        onClick={() => setQuickAddOpen(true)}
        aria-label="ثبت سریع"
        className="fixed bottom-20 left-4 z-30 grid size-14 place-items-center rounded-2xl bg-primary text-on-primary shadow-pop active:scale-95 lg:hidden"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        <Plus className="size-6" />
      </button>
    </div>
  );
}
