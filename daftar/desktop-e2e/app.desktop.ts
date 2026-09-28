/**
 * Checks the *installed* Windows desktop app: standalone launch, data persisted across restarts,
 * backup export through the app's native save command, restore from that file.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { CUSTOMER, EXE, SAVE_DIR, launch, nav, quit, screenshot } from './driver';

test.describe.configure({ mode: 'serial' });
test.skip(!EXE, 'DAFTAR_EXE is not set (runs on Windows against the installed app)');
test.afterAll(quit);

test('launches standalone as «دفتر کار» (WebView2 window, not a browser tab)', async () => {
  const page = await launch();
  expect(await page.title()).toBe('دفتر کار');
  expect(await page.evaluate(() => location.origin)).toMatch(/^(http|https|tauri):\/\/tauri\.localhost$/);
  expect(await page.evaluate(() => '__TAURI_INTERNALS__' in window)).toBe(true);
  expect(await page.evaluate(() => location.pathname)).toBe('/dashboard');
  await expect(page.getByRole('link', { name: /داشبورد/ }).first()).toBeVisible();
  // the desktop build serves every file itself — no service worker is registered
  expect(await page.evaluate(async () => (await navigator.serviceWorker?.getRegistrations())?.length ?? 0)).toBe(0);
  await screenshot(page, '1-dashboard');
  await quit();
});

test('data created in the app survives closing and reopening it', async () => {
  const page = await launch();
  await nav(page, '/customers');
  await page.getByRole('button', { name: 'مشتری جدید' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('نام و نام خانوادگی').fill(CUSTOMER);
  await d.getByRole('button', { name: 'ذخیره' }).click();
  await expect(d).toBeHidden();
  await expect(page.getByText(CUSTOMER).first()).toBeVisible();
  await quit();

  const again = await launch();
  await nav(again, '/customers');
  await expect(again.getByText(CUSTOMER).first()).toBeVisible();
  await screenshot(again, '2-customers-after-restart');
  await quit();
});

test('backup export writes a real file; wipe + restore brings the data back', async () => {
  const page = await launch();
  await nav(page, '/settings');
  await page.getByRole('tab', { name: 'پشتیبان‌گیری' }).click();
  await page.getByRole('button', { name: 'دانلود فایل پشتیبان' }).click();
  await expect(page.getByText(/فایل پشتیبان با .* رکورد ساخته شد/)).toBeVisible();
  const file = readdirSync(SAVE_DIR).find((f) => /^daftar-backup-.*\.json$/.test(f));
  expect(file, 'backup file saved').toBeTruthy();
  const path = join(SAVE_DIR, file!);
  expect(readFileSync(path, 'utf8')).toContain(CUSTOMER);

  await page.getByRole('tab', { name: 'داده‌ها' }).click();
  await page.getByLabel(/برای تأیید/).fill('پاک شود');
  await page.getByRole('button', { name: 'پاک کردن همه داده‌ها' }).click();
  await page.getByRole('button', { name: 'بله، همه چیز پاک شود' }).click();
  await expect(page.getByText('همه داده‌ها پاک شد')).toBeVisible();
  await nav(page, '/customers');
  await expect(page.getByText('هنوز مشتری‌ای ثبت نشده است.')).toBeVisible();

  await nav(page, '/settings');
  await page.getByRole('tab', { name: 'پشتیبان‌گیری' }).click();
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.getByText(/فایل معتبر است/)).toBeVisible();
  await page.getByRole('button', { name: 'اعمال پشتیبان' }).click();
  await page.getByRole('button', { name: 'جایگزین کن' }).click();
  await expect(page.getByText('بازیابی با موفقیت انجام شد')).toBeVisible();
  await quit();

  const again = await launch();
  await nav(again, '/customers');
  await expect(again.getByText(CUSTOMER).first()).toBeVisible();
  await quit();
});
