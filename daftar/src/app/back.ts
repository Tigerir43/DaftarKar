/**
 * What the Android back button does, in order:
 *  1. closes the top-most layer (a form, dialog, menu, picker or the navigation drawer) — a form with
 *     unsaved changes asks before closing (see FormModal);
 *  2. otherwise goes back one screen inside the app;
 *  3. on the first screen, asks for a second press and then leaves the app.
 * Kept free of React and of the platform so the order can be unit-tested.
 */
export interface BackEnvironment {
  /** True when a layer was open and has been asked to close. */
  closeTopLayer(): boolean;
  /** Number of in-app screens behind the current one. */
  historyDepth(): number;
  goBack(): void;
  path(): string;
  goHome(): void;
  /** Tells the user that one more press leaves the app. */
  announceExit(): void;
  exit(): void;
  now(): number;
}

export const HOME_PATH = '/dashboard';
export const EXIT_CONFIRM_MS = 2000;

export function createBackHandler(env: BackEnvironment): () => void {
  let lastExitPress = -Infinity;
  return () => {
    if (env.closeTopLayer()) return;
    if (env.historyDepth() > 0) return env.goBack();
    if (env.path() !== HOME_PATH) return env.goHome();
    const t = env.now();
    if (t - lastExitPress <= EXIT_CONFIRM_MS) return env.exit();
    lastExitPress = t;
    env.announceExit();
  };
}

const LAYER_SELECTOR = '[role="dialog"], [role="alertdialog"], [role="menu"], [data-radix-popper-content-wrapper]';

/**
 * Closes the top-most open layer the same way the Escape key does, so every layer keeps its own closing
 * rules (focus return, unsaved-changes prompt, "busy" lock) without knowing about Android.
 */
export function closeTopLayerInDom(doc: Document = document): boolean {
  if (!doc.querySelector(LAYER_SELECTOR)) return false;
  const target = doc.activeElement instanceof HTMLElement ? doc.activeElement : doc.body;
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  return true;
}
