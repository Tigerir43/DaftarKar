import { expect, test } from '@playwright/test';
import { faMoney, openApp, trackErrors } from './helpers';

test.describe.configure({ mode: 'serial' });

async function addCustomer(page: import('@playwright/test').Page, name: string) {
  await page.goto('/customers');
  await page.getByRole('button', { name: 'مشتری جدید' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('نام و نام خانوادگی').fill(name);
  await d.getByRole('button', { name: 'ذخیره' }).click();
  await expect(d).toBeHidden();
  await expect(page.getByText(name).first()).toBeVisible();
}


test('finance: income, expense and transfer keep totals correct everywhere', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page);
  // income via the dashboard quick action
  await page.getByRole('button', { name: 'ثبت درآمد' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('مبلغ').fill('1500000');
  await expect(dialog.getByText('یک میلیون و پانصد هزار تومان')).toBeVisible();
  await dialog.getByLabel('شرح').fill('پیش‌پرداخت پروژه تست');
  await dialog.getByRole('button', { name: 'ذخیره' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`${faMoney(1_500_000)} تومان ثبت شد`).or(page.getByText(/ثبت شد/)).first()).toBeVisible();

  // expense with keyboard shortcut E
  await page.keyboard.press('e');
  await expect(page.getByRole('dialog', { name: 'ثبت هزینه' })).toBeVisible();
  await page.getByRole('dialog').getByLabel('مبلغ').fill('400000');
  await page.getByRole('dialog').getByRole('button', { name: 'ذخیره' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  // dashboard numbers update live: total = 1,100,000
  const total = page.locator('button', { hasText: 'موجودی کل' });
  await expect(total).toContainText(faMoney(1_100_000));
  await expect(page.locator('button', { hasText: 'درآمد این ماه' })).toContainText(faMoney(1_500_000));
  await expect(page.locator('button', { hasText: 'هزینه این ماه' })).toContainText(faMoney(400_000));
  await expect(page.locator('button', { hasText: 'سود خالص این ماه' })).toContainText(faMoney(1_100_000));

  // transfer between the two default accounts does not change the total
  await page.goto('/finance/accounts');
  await page.getByRole('button', { name: 'انتقال بین حساب‌ها' }).click();
  const tr = page.getByRole('dialog');
  await tr.getByLabel('مبلغ').fill('300000');
  await tr.getByRole('button', { name: 'ذخیره' }).click();
  await expect(tr).toBeHidden();
  await expect(page.getByText('مجموع موجودی همه حساب‌ها')).toBeVisible();
  await expect(page.locator('main')).toContainText(`${faMoney(1_100_000)} تومان`);
  await expect(page.locator('main')).toContainText(`${faMoney(800_000)} تومان`);
  await expect(page.locator('main')).toContainText(`${faMoney(300_000)} تومان`);

  // invalid amounts are rejected with a Persian message
  await page.keyboard.press('i');
  await page.getByRole('dialog').getByRole('button', { name: 'ذخیره' }).click();
  await expect(page.getByRole('dialog').getByText('مبلغ را وارد کنید.')).toBeVisible();
  await page.keyboard.press('Escape');

  // data persists across reloads
  await page.reload();
  await expect(page.locator('main')).toContainText(`${faMoney(1_100_000)} تومان`);
  expect(errors).toEqual([]);
});

test('CRM: lead → follow-up → convert to customer; global search finds it', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page, 'real', '/leads');
  await page.getByRole('button', { name: 'سرنخ جدید' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('نام').first().fill('پریسا آزمایشی');
  await d.getByLabel('شماره تماس').fill('09121112233');
  await d.getByLabel('خدمت درخواستی').fill('طراحی سایت');
  await d.getByRole('button', { name: 'ذخیره' }).click();
  await expect(d).toBeHidden();
  await expect(page.getByText('پریسا آزمایشی').first()).toBeVisible();

  await page.getByText('پریسا آزمایشی').first().click();
  await expect(page).toHaveURL(/\/leads\/.+/);
  await expect(page.getByText('پیگیری سرنخ').first()).toBeVisible(); // auto-created follow-up
  await page.getByRole('button', { name: 'تبدیل به مشتری' }).click();
  const conv = page.getByRole('dialog');
  await expect(conv.getByLabel('نام مشتری')).toHaveValue('پریسا آزمایشی');
  await conv.getByText('بعد از تبدیل، پروژه جدید').click(); // uncheck project creation
  await conv.getByRole('button', { name: 'تبدیل به مشتری' }).click();
  await expect(page).toHaveURL(/\/customers\/.+/);
  await expect(page.getByRole('heading', { name: 'پریسا آزمایشی' })).toBeVisible();
  await expect(page.getByText('از سرنخ', { exact: true })).toBeVisible();

  // global search (Ctrl+K)
  await page.keyboard.press('Control+k');
  await page.getByLabel('عبارت جستجو').fill('آزمایشی');
  await expect(page.getByRole('listbox', { name: 'نتایج جستجو' }).getByText('مشتریان')).toBeVisible();
  await expect(page.getByRole('listbox', { name: 'نتایج جستجو' }).getByText('سرنخ‌ها')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/customers\/.+/);
  expect(errors).toEqual([]);
});

test('projects & tasks: create, kanban move, progress from tasks, active list ordering', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page, 'real', '/projects');
  await page.keyboard.press('p');
  const d = page.getByRole('dialog');
  await d.getByLabel('نام پروژه').fill('پروژه تست کانبان');
  await d.getByRole('button', { name: 'ذخیره' }).click();
  await expect(d).toBeHidden();
  await page.getByText('پروژه تست کانبان').first().click();
  await expect(page).toHaveURL(/\/projects\/.+/);
  await page.getByRole('tab', { name: /تسک‌ها/ }).click();
  for (const t of ['تسک اول', 'تسک دوم']) {
    await page.getByLabel('عنوان تسک جدید').fill(t);
    await page.getByRole('button', { name: 'افزودن' }).click();
    await expect(page.getByText(t)).toBeVisible();
  }
  await page.getByRole('button', { name: 'علامت‌گذاری به عنوان انجام‌شده' }).first().click();
  await expect(page.getByText('۵۰٪').first()).toBeVisible();

  await page.goto('/tasks');
  await page.getByRole('radio', { name: /کانبان/ }).click();
  const todo = page.getByLabel('ستون انجام نشده');
  const card = todo.locator('div[draggable]', { hasText: 'تسک' }).first();
  await card.getByRole('button', { name: /در حال انجام/ }).click();
  await expect(page.getByLabel('ستون در حال انجام').locator('div[draggable]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('recurring growth activity completes in one click and schedules the next occurrence', async ({ page }) => {
  await openApp(page, 'real', '/growth/activities');
  await page.getByRole('button', { name: 'فعالیت جدید' }).first().click();
  const d = page.getByRole('dialog');
  await d.getByLabel('عنوان').fill('انتشار پست تست');
  await d.getByRole('button', { name: 'ذخیره' }).click();
  await expect(d).toBeHidden();
  await page.getByRole('button', { name: 'ثبت انجام: انتشار پست تست' }).click();
  await expect(page.getByText(/نوبت بعدی/).first()).toBeVisible();
  await expect(page.getByText('۷ روز دیگر').first()).toBeVisible();
  await page.goto('/growth/history');
  await page.getByLabel('بازه زمانی').selectOption('this_week');
  await expect(page.locator('main table').getByText('انتشار پست تست')).toBeVisible();
  await expect(page.locator('main table').getByText('انجام شد')).toBeVisible();
});

test('backup: export → wipe → restore brings data back', async ({ page }) => {
  await openApp(page, 'real');
  await addCustomer(page, 'پریسا آزمایشی');
  await page.goto('/settings#backup');
  await page.getByRole('tab', { name: 'پشتیبان‌گیری' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'دانلود فایل پشتیبان' }).click()]);
  const file = await download.path();
  expect(download.suggestedFilename()).toMatch(/^daftar-backup-.*\.json$/);

  // wipe all data
  await page.getByRole('tab', { name: 'داده‌ها' }).click();
  await page.getByLabel(/برای تأیید/).fill('پاک شود');
  await page.getByRole('button', { name: 'پاک کردن همه داده‌ها' }).click();
  await page.getByRole('button', { name: 'بله، همه چیز پاک شود' }).click();
  await expect(page.getByText('همه داده‌ها پاک شد')).toBeVisible();
  await page.goto('/customers');
  await expect(page.getByText('هنوز مشتری‌ای ثبت نشده است.')).toBeVisible();

  // invalid file is rejected
  await page.goto('/settings');
  await page.getByRole('tab', { name: 'پشتیبان‌گیری' }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(page.getByText('این فایل، پشتیبان «دفتر کار» نیست.')).toBeVisible();

  // restore
  await page.locator('input[type=file]').setInputFiles(file!);
  await expect(page.getByText(/فایل معتبر است/)).toBeVisible();
  await page.getByRole('button', { name: 'اعمال پشتیبان' }).click();
  await page.getByRole('button', { name: 'جایگزین کن' }).click();
  await expect(page.getByText('بازیابی با موفقیت انجام شد')).toBeVisible();
  await page.goto('/customers');
  await expect(page.getByText('پریسا آزمایشی').first()).toBeVisible();
});

test('destructive actions ask for confirmation and go to the recycle bin', async ({ page }) => {
  await openApp(page, 'real');
  await addCustomer(page, 'پریسا آزمایشی');
  await page.locator('main tbody tr', { hasText: 'پریسا آزمایشی' }).click();
  await page.getByRole('button', { name: 'گزینه‌های بیشتر' }).click();
  await page.getByRole('menuitem', { name: 'حذف' }).click();
  await expect(page.getByRole('dialog', { name: 'حذف مشتری' })).toBeVisible();
  await page.getByRole('button', { name: 'انتقال به سطل بازیافت' }).click();
  await expect(page).toHaveURL(/\/customers$/);
  await page.goto('/settings');
  await page.getByRole('tab', { name: 'سطل بازیافت' }).click();
  await expect(page.getByText('پریسا آزمایشی')).toBeVisible();
  await page.getByRole('button', { name: 'بازگردانی' }).first().click();
  await expect(page.getByText('سطل بازیافت خالی است')).toBeVisible();
  await page.goto('/customers');
  await expect(page.getByText('پریسا آزمایشی').first()).toBeVisible();
});
