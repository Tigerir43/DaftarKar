import { useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { getAppMode } from '@/db/db';
import { useSettings } from '@/store/data';
import { useSystemNotifications } from '@/hooks/useSystemNotifications';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

const DISMISSED_KEY = 'daftar.notifications.promptDismissed';

function wasDismissed() {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Android only: offers to turn on due-date notifications. The system permission prompt appears only after
 * the user taps the button, and "بعداً" hides the card for good (the setting stays reachable in تنظیمات).
 */
export function NotificationPrompt() {
  const settings = useSettings();
  const { background, enable } = useSystemNotifications();
  const [hidden, setHidden] = useState(wasDismissed);
  if (!background || settings.systemNotifications || hidden || getAppMode() !== 'real') return null;
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      /* the card simply comes back next time */
    }
    setHidden(true);
  };
  return (
    <Card className="flex flex-wrap items-center gap-3 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning-ink">
        <BellRing className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <div className="text-sm font-semibold">یادآوری سررسیدها روی گوشی</div>
        <p className="mt-0.5 text-xs leading-6 text-fg-muted">اقساط، مطالبات و بدهی‌ها، پیگیری مشتریان و موعد پروژه‌ها حتی وقتی برنامه بسته است به شما اعلام می‌شود.</p>
      </div>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="primary" onClick={() => void enable()}>
          فعال‌سازی
        </Button>
        <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} onClick={dismiss}>
          بعداً
        </Button>
      </div>
    </Card>
  );
}
