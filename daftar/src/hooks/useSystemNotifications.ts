import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { notifications, type NotificationPermissionState } from '@/platform/notifications';
import { updateSettings } from '@/services/settings';
import { toUserMessage } from '@/lib/errors';

/**
 * Permission state for system notifications plus the one way to switch them on, shared by the settings
 * page, the reminders page and the dashboard prompt. The permission is only requested from a button the
 * user pressed, never on launch.
 */
export function useSystemNotifications() {
  const [permission, setPermission] = useState<NotificationPermissionState>('prompt');
  useEffect(() => {
    let alive = true;
    const read = () => notifications.permission().then((p) => alive && setPermission(p));
    void read();
    // the user may change the permission in the system settings and come back
    const onVisible = () => document.visibilityState === 'visible' && void read();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const enable = useCallback(async (): Promise<boolean> => {
    try {
      const p = await notifications.request();
      setPermission(p);
      if (p !== 'granted') {
        toast.error(
          p === 'unsupported'
            ? 'این دستگاه از اعلان سیستمی پشتیبانی نمی‌کند.'
            : notifications.background
              ? 'اجازه اعلان داده نشد. از تنظیمات اندروید ← برنامه‌ها ← دفتر کار ← اعلان‌ها می‌توانید آن را روشن کنید.'
              : 'اجازه نمایش اعلان داده نشد.',
        );
        return false;
      }
      await updateSettings({ systemNotifications: true });
      toast.success('اعلان‌های سیستمی فعال شد');
      return true;
    } catch (e) {
      toast.error(toUserMessage(e, 'فعال‌سازی اعلان ممکن نشد.'));
      return false;
    }
  }, []);

  return { permission, enable, background: notifications.background };
}
