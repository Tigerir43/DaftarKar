import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { getAppMode } from '@/db/db';
import { planNotifications } from '@/domain/notificationPlan';
import { useAttentionInput } from '@/hooks/useDerived';
import { logger } from '@/lib/logger';
import { notifications } from '@/platform/notifications';
import { exitApp, keepFocusedFieldVisible, onSystemBack, openExternalLinksInSystem } from '@/platform/lifecycle';
import { closeTopLayerInDom, createBackHandler, HOME_PATH } from './back';
import { openEntity } from './navigate';

/**
 * Keeps the notifications scheduled by the system in step with the database: on launch, after every data
 * change, and whenever the app returns to the foreground. Only does work where the system delivers
 * notifications in the background (Android); elsewhere ReminderWatcher covers reminders while the app is open.
 */
function NotificationSync() {
  const input = useAttentionInput();
  useEffect(() => {
    if (!notifications.background) return;
    let alive = true;
    const run = async () => {
      try {
        // sample data must never ring on the user's phone; a refused or switched-off permission schedules nothing
        const enabled = input.settings.systemNotifications && getAppMode() === 'real' && (await notifications.permission()) === 'granted';
        if (alive) await notifications.sync(enabled ? planNotifications(input) : []);
      } catch (e) {
        logger.warn('هماهنگ‌سازی اعلان‌ها ناموفق بود', e);
      }
    };
    // several writes of one action (e.g. paying an instalment) settle into a single pass
    const timer = setTimeout(run, 600);
    const onVisible = () => document.visibilityState === 'visible' && void run();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [input]);
  useEffect(() => notifications.onOpen((target) => openEntity(target.type, target.id)), []);
  return null;
}

function SystemBack() {
  const navigate = useNavigate();
  useEffect(
    () =>
      onSystemBack(
        createBackHandler({
          closeTopLayer: () => closeTopLayerInDom(),
          // react-router numbers its history entries; 0 is the screen the app opened on
          historyDepth: () => (window.history.state as { idx?: number } | null)?.idx ?? 0,
          goBack: () => navigate(-1),
          path: () => window.location.pathname,
          goHome: () => navigate(HOME_PATH, { replace: true }),
          announceExit: () => toast('برای خروج، دوباره «بازگشت» را بزنید', { duration: 2000 }),
          exit: () => void exitApp(),
          now: () => Date.now(),
        }),
      ),
    [navigate],
  );
  return null;
}

function KeyboardSafety() {
  useEffect(() => keepFocusedFieldVisible(), []);
  return null;
}

/** Call, WhatsApp, e-mail and web links open in the system's own apps. */
function ExternalLinks() {
  useEffect(() => openExternalLinksInSystem(() => toast.error('برنامه‌ای برای باز کردن این پیوند روی گوشی پیدا نشد.')), []);
  return null;
}

/** Behaviours that connect the app to the device it runs on. Rendered once inside the app shell. */
export function NativeBridge() {
  return (
    <>
      <NotificationSync />
      <SystemBack />
      <KeyboardSafety />
      <ExternalLinks />
    </>
  );
}
