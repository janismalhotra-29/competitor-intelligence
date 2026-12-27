import { useEffect } from 'react';

/** Runs `load` now, and then again and again as long as the page is open. `load` has to keep its identity. */
export function usePolling(load: () => Promise<void>, intervalMs: number) {
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), intervalMs);
    return () => clearInterval(timer);
  }, [load, intervalMs]);
}
