/**
 * Checks the Android app on a real Android runtime: launch, Persian RTL, the core money workflows,
 * persistence across force-stop / reboot / update, offline use, the back button, system-scheduled
 * notifications, and backup export through the system document picker followed by a restore.
 *
 * These tests write to the app's database on the connected device and replace it during the restore
 * check, so they only run on an emulator unless DAFTAR_ANDROID_E2E_ALLOW_PHYSICAL=1 is set.
 */
import { expect, test, type Page } from '@playwright/test';
import { faMoney } from '../e2e/helpers';
import { adb, APK, attach, clearLog, crashes, detach, deviceAvailable, forceStop, install, invoke, launch, nav, PKG, pressBack, reboot, screenshot, sdkLevel, setOffline, shell, sleep, tapText, until } from './driver';

const hasDevice = deviceAvailable();
const isEmulator = hasDevice && (shell('getprop ro.kernel.qemu') === '1' || /emulator|sdk_gphone|generic/i.test(shell('getprop ro.product.model') + shell('getprop ro.hardware')));

test.describe.configure({ mode: 'serial' });
test.skip(!hasDevice, 'no Android device or emulator is connected (adb devices)');
test.skip(hasDevice && !isEmulator && process.env.DAFTAR_ANDROID_E2E_ALLOW_PHYSICAL !== '1', 'a physical phone is connected: these tests change the app data, set DAFTAR_ANDROID_E2E_ALLOW_PHYSICAL=1 to run them on it');

const CUSTOMER = 'مشتری آزمون اندروید';
const TASK = 'تسک یادآوری اندروید';
const fab = (page: Page) => page.getByRole('button', { name: 'ثبت سریع' }).last();

/** What the app has on record as scheduled with the system (its own list: id → "time|title|body"). */
const pending = (page: Page) =>
  page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('daftar.notifications.scheduled') ?? '{}') as Record<string, string>).map((sig) => ({ title: sig.split('|')[1] })));
/** Alarms the system currently holds for the app (live entries only — the dump also keeps removal history and statistics). */
const alarmLines = () => Number(shell(`dumpsys alarm | grep -cE "Alarm\\{[0-9a-f]+ type [0-9]+ origWhen [0-9]+ whenElapsed [0-9]+ ${PKG}\\}" || true`));

/**
 * Presses the system back button until `done` holds. With the on-screen keyboard open Android uses the
 * first press to hide the keyboard and only the next one reaches the app — exactly what a user sees.
 */
async function backUntil(what: string, done: () => Promise<boolean>, maxPresses = 3) {
  for (let i = 0; i < maxPresses; i++) {
    pressBack();
    for (let waited = 0; waited < 2500; waited += 250) {
      if (await done()) return;
      await sleep(250);
    }
  }
  throw new Error(`the back button did not lead to: ${what}`);
}

