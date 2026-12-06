/**
 * «درباره ما» and the privacy policy: the developer link can only point at the official site, both pages
 * render what they must (and no invented contact details), and the facts the policy states are checked
 * against the project files they depend on, so the text cannot silently drift from the implementation.
 */
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { DEVELOPER, displayAddress, officialSiteHref } from '@/app/developer';
import { installedVersion } from '@/platform/app';
import { NOTIFICATION_HORIZON_DAYS } from '@/domain/notificationPlan';
import { listSnapshots, takeSnapshot } from '@/services/backup';
import { freshDb } from '@/test/helpers';
import About from '../About';
import Privacy from '../Privacy';
// the project files the policy's statements depend on, read as text
import manifest from '../../../../src-tauri/gen/android/app/src/main/AndroidManifest.xml?raw';
import extractionRules from '../../../../src-tauri/gen/android/app/src/main/res/xml/data_extraction_rules.xml?raw';
import gradle from '../../../../src-tauri/gen/android/app/build.gradle.kts?raw';
import cargo from '../../../../src-tauri/Cargo.toml?raw';
import tauriConf from '../../../../src-tauri/tauri.conf.json?raw';
import packageJson from '../../../../package.json?raw';

function renderAt(path: '/about' | '/privacy') {
  const router = createMemoryRouter(
    [
      { path: '/about', element: <About /> },
      { path: '/privacy', element: <Privacy /> },
    ],
    { initialEntries: [path] },
  );
  return render(<RouterProvider router={router} />);
}

describe('developer website link', () => {
  it('accepts only the official https address', () => {
    expect(officialSiteHref(DEVELOPER.website)).toBe('https://soradigital.ir/');
    expect(displayAddress(officialSiteHref(DEVELOPER.website)!)).toBe('soradigital.ir');
    for (const bad of [
      'http://soradigital.ir',
      'https://soradigital.ir.evil.example',
      'https://evil.example/soradigital.ir',
      'https://www.evil.example/?u=https://soradigital.ir',
      'https://user:pass@soradigital.ir',
      'https://soradigital.ir:8443',
      'javascript:alert(1)',
      'soradigital.ir',
      '',
    ]) {
      expect(officialSiteHref(bad), bad).toBeNull();
    }
  });

  it('reports no installed version in a browser', async () => {
    expect(await installedVersion()).toBeNull();
  });
});

describe('about page', () => {
  it('names the app and the developer, links the official site and the privacy policy', () => {
    const { container } = renderAt('/about');
    expect(screen.getByRole('heading', { level: 1, name: 'درباره دفتر کار' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'دفتر کار چیست؟' })).toBeInTheDocument();
    expect(container).toHaveTextContent('سورا دیجیتال (Sora Digital) طراحی و توسعه داده شده است');
    const site = screen.getByRole('link', { name: /soradigital\.ir/ });
    expect(site).toHaveAttribute('href', 'https://soradigital.ir/');
    expect(site).toHaveAttribute('target', '_blank');
    expect(site.getAttribute('rel')).toContain('noopener');
    expect(screen.getByRole('link', { name: /سیاست حریم خصوصی/ })).toHaveAttribute('href', '/privacy');
    // nothing invented: no e-mail, phone or other site
    expect(container.querySelectorAll('a[href^="mailto:"], a[href^="tel:"]')).toHaveLength(0);
    expect([...container.querySelectorAll('a[href^="http"]')].every((a) => a.getAttribute('href') === 'https://soradigital.ir/')).toBe(true);
    // the browser build has no installed package version to show
    expect(screen.queryByTestId('app-version')).toBeNull();
  });

  it('opens the privacy policy and links back', () => {
    renderAt('/about');
    fireEvent.click(screen.getByRole('link', { name: /سیاست حریم خصوصی/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'سیاست حریم خصوصی دفتر کار' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'درباره دفتر کار' }));
    expect(screen.getByRole('heading', { level: 1, name: 'درباره دفتر کار' })).toBeInTheDocument();
  });
});

