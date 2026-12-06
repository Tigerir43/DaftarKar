import { expect, test, type Page } from '@playwright/test';
import { faMoney, openApp, ROUTES, trackErrors } from './helpers';

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** Rows actually stored in the real database with this description (the list may render a row in two layouts). */
const storedTransactions = (page: Page, description: string) =>
  page.evaluate(
    (text) =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('daftar');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction('transactions').objectStore('transactions').getAll();
          all.onerror = () => reject(all.error);
          all.onsuccess = () => resolve((all.result as { description: string }[]).filter((t) => t.description === text).length);
        };
      }),
    description,
  );

test('mobile: bottom navigation, FAB quick add and no horizontal overflow', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page, 'demo');
  const bottom = page.getByRole('navigation', { name: 'منوی پایین' });
  await expect(bottom).toBeVisible();
  for (const label of ['داشبورد', 'مالی', 'مشتریان', 'پروژه‌ها', 'بیشتر']) await expect(bottom.getByText(label, { exact: true })).toBeVisible();
  for (const route of ['/dashboard', '/finance', '/finance/transactions', '/projects/active', '/tasks', '/customers', '/calendar', '/reports/financial', '/settings']) {
    await page.goto(route);
    await expect(page.locator('main h1').first()).toBeVisible();
    expect(await overflow(page), route).toBeLessThanOrEqual(1);
  }
  await page.getByRole('button', { name: 'ثبت سریع' }).last().click();
  await expect(page.getByRole('dialog', { name: 'ثبت سریع' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: /تسک/ }).click();
  await expect(page.getByRole('dialog', { name: 'تسک جدید' })).toBeVisible();
  await page.keyboard.press('Escape');
  await bottom.getByText('بیشتر').click();
  await expect(page.getByRole('dialog', { name: 'منوی برنامه' })).toBeVisible();
  await page.getByRole('dialog', { name: 'منوی برنامه' }).getByRole('link', { name: 'ایده‌ها' }).click();
  await expect(page).toHaveURL(/\/ideas$/);
  expect(errors).toEqual([]);
});

