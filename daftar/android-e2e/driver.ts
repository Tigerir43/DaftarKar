/**
 * Drives the Android app on a connected device or emulator: ADB for the system side (install, launch,
 * force-stop, reboot, back button, network, screenshots) and the WebView's DevTools socket for the page.
 *
 * The page side needs a *debuggable* build (`tauri android build --debug`): Android only exposes a WebView
 * to DevTools when the app allows it, and the release build does not.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { _android as android, expect, type AndroidDevice, type Page } from '@playwright/test';

const ADB = process.env.ADB ?? 'adb';
export const PKG = process.env.DAFTAR_ANDROID_PACKAGE ?? 'ir.daftar.mobile';
/** APK to (re)install; when unset the app is expected to be installed already. */
export const APK = process.env.DAFTAR_APK;
export const RESULTS_DIR = join(import.meta.dirname, 'results');
let device: AndroidDevice | null = null;

export function adb(...args: string[]): string {
  return execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}
export const shell = (command: string) => adb('shell', command).trim();

export function deviceAvailable(): boolean {
  try {
    return /\tdevice\b/.test(adb('devices'));
  } catch {
    return false;
  }
}

export const sdkLevel = () => Number(shell('getprop ro.build.version.sdk'));
const pid = () => {
  try {
    return shell(`pidof ${PKG}`).split(/\s+/)[0] || null;
  } catch {
    return null;
  }
};
export const isRunning = () => pid() !== null;

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function until<T>(what: string, fn: () => T | null | undefined | false | Promise<T | null | undefined | false>, timeoutMs = 60_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const v = await fn();
      if (v) return v;
    } catch {
      /* not ready yet */
    }
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await sleep(500);
  }
}

/** Rejects when a promise that has no timeout of its own does not settle in time. */
function within<T>(ms: number, what: string, promise: Promise<T>): Promise<T> {
  return Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`timed out waiting for ${what}`)), ms))]);
}

export function install(apk: string) {
  // -r keeps the app's data: this is exactly what installing an update does
  adb('install', '-r', apk);
}

export async function detach() {
  const d = device;
  device = null;
  await d?.close().catch(() => undefined);
}

/** Starts the app the way the launcher icon does and attaches to its WebView. */
export async function launch(): Promise<Page> {
  await detach();
  shell(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`);
  return attach();
}

export async function attach(): Promise<Page> {
  // Playwright's Android support speaks to a WebView through ADB; a plain CDP connection is refused
  // by WebViews ("Browser context management is not supported").
  // Right after a restart the socket of the previous process can still be listed for a moment, and a
  // connection to it never answers — so the WebView is matched to the live process and every step is bounded.
  let lastError: unknown = new Error('no attempt made');
  for (let attempt = 0; attempt < 6; attempt++) {
    await detach();
    try {
      const appPid = await until('the app process', pid);
      await until('the WebView DevTools socket', () => shell('cat /proc/net/unix').includes(`webview_devtools_remote_${appPid}`));
      const d = (await android.devices({ omitDriverInstall: true }))[0];
      if (!d) throw new Error('no Android device visible to Playwright');
      device = d;
      const webview = await d.webView({ pkg: PKG }, { timeout: 20_000 });
      if (String(webview.pid()) !== appPid) throw new Error(`stale WebView of process ${webview.pid()} (app is ${appPid})`);
      const page = await within(20_000, 'the WebView page', webview.page());
      await expect(page.locator('main h1').first()).toBeVisible({ timeout: 30_000 });
      return page;
    } catch (e) {
      lastError = e;
      await sleep(1500);
    }
  }
  throw lastError;
}

/** What "Force stop" in the system settings does: the process is killed without any chance to clean up. */
export async function forceStop() {
  await detach();
  shell(`am force-stop ${PKG}`);
  await until('the app to stop', () => !isRunning(), 20_000);
}

export async function reboot() {
  await detach();
  adb('reboot');
  await sleep(5000);
  adb('wait-for-device');
  await until('the device to finish booting', () => shell('getprop sys.boot_completed') === '1', 300_000);
  await sleep(5000); // let the launcher and the package manager settle
  shell('input keyevent 82'); // dismiss the lock screen
}

export const pressBack = () => shell('input keyevent 4');

export function setOffline(offline: boolean) {
  shell(`svc wifi ${offline ? 'disable' : 'enable'}`);
  shell(`svc data ${offline ? 'disable' : 'enable'}`);
}

/** In-app navigation (react-router listens to popstate); a real navigation would restart the page. */
export async function nav(page: Page, path: string) {
  await page.evaluate((p) => {
    history.pushState({ idx: ((history.state as { idx?: number } | null)?.idx ?? 0) + 1 }, '', p);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await expect.poll(() => page.evaluate(() => location.pathname)).toBe(path);
  await expect(page.locator('main h1').first()).toBeVisible();
}

/** Calls a Tauri command from the page, exactly as the app does. */
export function invoke<T>(page: Page, command: string, args: Record<string, unknown> = {}): Promise<T> {
  return page.evaluate(([c, a]) => (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke(c as string, a), [command, args] as const) as Promise<T>;
}

/** Screenshot of the whole device screen, system bars included. */
export function screenshot(name: string) {
  mkdirSync(RESULTS_DIR, { recursive: true });
  writeFileSync(join(RESULTS_DIR, `${name}.png`), execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 }));
}

/** The text and bounds of what is on screen, as the accessibility layer (and TalkBack) sees it. */
export function uiDump(): string {
  shell('uiautomator dump /sdcard/daftar-window.xml');
  return adb('exec-out', 'cat', '/sdcard/daftar-window.xml');
}

/** Taps the first on-screen node whose text matches; returns false when there is none. */
export function tapText(pattern: RegExp): boolean {
  for (const node of uiDump().match(/<node [^>]*>/g) ?? []) {
    const text = /\btext="([^"]*)"/.exec(node)?.[1] ?? '';
    const bounds = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node);
    if (!bounds || !pattern.test(text)) continue;
    const [x1, y1, x2, y2] = bounds.slice(1).map(Number);
    shell(`input tap ${Math.round((x1 + x2) / 2)} ${Math.round((y1 + y2) / 2)}`);
    return true;
  }
  return false;
}

/** Crashes of this app recorded by the system since the log was last cleared. */
export function crashes(): string[] {
  const log = adb('logcat', '-d', '-b', 'crash');
  return log.split('\n').filter((l) => l.includes(PKG) || /FATAL EXCEPTION/.test(l));
}
export const clearLog = () => adb('logcat', '-c');

export { sleep, until };
