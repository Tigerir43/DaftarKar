import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { toUserMessage } from '@/lib/errors';

/**
 * Runs an async action at most once at a time (ignores repeat clicks / Enter presses while it runs)
 * and reports failures as a Persian toast. Used by inline quick-add forms and one-click actions.
 */
export function useBusyAction() {
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<unknown>, success?: string): Promise<boolean> {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    try {
      await action();
      if (success) toast.success(success);
      return true;
    } catch (e) {
      toast.error(toUserMessage(e));
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return { busy, run };
}

const pendingKeys = new Set<string>();

/** Module-level variant for list rows: one in-flight action per key (e.g. per growth activity). */
export async function runOncePerKey(key: string, action: () => Promise<unknown>): Promise<void> {
  if (pendingKeys.has(key)) return;
  pendingKeys.add(key);
  try {
    await action();
  } finally {
    pendingKeys.delete(key);
  }
}
