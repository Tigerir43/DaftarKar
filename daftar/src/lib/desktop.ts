/**
 * Integration with the Windows desktop shell (Tauri). In a normal browser every function here is inert.
 */
export const isDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/**
 * Saves a text file through the native "Save as" dialog.
 * Resolves to false when the user cancels the dialog.
 */
export async function saveFileDesktop(fileName: string, contents: string): Promise<boolean> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<boolean>('save_file', { fileName, contents });
}
