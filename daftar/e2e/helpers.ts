import { expect, type Page } from '@playwright/test';

/** Collects runtime errors so tests can assert the app produced none. */
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

export async function openApp(page: Page, mode: 'real' | 'demo' = 'real', path = '/dashboard') {
  await page.goto('/dashboard');
  await page.evaluate((m) => localStorage.setItem('daftar.mode', m), mode);
  await page.goto(path);
  await expect(page.locator('main h1').first()).toBeVisible({ timeout: 20_000 });
}

export const ROUTES = [
  '/dashboard',
  '/finance',
  '/finance/transactions',
  '/finance/accounts',
  '/finance/income',
  '/finance/expenses',
  '/finance/receivables',
  '/finance/payables',
  '/finance/installments',
  '/customers',
  '/leads',
  '/follow-ups',
  '/projects',
  '/projects/active',
  '/tasks',
  '/calendar',
  '/reminders',
  '/growth',
  '/growth/activities',
  '/growth/history',
  '/advertising',
  '/advertising/campaigns',
  '/advertising/channels',
  '/ideas',
  '/ai-tools',
  '/notes',
  '/reports',
  '/reports/financial',
  '/reports/customers',
  '/reports/projects',
  '/reports/marketing',
  '/reports/growth',
  '/settings',
  '/about',
  '/privacy',
];

/** The persian-digit money text rendered for a number, e.g. 1500000 → "۱٬۵۰۰٬۰۰۰". */
export function faMoney(n: number) {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '٬').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}
