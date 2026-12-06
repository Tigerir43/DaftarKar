import {
  Bell,
  Bot,
  CalendarDays,
  ChartColumn,
  FolderKanban,
  Info,
  LayoutDashboard,
  Lightbulb,
  Megaphone,
  NotebookPen,
  PhoneCall,
  Rocket,
  Settings,
  SquareCheckBig,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  badgeKey?: 'tasks' | 'followups' | 'reminders' | 'growth';
}

export const NAV_GROUPS: { title: string | null; items: NavItem[] }[] = [
  { title: null, items: [{ to: '/dashboard', label: 'داشبورد', icon: LayoutDashboard }] },
  { title: 'مالی', items: [{ to: '/finance', label: 'امور مالی', icon: Wallet }] },
  {
    title: 'مشتریان',
    items: [
      { to: '/customers', label: 'مشتریان', icon: Users },
      { to: '/leads', label: 'سرنخ‌ها', icon: UserPlus },
      { to: '/follow-ups', label: 'پیگیری‌ها', icon: PhoneCall, badgeKey: 'followups' },
    ],
  },
  {
    title: 'کارها',
    items: [
      { to: '/projects', label: 'پروژه‌ها', icon: FolderKanban },
      { to: '/tasks', label: 'تسک‌ها', icon: SquareCheckBig, badgeKey: 'tasks' },
      { to: '/calendar', label: 'تقویم', icon: CalendarDays },
      { to: '/reminders', label: 'یادآوری‌ها', icon: Bell, badgeKey: 'reminders' },
    ],
  },
  {
    title: 'رشد',
    items: [
      { to: '/growth', label: 'رشد کسب‌وکار', icon: Rocket, badgeKey: 'growth' },
      { to: '/advertising', label: 'تبلیغات', icon: Megaphone },
      { to: '/ideas', label: 'ایده‌ها', icon: Lightbulb },
    ],
  },
  {
    title: 'منابع',
    items: [
      { to: '/ai-tools', label: 'ابزارهای هوش مصنوعی', icon: Bot },
      { to: '/notes', label: 'یادداشت‌ها', icon: NotebookPen },
    ],
  },
  {
    title: 'تحلیل',
    items: [
      { to: '/reports', label: 'گزارش‌ها', icon: ChartColumn },
      { to: '/settings', label: 'تنظیمات', icon: Settings },
      { to: '/about', label: 'درباره ما', icon: Info },
    ],
  },
];

export const ALL_NAV = NAV_GROUPS.flatMap((g) => g.items);