test('mobile: the bottom bar marks the current section and every section is reachable', async ({ page }) => {
  await openApp(page, 'demo');
  const bottom = page.getByRole('navigation', { name: 'منوی پایین' });
  await bottom.getByText('مشتریان', { exact: true }).click();
  await expect(page).toHaveURL(/\/customers$/);
  await expect(bottom.getByRole('link', { name: /مشتریان/ })).toHaveAttribute('aria-current', 'page');
  // leads and follow-ups belong to the customers tab
  await page.goto('/leads');
  await expect(bottom.getByRole('link', { name: /مشتریان/ })).toHaveAttribute('aria-current', 'page');
  await bottom.getByText('پروژه‌ها', { exact: true }).click();
  await expect(page).toHaveURL(/\/projects$/);
  // every other module is listed under «بیشتر»
  await bottom.getByText('بیشتر').click();
  const drawer = page.getByRole('dialog', { name: 'منوی برنامه' });
  for (const name of ['تسک‌ها', 'تقویم', 'یادآوری‌ها', 'رشد کسب‌وکار', 'تبلیغات', 'ایده‌ها', 'ابزارهای هوش مصنوعی', 'یادداشت‌ها', 'گزارش‌ها', 'تنظیمات', 'درباره ما', 'سرنخ‌ها', 'پیگیری‌ها']) {
    await expect(drawer.getByRole('link', { name })).toBeVisible();
  }
  await drawer.getByRole('link', { name: 'تسک‌ها' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(drawer).toBeHidden();
});

test('mobile: «درباره ما» and the privacy policy are reachable from «بیشتر» and from settings, and back returns', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page);
  await page.getByRole('navigation', { name: 'منوی پایین' }).getByText('بیشتر').click();
  await page.getByRole('dialog', { name: 'منوی برنامه' }).getByRole('link', { name: 'درباره ما' }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole('heading', { level: 1, name: 'درباره دفتر کار' })).toBeVisible();
  await expect(page.locator('main')).toContainText('سورا دیجیتال (Sora Digital) طراحی و توسعه داده شده است');
  // the developer's site is a real https link (it opens outside the app; not followed here)
  await expect(page.getByRole('link', { name: /soradigital\.ir/ })).toHaveAttribute('href', 'https://soradigital.ir/');
  const toPolicy = page.getByRole('link', { name: /سیاست حریم خصوصی/ });
  expect((await toPolicy.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await toPolicy.click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole('heading', { level: 1, name: 'سیاست حریم خصوصی دفتر کار' })).toBeVisible();
  await expect(page.locator('main').getByRole('region')).toHaveCount(11);
  expect(await page.locator('main').getByRole('region').first().evaluate((el) => [getComputedStyle(el).direction, getComputedStyle(el).fontFamily])).toEqual(['rtl', expect.stringContaining('Vazirmatn')]);
  await page.goBack();
  await expect(page).toHaveURL(/\/about$/);

  await page.goto('/settings');
  await page.getByRole('navigation', { name: 'درباره برنامه' }).getByRole('link', { name: 'سیاست حریم خصوصی' }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await page.getByRole('link', { name: 'درباره دفتر کار' }).click();
  await expect(page).toHaveURL(/\/about$/);
  expect(errors).toEqual([]);
});

for (const width of [320, 360]) {
  test(`small phone (${width}px): every screen fits without sideways scrolling`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.setViewportSize({ width, height: 640 });
    await openApp(page, 'demo');
    for (const route of ROUTES) {
      await page.goto(route);
      await expect(page.locator('main h1').first()).toBeVisible();
      expect(await overflow(page), route).toBeLessThanOrEqual(1);
    }
    // forms open as a bottom sheet that stays inside the screen, with its buttons reachable
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'ثبت سریع' }).last().click();
    await page.getByRole('dialog').getByRole('button', { name: /درآمد/ }).click();
    const sheet = page.getByRole('dialog', { name: 'ثبت درآمد' });
    await expect(sheet).toBeVisible();
    // once the slide-up animation has finished
    await expect.poll(async () => { const b = (await sheet.boundingBox())!; return b.y + b.height; }).toBeLessThanOrEqual(641);
    const box = (await sheet.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y).toBeGreaterThanOrEqual(0);
    await expect(sheet.getByRole('button', { name: 'ذخیره' })).toBeInViewport();
    expect(errors).toEqual([]);
  });
}

test('mobile: Persian RTL, bundled Vazirmatn, Jalali dates and Persian digits — with no request leaving the device', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith('http') && u.host !== 'localhost:4174') external.push(r.url());
  });
  await openApp(page, 'demo');
  expect(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir, getComputedStyle(document.body).direction])).toEqual(['fa', 'rtl', 'rtl']);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain('Vazirmatn');
  const faces = await page.evaluate(() => {
    let loaded = 0;
    document.fonts.forEach((f) => {
      if (f.family.includes('Vazirmatn') && f.status === 'loaded') loaded++;
    });
    return loaded;
  });
  expect(faces).toBeGreaterThan(0);
  // a Jalali month name and Persian digits on the dashboard; no Gregorian year anywhere
  const text = await page.locator('main').innerText();
  expect(text).toMatch(/فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند/);
  expect(text).toMatch(/[۰-۹]/);
  expect(text).not.toMatch(/20\d\d-\d\d-\d\d/);
  expect(external).toEqual([]);
});

