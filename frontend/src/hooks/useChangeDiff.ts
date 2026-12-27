import { useCallback, useRef, useState } from 'react';
import { fetchChangeDiff } from '@/lib/api';
import { errorMessage } from '@/lib/format';
import type { ChangeDiffResult } from '@/types';

type OpenChange = { competitorId: string; diff: ChangeDiffResult | null };

/** The change that is open in the dialog. Its diff is null while it loads. */
export function useChangeDiff(onError: (message: string) => void) {
  const [opened, setOpened] = useState<OpenChange | null>(null);
  const latest = useRef(0);

  const close = useCallback(() => {
    latest.current++;
    setOpened(null);
  }, []);

  const open = useCallback(
    async (competitorId: string, changeId: string) => {
      // An answer that arrives after the dialog was closed, or another change was opened, is ignored
      const request = ++latest.current;
      onError('');
      setOpened({ competitorId, diff: null });
      try {
        const diff = await fetchChangeDiff(competitorId, changeId);
        if (request === latest.current) setOpened({ competitorId, diff });
      } catch (err: unknown) {
        if (request !== latest.current) return;
        setOpened(null);
        onError(errorMessage(err));
      }
    },
    [onError],
  );

  return { opened, open, close };
}