test.beforeAll(() => {
  if (APK) {
    // start from a clean install so the numbers below are exact
    try {
      adb('uninstall', PKG);
    } catch {
      /* was not installed */
    }
    install(APK);
  }
  // Android 13+: answer the notification permission prompt up front; the app still asks through the system API
  if (sdkLevel() >= 33) shell(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
  clearLog();
});
test.afterAll(async () => {
  setOffline(false);
  shell('wm size reset');
  shell('wm density reset');
  await detach();
});

test('launches straight into the Persian dashboard with bundled assets', async () => {
  const page = await launch();
  expect(await page.evaluate(() => location.pathname)).toBe('/dashboard');
  // a stable origin is what keeps the IndexedDB database across updates
  expect(await page.evaluate(() => location.origin)).toBe('http://tauri.localhost');
  expect(await page.evaluate(() => '__TAURI_INTERNALS__' in window && /Android/.test(navigator.userAgent))).toBe(true);
  expect(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir])).toEqual(['fa', 'rtl']);
  expect(await page.title()).toBe('دفتر کار');
  await expect(page.getByRole('navigation', { name: 'منوی پایین' })).toBeVisible();
  await expect(page.locator('input[type=password]')).toHaveCount(0);

  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(() => {
    const loaded: string[] = [];
    document.fonts.forEach((f) => {
      if (f.status === 'loaded') loaded.push(f.family);
    });
    return loaded.join('|');
  });
  expect(fonts).toContain('Vazirmatn');
  const text = await page.locator('main').innerText();
  expect(text).toMatch(/فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند/);
  expect(text).toMatch(/[۰-۹]/);
  // nothing was fetched from outside the app, and no service worker is needed
  const remote = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /^https?:/.test(n) && !/^http:\/\/(tauri|ipc)\.localhost/.test(n)));
  expect(remote).toEqual([]);
  expect(await page.evaluate(async () => (await navigator.serviceWorker?.getRegistrations())?.length ?? 0)).toBe(0);
  // the bridge injected by MainActivity is there, and only hands real addresses to the system
  const bridge = await page.evaluate(() => {
    const b = (window as unknown as { DaftarAndroid?: { setDarkTheme: unknown; openExternal: (u: string) => boolean } }).DaftarAndroid;
    return { theme: typeof b?.setDarkTheme, refusesScript: b?.openExternal('javascript:alert(1)'), refusesFile: b?.openExternal('file:///sdcard/') };
  });
  expect(bridge).toEqual({ theme: 'function', refusesScript: false, refusesFile: false });
  screenshot('1-dashboard');
});

test('income, expense and transfer keep the totals right', async () => {
  const page = await attach();
  for (const [kind, title, amount] of [
    ['درآمد', 'ثبت درآمد', '1500000'],
    ['هزینه', 'ثبت هزینه', '400000'],
  ] as const) {
    await fab(page).click();
    await page.getByRole('dialog', { name: 'ثبت سریع' }).getByRole('button', { name: new RegExp(kind) }).first().click();
    const form = page.getByRole('dialog', { name: title });
    await form.getByLabel('مبلغ').fill(amount);
    await form.getByRole('button', { name: 'ذخیره' }).click();
    await expect(form).toBeHidden();
  }
  await expect(page.locator('button', { hasText: 'موجودی کل' })).toContainText(faMoney(1_100_000));
  await expect(page.locator('button', { hasText: 'درآمد این ماه' })).toContainText(faMoney(1_500_000));
  await expect(page.locator('button', { hasText: 'هزینه این ماه' })).toContainText(faMoney(400_000));

  await nav(page, '/finance/accounts');
  await page.getByRole('button', { name: 'انتقال بین حساب‌ها' }).click();
  const transfer = page.getByRole('dialog');
  await transfer.getByLabel('مبلغ').fill('300000');
  await transfer.getByRole('button', { name: 'ذخیره' }).click();
  await expect(transfer).toBeHidden();
  // moving money between accounts never changes the total
  await expect(page.locator('main')).toContainText(`${faMoney(1_100_000)} تومان`);
  await expect(page.locator('main')).toContainText(`${faMoney(800_000)} تومان`);
  await expect(page.locator('main')).toContainText(`${faMoney(300_000)} تومان`);
  screenshot('2-accounts');
});

