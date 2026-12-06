import { useEffect, useState } from 'react';
import { installedVersion } from '@/platform/app';

/** The installed app's version, or null while it is being read and in a browser. */
export function useAppVersion(): string | null {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void installedVersion().then((v) => alive && setVersion(v));
    return () => {
      alive = false;
    };
  }, []);
  return version;
}
