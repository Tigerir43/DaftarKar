/**
 * Where the app is running. The same React application ships three ways:
 *  - in a browser (installable PWA),
 *  - inside the Windows desktop shell (Tauri + WebView2),
 *  - inside the Android app (Tauri + the system WebView).
 * Everything platform-specific lives in this folder; pages and services never test the platform themselves.
 */
const hasWindow = typeof window !== 'undefined';

/** Inside either native shell (desktop or Android). */
export const isNativeShell = hasWindow && '__TAURI_INTERNALS__' in window;

export const isAndroidApp = isNativeShell && /Android/i.test(navigator.userAgent);

export const isDesktopApp = isNativeShell && !isAndroidApp;
