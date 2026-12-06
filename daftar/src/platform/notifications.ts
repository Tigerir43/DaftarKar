import type { PlannedNotification } from '@/domain/notificationPlan';
import { logger } from '@/lib/logger';
import { isAndroidApp } from './env';

export type NotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export interface PlatformNotifications {
  /**
   * True when the system itself delivers scheduled notifications while the app is closed (Android).
   * False in a browser / on the desktop, where reminders appear while the app is open.
   */
  readonly background: boolean;
  permission(): Promise<NotificationPermissionState>;
  /** Shows the system permission prompt when it can still be shown. */
  request(): Promise<NotificationPermissionState>;
  /** Makes the system's schedule match `plan` exactly: adds, replaces and cancels as needed. */
  sync(plan: PlannedNotification[]): Promise<void>;
  /** Called when the user opens the app by tapping a notification. Returns an unsubscribe function. */
  onOpen(handler: (target: PlannedNotification['target']) => void): () => void;
}

// ------------------------------------------------------------------ reconciliation (platform independent)

/** The minimum a platform must offer for scheduled notifications. */
export interface NotificationDriver {
  /** Removes the system alarm registered under each id. */
  cancel(ids: number[]): Promise<void>;
  /** Registers (or replaces) the system alarm for this notification's id. */
  schedule(n: PlannedNotification): Promise<void>;
}

/**
 * The app's own record of what it has asked the system to deliver: id → "time|title|body".
 * It is the source of truth for what may need cancelling. (The Android plugin's own list of pending
 * notifications cannot be used: in plugin 2.5.1 it fails as soon as anything is scheduled — checked on a device.)
 */
export interface SignatureStore {
  read(): Record<string, string>;
  write(value: Record<string, string>): void;
}

const signature = (n: PlannedNotification) => `${n.at}|${n.title}|${n.body}`;
const timeOf = (sig: string) => Number(sig.slice(0, sig.indexOf('|')));

/**
 * Brings the system schedule in line with the plan.
 *  - recorded, still ahead, but no longer planned (paid, done, deleted, postponed…) → cancelled, so nothing stale fires
 *  - recorded but already due → forgotten (it has been delivered; cancelling would pull it out of the notification shade)
 *  - planned and recorded with the same content → left alone
 *  - new or changed → scheduled under its stable id, which replaces any older version (no duplicates)
 *
 * `rescheduleAll` registers every planned notification again regardless of the record. The system drops
 * an app's alarms when the phone restarts or the app is force-stopped, so this is done on each app start.
 */
export async function reconcileNotifications(
  driver: NotificationDriver,
  plan: PlannedNotification[],
  store: SignatureStore,
  opts: { now?: number; rescheduleAll?: boolean } = {},
): Promise<{ scheduled: number; cancelled: number }> {
  const now = opts.now ?? Date.now();
  const known = store.read();
  const planned = new Set(plan.map((n) => n.id));

  const stale = Object.keys(known)
    .filter((id) => !planned.has(Number(id)) && timeOf(known[id]) > now)
    .map(Number);
  if (stale.length) await driver.cancel(stale);

  const next: Record<string, string> = {};
  let scheduled = 0;
  for (const n of plan) {
    const sig = signature(n);
    if (opts.rescheduleAll || known[n.id] !== sig) {
      await driver.schedule(n);
      scheduled++;
    }
    next[n.id] = sig;
    // recorded after each success: an interrupted pass never claims more than was really scheduled
    store.write({ ...known, ...next });
  }
  store.write(next);
  return { scheduled, cancelled: stale.length };
}

const SIGNATURES_KEY = 'daftar.notifications.scheduled';

const localSignatures: SignatureStore = {
  read() {
    try {
      return JSON.parse(localStorage.getItem(SIGNATURES_KEY) ?? '{}') as Record<string, string>;
    } catch {
      return {};
    }
  },
  write(value) {
    try {
      localStorage.setItem(SIGNATURES_KEY, JSON.stringify(value));
    } catch {
      /* without it every sync simply re-schedules — still correct */
    }
  },
};

// ------------------------------------------------------------------ browser / desktop

const web: PlatformNotifications = {
  background: false,
  async permission() {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission === 'default' ? 'prompt' : Notification.permission;
  },
  async request() {
    if (typeof Notification === 'undefined') return 'unsupported';
    const p = await Notification.requestPermission();
    return p === 'default' ? 'prompt' : p;
  },
  // a page cannot schedule ahead: ReminderWatcher announces reminders while the app is open
  async sync() {},
  onOpen: () => () => undefined,
};

