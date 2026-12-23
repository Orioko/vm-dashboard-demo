import { useEffect, useState } from 'react';

import { requestJson } from '../api/requestJson';

interface RemoteState<T> {
  path: string;
  data: T;
}

// Loads a path, reloads it periodically or when `refreshKey` changes, and keeps the previous data meanwhile.
export function useRemote<T>(
  path: string,
  { refreshMs, refreshKey }: { refreshMs?: number; refreshKey?: unknown } = {},
) {
  const [loaded, setLoaded] = useState<RemoteState<T> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await requestJson<T>(path);
        if (!active) return;
        setLoaded({ path, data });
        setError(null);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Unknown error');
      }
    };

    void load();
    const timer = refreshMs ? setInterval(load, refreshMs) : undefined;
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [path, refreshMs, refreshKey]);

  return { data: loaded?.data ?? null, stale: loaded !== null && loaded.path !== path, error };
}
