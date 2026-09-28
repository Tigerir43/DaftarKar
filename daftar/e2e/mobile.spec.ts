import { expect, test } from '@playwright/test';
import { openApp, trackErrors } from './helpers';

test('mobile: bottom navigation, FAB quick add and no horizontal overflow', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page, 'demo');
  const bottom = page.getByRole('navigation', { name: 'منوی پایین' });
  await expect(bottom).toBeVisible();
  for (const label of ['داشبورد', 'مالی', 'پروژه‌ها', 'تسک‌ها', 'بیشتر']) await expect(bottom.getByText(label)).toBeVisible();
  for (const route of ['/dashboard', '/finance', '/finance/transactions', '/projects/active', '/tasks', '/customers', '/calendar', '/reports/financial', '/settings']) {
    await page.goto(route);
    await expect(page.locator('main h1').first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, route).toBeLessThanOrEqual(1);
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
