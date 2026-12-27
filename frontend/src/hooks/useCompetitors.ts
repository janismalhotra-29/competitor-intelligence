import { useCallback, useRef, useState } from 'react';
import { addCompetitor, collectSnapshot, deleteCompetitor, fetchChanges, fetchCompetitors, fetchPriceHistory, fetchPricingPlans, fetchSnapshots } from '@/lib/api';
import { errorMessage } from '@/lib/format';
import type { Change, Competitor, PriceRecord, PricingPlan, Snapshot } from '@/types';
import { usePolling } from './usePolling';

export type CheckResult =
  | { outcome: 'changed'; changeId: string }
  | { outcome: 'same' | 'first' | 'pending' }
  | { outcome: 'failed'; reason: string };

/** One entry per competitor, by its id */
type ById<T> = Record<string, T>;

const REFRESH_MS = 15_000;
const CHECK_ATTEMPTS = 12;
const CHECK_INTERVAL_MS = 1000;

function readFailure(metadata?: string | null): string {
  try {
    const details = JSON.parse(metadata || '{}');
    if (details.httpStatus) return `The site answered with error ${details.httpStatus}.`;
    if (/robots/i.test(details.error)) return 'The site asks not to be checked automatically (robots.txt).';
    return details.error || 'The page could not be read.';
  } catch {
    return 'The page could not be read.';
  }
}

/** All competitors with everything known about them. Refreshes itself, as the nightly check runs without the dashboard. */
export function useCompetitors() {
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  const [snapshotsMap, setSnapshotsMap] = useState<ById<Snapshot[]>>({});
  const [changesMap, setChangesMap] = useState<ById<Change[]>>({});
  const [pricingMap, setPricingMap] = useState<ById<PricingPlan[]>>({});
  const [priceHistoryMap, setPriceHistoryMap] = useState<ById<PriceRecord[]>>({});
  const [loading, setLoading] = useState(true);
  // True once everything about every competitor has arrived, or failed to
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [collectingMap, setCollectingMap] = useState<ById<boolean>>({});

  /** What can't be loaded keeps its last value, and is tried again at the next refresh. */
  const loadDetails = useCallback(async (id: string) => {
    const load = async <T>(fetchIt: (id: string) => Promise<T>, setMap: React.Dispatch<React.SetStateAction<ById<T>>>) => {
      const data = await fetchIt(id);
      setMap((prev) => ({ ...prev, [id]: data }));
    };
    await Promise.allSettled([
      load(fetchSnapshots, setSnapshotsMap),
      load(fetchChanges, setChangesMap),
      load(fetchPricingPlans, setPricingMap),
      load(fetchPriceHistory, setPriceHistoryMap),
    ]);
  }, []);

  const loadAll = useCallback(async () => {
    const list = await fetchCompetitors();
    setCompetitors(list);
    setLoading(false);
    await Promise.all(list.map((c) => loadDetails(c.id)));
    setReady(true);
  }, [loadDetails]);

  const hasLoaded = useRef(false);
  const refresh = useCallback(async () => {
    try {
      await loadAll();
      if (!hasLoaded.current) setError('');
      hasLoaded.current = true;
    } catch (err: unknown) {
      // Only news while there is nothing to show yet; later on, the next refresh will probably work
      if (!hasLoaded.current) setError(errorMessage(err));
      setLoading(false);
    }
  }, [loadAll]);
  usePolling(refresh, REFRESH_MS);

  /** Throws when the address is refused, so that the form can say why. */
  const addCompetitorMutation = async (url: string): Promise<Competitor> => {
    setAdding(true);
    setError('');
    try {
      const competitor = await addCompetitor(url);
      await loadAll();
      return competitor;
    } finally {
      setAdding(false);
    }
  };

  const deleteCompetitorMutation = async (id: string) => {
    try {
      await deleteCompetitor(id);
      await loadAll();
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  };

  /** The backend compares the versions after it replies, so its result has to be waited for. */
  const waitForChange = async (competitorId: string, snapshotId: string): Promise<Change | undefined> => {
    for (let attempt = 0; attempt < CHECK_ATTEMPTS; attempt++) {
      const change = (await fetchChanges(competitorId)).find((c) => c.newSnapshotId === snapshotId);
      if (change) return change;
      await new Promise((resolve) => setTimeout(resolve, CHECK_INTERVAL_MS));
    }
  };

  /** Checks a page now and waits for the outcome, so the person can be told what happened. */
  const checkMutation = async (id: string): Promise<CheckResult> => {
    setCollectingMap((prev) => ({ ...prev, [id]: true }));
    try {
      const snapshot = await collectSnapshot(id);
      const isRead = snapshot.status === 'SUCCESS';
      const change = isRead ? await waitForChange(id, snapshot.id) : undefined;
      await loadDetails(id);

      if (!isRead) return { outcome: 'failed', reason: readFailure(snapshot.metadata) };
      if (!change) return { outcome: 'pending' };
      if (change.hasChanges) return { outcome: 'changed', changeId: change.id };
      return { outcome: change.oldSnapshotId ? 'same' : 'first' };
    } catch (err: unknown) {
      return { outcome: 'failed', reason: errorMessage(err) };
    } finally {
      setCollectingMap((prev) => ({ ...prev, [id]: false }));
    }
  };

  return {
    queries: { competitors, snapshotsMap, changesMap, pricingMap, priceHistoryMap, loading, ready, error },
    mutations: { addCompetitorMutation, deleteCompetitorMutation, checkMutation, adding, collectingMap },
    setError,
  };
}
