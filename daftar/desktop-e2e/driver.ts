/**
 * Launches the installed Windows desktop app (daftar.exe + WebView2) and drives it over CDP.
 */
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, type Page } from '@playwright/test';

export const EXE = process.env.DAFTAR_EXE;
export const SAVE_DIR = mkdtempSync(join(tmpdir(), 'daftar-e2e-'));
export const RESULTS_DIR = join(import.meta.dirname, 'results');
export const CUSTOMER = 'مشتری نسخه دسکتاپ';
const PORT = 9333;

let proc: ChildProcess | null = null;

export async function launch(): Promise<Page> {
  proc = spawn(EXE!, [], {
    env: {
      ...process.env,
      // exposes the app's own WebView2 to the test runner; the app itself is unchanged
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}`,
      DAFTAR_E2E_SAVE_DIR: SAVE_DIR,
    },
    stdio: 'ignore',
  });
  const deadline = Date.now() + 60_000;
  for (;;) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) break;
    } catch {
      /* not up yet */
    }
    if (Date.now() > deadline) throw new Error('the desktop app did not open its WebView2 window');
    await new Promise((res) => setTimeout(res, 500));
  }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const ctx = browser.contexts()[0];
  await expect.poll(() => ctx.pages().length, { timeout: 30_000 }).toBeGreaterThan(0);
  const page = ctx.pages()[0];
  await expect(page.locator('main h1').first()).toBeVisible({ timeout: 30_000 });
  return page;
}

/** Closes the app the way a user does (WM_CLOSE), so WebView2 shuts down and flushes storage normally. */
export async function quit() {
  if (!proc?.pid) return;
  const p = proc;
  proc = null;
  if (p.exitCode !== null) return;
  const exited = new Promise<boolean>((res) => p.once('exit', () => res(true)));
  try {
    execFileSync('taskkill', ['/PID', String(p.pid), '/T']);
  } catch {
    /* already gone */
  }
  const ok = await Promise.race([exited, new Promise<boolean>((res) => setTimeout(() => res(false), 20_000))]);
  if (!ok) {
    try {
      execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F']);
    } catch {
      /* already gone */
    }
  }
  // let WebView2's helper processes release the profile before the next launch
  await new Promise((res) => setTimeout(res, 3000));
}

/** In-app navigation (react-router listens to popstate). */
export async function nav(page: Page, path: string) {
  await page.evaluate((p) => {
    history.pushState({}, '', p);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await expect.poll(() => page.evaluate(() => location.pathname)).toBe(path);
  await expect(page.locator('main h1').first()).toBeVisible();
}

export async function screenshot(page: Page, name: string) {
  mkdirSync(RESULTS_DIR, { recursive: true });
  await page.screenshot({ path: join(RESULTS_DIR, `${name}.png`) });
}