test('mobile: a form with typed data asks before it is closed by back / Escape', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page);
  // untouched form: closes straight away
  await page.getByRole('button', { name: 'ثبت سریع' }).last().click();
  await page.getByRole('dialog').getByRole('button', { name: /تسک/ }).click();
  const form = page.getByRole('dialog', { name: 'تسک جدید' });
  await expect(form).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();

  // typed data: asks first, and "انصراف" keeps everything
  await page.getByRole('button', { name: 'ثبت سریع' }).last().click();
  await page.getByRole('dialog').getByRole('button', { name: /تسک/ }).click();
  await form.getByLabel('عنوان').first().fill('تسک نیمه‌کاره');
  await page.keyboard.press('Escape');
  const ask = page.getByRole('dialog', { name: 'تغییرات ذخیره نشده' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'انصراف' }).click();
  await expect(ask).toBeHidden();
  await expect(form.getByLabel('عنوان').first()).toHaveValue('تسک نیمه‌کاره');

  // confirming discards and nothing is saved
  await form.getByLabel('عنوان').first().press('Escape');
  await ask.getByRole('button', { name: 'بستن بدون ذخیره' }).click();
  await expect(form).toBeHidden();
  await page.goto('/tasks');
  await expect(page.getByText('تسک نیمه‌کاره')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('mobile: records survive a restart, work offline, and double taps save once', async ({ page, context }) => {
  const errors = trackErrors(page);
  await openApp(page);
  await page.getByRole('button', { name: 'ثبت سریع' }).last().click();
  await page.getByRole('dialog').getByRole('button', { name: /درآمد/ }).click();
  const income = page.getByRole('dialog', { name: 'ثبت درآمد' });
  await income.getByLabel('مبلغ').fill('2750000');
  await income.getByLabel('شرح').fill('دریافتی آزمون موبایل');
  // an impatient double tap on save must not create two transactions
  await income.getByRole('button', { name: 'ذخیره' }).dblclick();
  await expect(income).toBeHidden();
  await page.goto('/finance/transactions');
  await expect(page.getByText('دریافتی آزمون موبایل').filter({ visible: true })).toHaveCount(1);
  expect(await storedTransactions(page, 'دریافتی آزمون موبایل')).toBe(1);

  // offline: the service worker (browser) / bundled assets (Android) serve the app, the database is local
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 30_000 });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect(page.getByText('دریافتی آزمون موبایل').filter({ visible: true })).toHaveCount(1);
  await page.goto('/dashboard');
  await expect(page.locator('button', { hasText: 'موجودی کل' })).toContainText(faMoney(2_750_000));
  await page.getByRole('button', { name: 'ثبت سریع' }).last().click();
  await page.getByRole('dialog').getByRole('button', { name: /تسک/ }).click();
  const task = page.getByRole('dialog', { name: 'تسک جدید' });
  await task.getByLabel('عنوان').first().fill('تسک آفلاین');
  await task.getByRole('button', { name: 'ذخیره' }).click();
  await expect(task).toBeHidden();
  await page.reload();
  await page.goto('/tasks');
  await expect(page.getByText('تسک آفلاین').first()).toBeVisible();
  await context.setOffline(false);
  expect(errors).toEqual([]);
});

test('mobile: controls are large enough to tap', async ({ page }) => {
  await openApp(page, 'demo');
  const bottom = page.getByRole('navigation', { name: 'منوی پایین' });
  for (const el of await bottom.locator('a, button').all()) expect((await el.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  // small icon buttons keep their look but answer to a 44px area
  const area = await page.getByRole('button', { name: 'اعلان‌ها' }).evaluate((el) => {
    const after = getComputedStyle(el, '::after');
    const r = el.getBoundingClientRect();
    return { w: r.width - parseFloat(after.left) - parseFloat(after.right), h: r.height - parseFloat(after.top) - parseFloat(after.bottom) };
  });
  expect(area.w).toBeGreaterThanOrEqual(43.5);
  expect(area.h).toBeGreaterThanOrEqual(43.5);
  // text fields are at least 16px so the page does not zoom when one takes focus
  await page.getByRole('button', { name: 'ثبت سریع' }).last().click();
  await page.getByRole('dialog').getByRole('button', { name: /تسک/ }).click();
  const size = await page.getByRole('dialog', { name: 'تسک جدید' }).getByLabel('عنوان').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThanOrEqual(16);
});
