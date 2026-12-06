import { isAndroidApp, isNativeShell } from './env';

/**
 * Saves a text file where the user chooses.
 *  - Windows: the native "Save as" dialog.
 *  - Android: the system document picker (Storage Access Framework) — any folder or cloud provider the
 *    user picks, with no storage permission.
 *  - Browser: a normal download.
 * Resolves to false when the user cancels the native dialog.
 */
export async function saveTextFile(fileName: string, contents: string, mime = 'text/plain;charset=utf-8'): Promise<boolean> {
  if (isNativeShell) {
    // a WebView has no download bar: both shells write the file through the same native command
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<boolean>('save_file', { fileName, contents });
  }
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/**
 * `accept` for a file input that picks a JSON backup. Android's document picker greys out files whose
 * provider reports a generic type (a `.json` in Downloads is often `application/octet-stream`), so the
 * Android app does not filter: the file's content is validated after it is read anyway.
 */
export const BACKUP_FILE_ACCEPT: string | undefined = isAndroidApp ? undefined : 'application/json,.json';
