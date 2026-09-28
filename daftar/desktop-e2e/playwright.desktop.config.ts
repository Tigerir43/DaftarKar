import { defineConfig } from '@playwright/test';

/**
 * End-to-end checks of the *installed* Windows desktop app (not the browser build).
 * The spec launches the installed daftar.exe itself and drives its WebView2 window over CDP.
 * Run on Windows after installing:  DAFTAR_EXE=<path to daftar.exe> npx playwright test -c desktop-e2e/playwright.desktop.config.ts
 */
export default defineConfig({
  testDir: '.',
  testMatch: /.*\.desktop\.ts/,
  timeout: 120_000,
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
});
