/**
 * «درباره ما» and the privacy policy inside the Android app: reachable from «بیشتر», the version is the
 * installed package's, the developer's site is handed to the system browser, and the system back button
 * walks back through the pages. Persian RTL and a 360dp screen are checked on both pages.
 *
 * Read-only for the app's data: it installs DAFTAR_APK over the current installation (the update path,
 * which keeps data) and never uninstalls. Like the main suite it refuses to run on a physical phone unless
 * DAFTAR_ANDROID_E2E_ALLOW_PHYSICAL=1 is set.
 */
import { expect, test, type Page } from '@playwright/test';
import { adb, APK, detach, deviceAvailable, forceStop, install, launch as launchApp, nav, PKG, pressBack, screenshot, shell, sleep, until } from './driver';

const hasDevice = deviceAvailable();
const isEmulator = hasDevice && (shell('getprop ro.kernel.qemu') === '1' || /emulator|sdk_gphone|generic/i.test(shell('getprop ro.product.model') + shell('getprop ro.hardware')));

test.describe.configure({ mode: 'serial' });
test.skip(!hasDevice, 'no Android device or emulator is connected (adb devices)');
test.skip(hasDevice && !isEmulator && process.env.DAFTAR_ANDROID_E2E_ALLOW_PHYSICAL !== '1', 'a physical phone is connected: set DAFTAR_ANDROID_E2E_ALLOW_PHYSICAL=1 to run on it');

const path = (page: Page) => page.evaluate(() => location.pathname);
/** versionName of the package as Android has it installed. */
const installedVersionName = () => /versionName=(\S+)/.exec(shell(`dumpsys package ${PKG}`))?.[1];
const resumedActivity = () => /(?:topResumedActivity|mResumedActivity)[^\n]*?\{[^}]*?\s(\S+\/\S+)/.exec(shell('dumpsys activity activities'))?.[1] ?? '';

/** A fresh process on the dashboard, so the in-app history (and so the back button) starts the same in every test. Force-stop keeps the data. */
async function launch() {
  await forceStop();
  return launchApp();
}

test.beforeAll(() => {
  if (APK) install(APK);
});
test.afterAll(async () => {
  shell('wm size reset');
  shell('wm density reset');
  await detach();
});

test('«بیشتر ← درباره ما» shows the developer and the installed version, in Persian RTL', async () => {
  const page = await launch();
  await page.getByRole('navigation', { name: 'منوی پایین' }).getByText('بیشتر').click();
  await page.getByRole('dialog', { name: 'منوی برنامه' }).getByRole('link', { name: 'درباره ما' }).click();
  await expect.poll(() => path(page)).toBe('/about');
  await expect(page.getByRole('heading', { level: 1, name: 'درباره دفتر کار' })).toBeVisible();
  await expect(page.locator('main')).toContainText('سورا دیجیتال (Sora Digital) طراحی و توسعه داده شده است');

  // read from the native shell, so it is the APK's own versionName
  const version = installedVersionName();
  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  const fa = version!.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  await expect(page.getByTestId('app-version')).toHaveText(`نسخه ${fa}`);

  const layout = await page.locator('main h1').evaluate((h) => ({ dir: getComputedStyle(h).direction, font: getComputedStyle(h).fontFamily, right: h.getBoundingClientRect().right, width: innerWidth }));
  expect(layout.dir).toBe('rtl');
  expect(layout.font).toContain('Vazirmatn');
  expect(layout.width - layout.right).toBeLessThan(80); // the title starts at the right-hand edge
  screenshot('about-1-page');
});

test('the privacy policy opens from «درباره ما» and the system back button returns', async () => {
  const page = await launch();
  await nav(page, '/about');
  await page.getByRole('link', { name: /سیاست حریم خصوصی/ }).click();
  await expect.poll(() => path(page)).toBe('/privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'سیاست حریم خصوصی دفتر کار' })).toBeVisible();
  await expect(page.locator('main').getByRole('region')).toHaveCount(11);
  screenshot('about-2-privacy-top');
  await page.locator('main').getByRole('region').last().scrollIntoViewIfNeeded();
  screenshot('about-3-privacy-end');

  pressBack();
  await expect.poll(() => path(page)).toBe('/about');
  pressBack();
  await expect.poll(() => path(page)).toBe('/dashboard');
});

test('the developer site is handed to the system browser, and the app stays where it was', async () => {
  const page = await launch();
  await nav(page, '/about');
  adb('logcat', '-c');
  await page.getByRole('link', { name: /soradigital\.ir/ }).click();
  // the system records the hand-off: a VIEW intent for the official address, started from this app
  const started = await until(
    'the VIEW intent for the official site',
    () => adb('logcat', '-d', '-s', 'ActivityTaskManager:I').split('\n').find((l) => /START .*act=android\.intent\.action\.VIEW.*dat=https:\/\/soradigital\.ir/.test(l)),
    20_000,
  );
  test.info().annotations.push({ type: 'intent', description: started.trim() });
  await until('another app to come to the front', () => resumedActivity() !== '' && !resumedActivity().startsWith(`${PKG}/`), 20_000);
  test.info().annotations.push({ type: 'opened in', description: resumedActivity() });
  await sleep(1500);
  screenshot('about-4-browser');

  // back in the app: still on the same page, nothing replaced the app's window
  shell(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`);
  await until('the app to come back', () => resumedActivity().startsWith(`${PKG}/`), 20_000);
  expect(await path(page)).toBe('/about');
  expect(await page.evaluate(() => location.origin)).toBe('http://tauri.localhost');
});

test('both pages fit a small 360dp phone without sideways scrolling', async () => {
  // a density change recreates the activity and its WebView: switch the screen first, then start the app
  shell('wm size 720x1280');
  shell('wm density 320');
  try {
    await sleep(1500);
    const page = await launch();
    await expect.poll(() => page.evaluate(() => innerWidth), { timeout: 20_000 }).toBeLessThanOrEqual(360);
    for (const route of ['/about', '/privacy', '/settings']) {
      await nav(page, route);
      const m = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - window.innerWidth, width: window.innerWidth }));
      expect(m.width, route).toBeLessThanOrEqual(360);
      expect(m.overflow, route).toBeLessThanOrEqual(1);
    }
    // the settings footer leads to both pages
    await page.getByRole('navigation', { name: 'درباره برنامه' }).scrollIntoViewIfNeeded();
    screenshot('about-5-settings-footer-360dp');
    await nav(page, '/about');
    await expect(page.getByRole('heading', { level: 1, name: 'درباره دفتر کار' })).toBeVisible();
    await sleep(500);
    screenshot('about-6-about-360dp');
  } finally {
    shell('wm size reset');
    shell('wm density reset');
  }
});