// ------------------------------------------------------------------ Android

const CHANNEL_ID = 'daftar-reminders';
/** Monochrome status-bar icon shipped in the Android project (res/drawable). */
const SMALL_ICON = 'ic_stat_daftar';
const plugin = () => import('@tauri-apps/plugin-notification');
let channelReady: Promise<void> | null = null;
let syncedSinceStart = false;

/** Android 8+ shows the channel name in the system settings, where the user controls sound and importance. */
function ensureChannel() {
  channelReady ??= plugin()
    .then(async (p) => {
      const existing = await p.channels();
      if (existing.some((c) => c.id === CHANNEL_ID)) return;
      await p.createChannel({ id: CHANNEL_ID, name: 'یادآوری‌ها', description: 'سررسیدها، اقساط، پیگیری‌ها و یادآوری‌های دفتر کار', importance: p.Importance.High, visibility: p.Visibility.Private, vibration: true });
    })
    .catch((e) => {
      channelReady = null;
      logger.warn('ساخت کانال اعلان ممکن نشد', e);
    });
  return channelReady;
}

const androidDriver: NotificationDriver = {
  async cancel(ids) {
    await (await plugin()).cancel(ids);
  },
  async schedule(n) {
    const [p, { invoke }] = await Promise.all([plugin(), import('@tauri-apps/api/core')]);
    // Invoked directly (the plugin's own `sendNotification` is fire-and-forget) so a failure is reported.
    // The plugin's `batch` command is deliberately not used: it also writes the plugin's own record of the
    // notification, and in 2.5.1 that record is written empty, which then breaks the plugin's pending list.
    await invoke('plugin:notification|notify', {
      options: {
        id: n.id,
        channelId: CHANNEL_ID,
        title: n.title,
        body: n.body,
        icon: SMALL_ICON,
        autoCancel: true,
        extra: { targetType: n.target.type, targetId: n.target.id },
        // Without the exact-alarm permission (deliberately not requested) Android delivers this within a
        // few minutes of the time; `allowWhileIdle` lets it through while the phone is dozing.
        schedule: p.Schedule.at(new Date(n.at), false, true),
      },
    });
  },
};

const android: PlatformNotifications = {
  background: true,
  async permission() {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      // true = granted, false = refused, null = not asked yet
      const granted = await invoke<boolean | null>('plugin:notification|is_permission_granted');
      return granted ? 'granted' : granted === false ? 'denied' : 'prompt';
    } catch (e) {
      logger.warn('بررسی اجازه اعلان ممکن نشد', e);
      return 'unsupported';
    }
  },
  async request() {
    // Asking again when the permission is already granted never returns on Android (seen on a device
    // with plugin 2.5.1), so the current state is read first and the prompt is only requested when needed.
    const current = await this.permission();
    if (current === 'granted' || current === 'unsupported') return current;
    const asked = (await plugin()).requestPermission();
    // never leave the switch waiting forever if the system does not answer
    const answer = await Promise.race([asked, new Promise<null>((resolve) => setTimeout(() => resolve(null), 120_000))]);
    if (answer === null) return this.permission();
    return answer === 'granted' ? 'granted' : answer === 'denied' ? 'denied' : 'prompt';
  },
  async sync(plan) {
    if (plan.length) await ensureChannel();
    // first pass after the app starts: put every alarm back (a restart or force-stop removed them)
    const rescheduleAll = !syncedSinceStart;
    await reconcileNotifications(androidDriver, plan, localSignatures, { rescheduleAll });
    syncedSinceStart = true;
  },
  onOpen(handler) {
    let off: (() => void) | null = null;
    let cancelled = false;
    plugin()
      .then((p) =>
        p.onAction((n) => {
          const extra = (n.extra ?? {}) as { targetType?: string; targetId?: string };
          if (extra.targetType && extra.targetId) handler({ type: extra.targetType as PlannedNotification['target']['type'], id: extra.targetId });
        }),
      )
      .then((listener) => {
        if (cancelled) void listener.unregister();
        else off = () => void listener.unregister();
      })
      .catch((e) => logger.warn('ثبت شنونده اعلان ممکن نشد', e));
    return () => {
      cancelled = true;
      off?.();
    };
  },
};

export const notifications: PlatformNotifications = isAndroidApp ? android : web;
