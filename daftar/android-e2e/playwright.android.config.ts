import { defineConfig } from '@playwright/test';

/**
 * End-to-end checks of the Android app on a connected device or emulator (not the browser build).
 * Needs `adb` on PATH and a debuggable build installed (or DAFTAR_APK pointing at one):
 *
 *   npx tauri android build --debug --apk --target x86_64
 *   DAFTAR_APK=<path to the apk> npm run test:android
 *
 * The tests use the app's real database on that device: run them on an emulator or a test phone only.
 */
export default defineConfig({
  testDir: '.',
  testMatch: /.*\.android\.ts/,
  timeout: 300_000,
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
});