test('a customer and the money survive force-stop and reopening', async () => {
  let page = await attach();
  await nav(page, '/customers');
  await page.getByRole('button', { name: 'مشتری جدید' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('نام و نام خانوادگی').fill(CUSTOMER);
  await form.getByRole('button', { name: 'ذخیره' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText(CUSTOMER).filter({ visible: true }).first()).toBeVisible();

  await forceStop();
  page = await launch();
  await expect(page.locator('button', { hasText: 'موجودی کل' })).toContainText(faMoney(1_100_000));
  await nav(page, '/customers');
  await expect(page.getByText(CUSTOMER).filter({ visible: true }).first()).toBeVisible();
  // global search finds Persian text
  await page.getByRole('button', { name: 'جستجو' }).first().click();
  await page.getByLabel('عبارت جستجو').fill('آزمون اندروید');
  await expect(page.getByRole('option', { name: new RegExp(CUSTOMER) })).toBeVisible();
  await backUntil('the search dialog closing', async () => !(await page.getByLabel('عبارت جستجو').isVisible()));
  expect(await page.evaluate(() => location.pathname)).toBe('/customers');

  // a call link opens the system dialer instead of replacing the app with an error page
  await page.evaluate(() => {
    const a = document.createElement('a');
    a.href = 'tel:09121234567';
    a.id = 'e2e-call';
    a.textContent = 'call';
    document.querySelector('main')!.appendChild(a);
  });
  const resumed = () => shell('dumpsys activity activities | grep -E "topResumedActivity" || true');
  // fire and forget: once the dialer is in front the app's WebView is paused and answers nothing
  void page.evaluate(() => document.getElementById('e2e-call')!.click()).catch(() => undefined);
  await until('the dialer to come to the front', () => {
    const top = resumed();
    return top !== '' && !top.includes(PKG);
  }, 20_000);
  screenshot('2b-dialer');
  pressBack();
  shell(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`);
  await until('the app to be in front again', () => resumed().includes(PKG), 20_000);
  // still the same page of the app: it was never navigated to the phone number
  await expect(page.locator('main h1').first()).toBeVisible();
  expect(await page.evaluate(() => location.origin + location.pathname)).toBe('http://tauri.localhost/customers');
  await page.evaluate(() => document.getElementById('e2e-call')?.remove());
});

test('the back button closes layers, protects typed data, then walks back through screens', async () => {
  const page = await attach();
  await nav(page, '/dashboard');
  await nav(page, '/finance');

  await fab(page).click();
  const quick = page.getByRole('dialog', { name: 'ثبت سریع' });
  await expect(quick).toBeVisible();
  await backUntil('the quick-add sheet closing', async () => !(await quick.isVisible()));
  expect(await page.evaluate(() => location.pathname)).toBe('/finance');

  await fab(page).click();
  await quick.getByRole('button', { name: /تسک/ }).click();
  const form = page.getByRole('dialog', { name: 'تسک جدید' });
  await form.getByLabel('عنوان').first().fill('نیمه‌کاره');
  const ask = page.getByRole('dialog', { name: 'تغییرات ذخیره نشده' });
  await backUntil('the unsaved-changes prompt', () => ask.isVisible());
  await ask.getByRole('button', { name: 'انصراف' }).click();
  await expect(form.getByLabel('عنوان').first()).toHaveValue('نیمه‌کاره');
  await form.getByRole('button', { name: 'انصراف' }).click();
  await expect(form).toBeHidden();

  await backUntil('the previous screen', async () => (await page.evaluate(() => location.pathname)) === '/dashboard', 1);
  expect(crashes()).toEqual([]);
});

test('notifications are scheduled by the system, follow the data and are delivered', async () => {
  const page = await attach();
  await nav(page, '/settings');
  await page.getByRole('tab', { name: 'یادآوری‌ها' }).click();
  await page.getByRole('switch', { name: /اعلان روی گوشی/ }).click();
  await expect(page.getByText('اعلان‌های سیستمی فعال شد')).toBeVisible();
  expect(await invoke<boolean | null>(page, 'plugin:notification|is_permission_granted')).toBe(true);

  // a reminder two minutes ahead (device clock)
  const time = await page.evaluate(() => {
    const d = new Date(Date.now() + 120_000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  await fab(page).click();
  await page.getByRole('dialog', { name: 'ثبت سریع' }).getByRole('button', { name: /یادآوری/ }).click();
  const form = page.getByRole('dialog', { name: 'یادآوری جدید' });
  await form.getByLabel('عنوان').first().fill(TASK);
  await form.getByLabel('ساعت').fill(time);
  await form.getByRole('button', { name: 'ذخیره' }).click();
  await expect(form).toBeHidden();

  // exactly one system alarm for it — also after more edits elsewhere (no duplicates)
  await expect.poll(async () => (await pending(page)).filter((n) => n.title === TASK).length, { timeout: 20_000 }).toBe(1);
  expect(alarmLines()).toBeGreaterThan(0);
  await nav(page, '/dashboard');
  await sleep(1500);
  expect((await pending(page)).filter((n) => n.title === TASK)).toHaveLength(1);

  // delivered by the system while the app is in the background
  shell('input keyevent 3'); // home
  await until(
    'the notification to be posted',
    () => {
      shell('input keyevent KEYCODE_WAKEUP');
      return shell('dumpsys notification --noredact').includes(TASK);
    },
    240_000,
  );
  screenshot('3-notification-posted');
  shell(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`);
  await expect(page.locator('main h1').first()).toBeVisible();
  // once fired it is no longer pending
  await expect.poll(async () => (await pending(page)).filter((n) => n.title === TASK).length, { timeout: 20_000 }).toBe(0);

  // a second reminder that is completed before its time must not stay scheduled
  await fab(page).click();
  await page.getByRole('dialog', { name: 'ثبت سریع' }).getByRole('button', { name: /یادآوری/ }).click();
  await form.getByLabel('عنوان').first().fill('یادآوری لغوشونده');
  await form.getByLabel('ساعت').fill('23:59');
  await form.getByRole('button', { name: 'ذخیره' }).click();
  await expect(form).toBeHidden();
  await expect.poll(async () => (await pending(page)).some((n) => n.title === 'یادآوری لغوشونده'), { timeout: 20_000 }).toBe(true);
  const withAlarm = alarmLines();
  expect(withAlarm).toBeGreaterThan(0);
  await nav(page, '/reminders');
  // the row of the reminder created last (rows are ordered by time)
  await page.getByRole('button', { name: /^انجام/ }).last().click();
  await expect.poll(async () => (await pending(page)).some((n) => n.title === 'یادآوری لغوشونده'), { timeout: 20_000 }).toBe(false);
  // and the system really dropped the alarm
  await expect.poll(() => alarmLines(), { timeout: 20_000 }).toBeLessThan(withAlarm);
});

test('backup: export through the system picker writes a valid file, and restoring it brings the data back', async () => {
  const page = await attach();
  shell('rm -f /sdcard/Download/daftar-backup-*.json');
  await nav(page, '/settings');
  await page.getByRole('tab', { name: 'پشتیبان‌گیری' }).click();
  await page.getByRole('button', { name: 'دانلود فایل پشتیبان' }).click();
  // the Storage Access Framework "create document" screen: confirm the suggested name
  await until('the system Save button', () => tapText(/^save$/i), 60_000);
  await expect(page.getByText(/فایل پشتیبان با .* رکورد ساخته شد/)).toBeVisible({ timeout: 30_000 });
  const file = await until('the exported file', () => shell('ls /sdcard/Download/').split(/\s+/).find((f) => /^daftar-backup-.*\.json$/.test(f)));
  const json = adb('exec-out', 'cat', `/sdcard/Download/${file}`);
  expect(JSON.parse(json)).toBeTruthy();
  expect(json).toContain(CUSTOMER);
  screenshot('4-backup-exported');

  // something created after the backup …
  await nav(page, '/customers');
  await page.getByRole('button', { name: 'مشتری جدید' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('نام و نام خانوادگی').fill('ثبت‌شده پس از پشتیبان');
  await form.getByRole('button', { name: 'ذخیره' }).click();
  await expect(form).toBeHidden();

  // … disappears when the backup replaces the data (the file is handed to the page as the picker would)
  await nav(page, '/settings');
  await page.getByRole('tab', { name: 'پشتیبان‌گیری' }).click();
  await page.locator('input[type=file]').evaluate(
    (input, [name, text]) => {
      const dt = new DataTransfer();
      dt.items.add(new File([text], name, { type: 'application/json' }));
      (input as HTMLInputElement).files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
    [file, json] as const,
  );
  await expect(page.getByText(/فایل معتبر است/)).toBeVisible();
  await page.getByRole('button', { name: 'اعمال پشتیبان' }).click();
  await page.getByRole('button', { name: 'جایگزین کن' }).click();
  await expect(page.getByText('بازیابی با موفقیت انجام شد')).toBeVisible();
  await nav(page, '/customers');
  await expect(page.getByText(CUSTOMER).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('ثبت‌شده پس از پشتیبان')).toHaveCount(0);
  await nav(page, '/dashboard');
  await expect(page.locator('button', { hasText: 'موجودی کل' })).toContainText(faMoney(1_100_000));
});

test('works with no network at all', async () => {
  await forceStop();
  setOffline(true);
  try {
    const page = await launch();
    await expect(page.locator('button', { hasText: 'موجودی کل' })).toContainText(faMoney(1_100_000));
    await fab(page).click();
    await page.getByRole('dialog', { name: 'ثبت سریع' }).getByRole('button', { name: /تسک/ }).click();
    const form = page.getByRole('dialog', { name: 'تسک جدید' });
    await form.getByLabel('عنوان').first().fill('تسک آفلاین');
    await form.getByRole('button', { name: 'ذخیره' }).click();
    await expect(form).toBeHidden();
    await nav(page, '/tasks');
    await expect(page.getByText('تسک آفلاین').filter({ visible: true }).first()).toBeVisible();
    screenshot('5-offline-tasks');
  } finally {
    setOffline(false);
  }
});

test('fits a small 360dp phone without sideways scrolling', async () => {
  const page = await attach();
  shell('wm size 720x1280');
  shell('wm density 320');
  try {
    await sleep(2000);
    for (const route of ['/dashboard', '/finance', '/finance/transactions', '/customers', '/projects', '/tasks', '/calendar', '/reports/financial', '/settings']) {
      await nav(page, route);
      const m = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - window.innerWidth, width: window.innerWidth }));
      expect(m.width, route).toBeLessThanOrEqual(360);
      expect(m.overflow, route).toBeLessThanOrEqual(1);
    }
    await nav(page, '/dashboard');
    screenshot('6-small-phone');
  } finally {
    shell('wm size reset');
    shell('wm density reset');
  }
});

test('data survives installing the app again over itself (the update path)', async () => {
  test.skip(!APK, 'DAFTAR_APK is not set');
  await forceStop();
  install(APK!);
  const page = await launch();
  await expect(page.locator('button', { hasText: 'موجودی کل' })).toContainText(faMoney(1_100_000));
  await nav(page, '/customers');
  await expect(page.getByText(CUSTOMER).filter({ visible: true }).first()).toBeVisible();
});

test('data survives a device restart and notifications are scheduled again when the app is opened', async () => {
  let page = await attach();
  // something still ahead, to be restored by the boot receiver
  await fab(page).click();
  await page.getByRole('dialog', { name: 'ثبت سریع' }).getByRole('button', { name: /یادآوری/ }).click();
  const form = page.getByRole('dialog', { name: 'یادآوری جدید' });
  await form.getByLabel('عنوان').first().fill('پس از راه‌اندازی مجدد');
  await form.getByLabel('ساعت').fill('23:59');
  await form.getByRole('button', { name: 'ذخیره' }).click();
  await expect(form).toBeHidden();
  await expect.poll(async () => (await pending(page)).some((n) => n.title === 'پس از راه‌اندازی مجدد'), { timeout: 20_000 }).toBe(true);

  expect(alarmLines()).toBeGreaterThan(0);

  await reboot();
  // a restart wipes the app's alarms; they are registered again as soon as the app is opened
  page = await launch();
  await until('the alarm to be registered again after the restart', () => alarmLines() > 0, 60_000);
  await expect(page.locator('button', { hasText: 'موجودی کل' })).toContainText(faMoney(1_100_000));
  await nav(page, '/customers');
  await expect(page.getByText(CUSTOMER).filter({ visible: true }).first()).toBeVisible();
  expect((await pending(page)).some((n) => n.title === 'پس از راه‌اندازی مجدد')).toBe(true);
  screenshot('7-after-reboot');
  expect(crashes()).toEqual([]);
});
