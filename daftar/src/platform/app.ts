import { logger } from '@/lib/logger';
import { isNativeShell } from './env';

/**
 * The version of the installed app as the native shell reports it: on Android the versionName of the APK
 * (from tauri.android.conf.json), on Windows the installer's version (tauri.conf.json). Null in a browser,
 * where there is no installed package to ask.
 */
export async function installedVersion(): Promise<string | null> {
  if (!isNativeShell) return null;
  try {
    const { getVersion } = await import('@tauri-apps/api/app');
    return await getVersion();
  } catch (e) {
    logger.warn('خواندن نسخه برنامه ممکن نشد', e);
    return null;
  }
}
