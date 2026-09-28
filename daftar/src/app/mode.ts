import { getAppMode, setAppMode, type AppMode } from '@/db/db';

/** Switches between the real database and the separate demo database (full reload for a clean state). */
export function switchMode(mode: AppMode) {
  if (getAppMode() === mode) return;
  setAppMode(mode);
  window.location.assign('/dashboard');
}