describe('privacy policy page', () => {
  it('has every required section, a dated header and only the official site as contact', () => {
    const { container } = renderAt('/privacy');
    const sections = screen.getAllByRole('region').map((r) => within(r).getByRole('heading', { level: 2 }).textContent);
    expect(sections).toEqual([
      '۱. اطلاعاتی که در برنامه ذخیره می‌شود',
      '۲. محل ذخیره اطلاعات',
      '۳. حساب کاربری و ثبت‌نام',
      '۴. اینترنت و سرویس‌های دیگران',
      '۵. اعلان‌ها و یادآوری‌ها',
      '۶. پشتیبان‌گیری و از دست رفتن اطلاعات',
      '۷. اشتراک‌گذاری اطلاعات و تبلیغات',
      '۸. حریم خصوصی کودکان',
      '۹. امنیت',
      '۱۰. اختیارات شما و راه تماس',
      '۱۱. تغییرات این سیاست',
    ]);
    expect(container).toHaveTextContent('آخرین به‌روزرسانی');
    expect(screen.getByRole('link', { name: /soradigital\.ir/ })).toHaveAttribute('href', 'https://soradigital.ir/');
    expect(container.querySelectorAll('a[href^="mailto:"], a[href^="tel:"]')).toHaveLength(0);
  });
});

/** Each test pins one statement of the policy to the code or configuration that makes it true. */
describe('the policy matches the implementation', () => {
  it('«no INTERNET permission», «only the notification permission»', () => {
    const requested = [...manifest.matchAll(/<uses-permission\s+android:name="([^"]+)"(?![^>]*tools:node="remove")/g)].map((m) => m[1]);
    expect(requested).toEqual([]); // the only one, POST_NOTIFICATIONS, comes from the notification plugin
    expect(manifest).not.toMatch(/android\.permission\.INTERNET/);
    expect(gradle).not.toMatch(/firebase|play-services|gms|analytics|crashlytics|sentry|ads/i);
  });

  it('«system cloud backup and device transfer are off»', () => {
    expect(manifest).toContain('android:allowBackup="false"');
    expect(manifest).toContain('android:dataExtractionRules="@xml/data_extraction_rules"');
    for (const part of ['cloud-backup', 'device-transfer']) {
      const block = new RegExp(`<${part}>([\\s\\S]*?)</${part}>`).exec(extractionRules)?.[1] ?? '';
      for (const domain of ['root', 'file', 'database', 'sharedpref', 'external']) expect(block, `${part}/${domain}`).toContain(`<exclude domain="${domain}" />`);
    }
  });

  it('«no analytics, advertising or tracking libraries» and no network client', () => {
    const pkg = JSON.parse(packageJson) as { dependencies: Record<string, string> };
    const deps = Object.keys(pkg.dependencies);
    expect(deps.filter((d) => /analytic|firebase|sentry|bugsnag|datadog|mixpanel|amplitude|segment|posthog|gtag|ads|track|axios|socket/i.test(d))).toEqual([]);
    expect(cargo).not.toMatch(/reqwest|ureq|hyper|tauri-plugin-(http|upload|websocket|opener|shell)/);
    const csp = (JSON.parse(tauriConf) as { app: { security: { csp: string } } }).app.security.csp;
    expect(/connect-src ([^;]*)/.exec(csp)?.[1]).toBe("'self' ipc: http://ipc.localhost");
  });

  it('«notifications are off until you turn them on» and «up to 90 days ahead»', async () => {
    const db = await freshDb();
    expect((await db.app_settings.toArray())[0]?.systemNotifications).toBe(false);
    expect(NOTIFICATION_HORIZON_DAYS).toBe(90);
  });

  it('«only the last three automatic copies are kept»', async () => {
    await freshDb();
    for (let i = 0; i < 5; i++) await takeSnapshot(`آزمون ${i}`);
    expect(await listSnapshots()).toHaveLength(3);
  });
});
