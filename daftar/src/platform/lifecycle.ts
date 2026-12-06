import { logger } from '@/lib/logger';
import { isAndroidApp } from './env';

/** Object the Android activity injects into the page (see MainActivity.kt). Absent everywhere else. */
interface AndroidBridge {
  setDarkTheme(dark: boolean): void;
  /** Opens a tel:, mailto: or http(s): address in the matching system app. False when nothing can open it. */
  openExternal(url: string): boolean;
}

const bridge = () => (window as unknown as { DaftarAndroid?: AndroidBridge }).DaftarAndroid;

/** Keeps the Android status / navigation bars in the colours of the theme chosen inside the app. */
export function syncSystemBars(dark: boolean) {
  try {
    bridge()?.setDarkTheme(dark);
  } catch (e) {
    logger.warn('هماهنگی رنگ نوارهای سیستم ممکن نشد', e);
  }
}

/**
 * Takes over the Android back button / gesture. `handler` decides what "back" means.
 * Returns an unsubscribe function; does nothing outside the Android app.
 */
export function onSystemBack(handler: () => void): () => void {
  if (!isAndroidApp) return () => undefined;
  let off: (() => void) | null = null;
  let cancelled = false;
  import('@tauri-apps/api/app')
    .then((app) => app.onBackButtonPress(() => handler()))
    .then((listener) => {
      if (cancelled) void listener.unregister();
      else off = () => void listener.unregister();
    })
    .catch((e) => logger.warn('ثبت دکمه بازگشت ممکن نشد', e));
  return () => {
    cancelled = true;
    off?.();
  };
}

/** Leaves the app (Android: finishes the activity; the data is already on disk). */
export async function exitApp() {
  if (!isAndroidApp) return;
  const { exit } = await import('@tauri-apps/api/app');
  await exit(0);
}

/**
 * The address a link leaves the app for — a phone number, an e-mail address or another web site —
 * or null when the link stays inside the app.
 */
export function externalLinkTarget(href: string | null | undefined, appOrigin: string): string | null {
  if (!href) return null;
  let url: URL;
  try {
    url = new URL(href, appOrigin);
  } catch {
    return null;
  }
  if (url.protocol === 'tel:' || url.protocol === 'mailto:') return url.href;
  if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== appOrigin) return url.href;
  return null;
}

/**
 * Android: the app's own window must never navigate to a phone number or another site (it would replace
 * the app with an error page). Taps on such links are handed to the system instead: the dialer, the mail
 * app, WhatsApp or the browser. `onFail` runs when no installed app can open the address.
 */
export function openExternalLinksInSystem(onFail: () => void): () => void {
  if (!isAndroidApp) return () => undefined;
  const onClick = (e: MouseEvent) => {
    const anchor = e.target instanceof Element ? e.target.closest('a[href]') : null;
    const target = externalLinkTarget(anchor?.getAttribute('href'), window.location.origin);
    if (!target) return;
    e.preventDefault();
    let opened = false;
    try {
      opened = bridge()?.openExternal(target) ?? false;
    } catch (err) {
      logger.warn('باز کردن پیوند بیرونی ممکن نشد', err);
    }
    if (!opened) onFail();
  };
  document.addEventListener('click', onClick, true);
  return () => document.removeEventListener('click', onClick, true);
}

const EDITABLE = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=file]), textarea, select, [contenteditable="true"]';

/**
 * Keeps the focused field visible above the on-screen keyboard on touch devices: when a field takes focus,
 * or the visible area shrinks because the keyboard opened, the field is scrolled into the middle of what is
 * left of the screen. Harmless with a hardware keyboard (nothing moves when the field is already visible).
 */
export function keepFocusedFieldVisible(): () => void {
  if (typeof window === 'undefined' || !window.matchMedia?.('(pointer: coarse)').matches) return () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reveal = (delay: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const el = document.activeElement;
      if (!(el instanceof HTMLElement) || !el.matches(EDITABLE)) return;
      const r = el.getBoundingClientRect();
      const vv = window.visualViewport;
      const top = vv?.offsetTop ?? 0;
      const bottom = top + (vv?.height ?? window.innerHeight);
      if (r.top < top + 8 || r.bottom > bottom - 8) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, delay);
  };
  const onFocus = () => reveal(350); // after the keyboard animation
  const onResize = () => reveal(50);
  document.addEventListener('focusin', onFocus);
  window.visualViewport?.addEventListener('resize', onResize);
  window.addEventListener('resize', onResize);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('focusin', onFocus);
    window.visualViewport?.removeEventListener('resize', onResize);
    window.removeEventListener('resize', onResize);
  };
}
