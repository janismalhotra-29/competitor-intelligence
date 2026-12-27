import { useState, useCallback, useEffect, useRef } from 'react';
import { fetchCompetitors, addCompetitor as apiAddCompetitor, deleteCompetitor as apiDeleteCompetitor, triggerCollection as apiTriggerCollection, getSnapshots as apiGetSnapshots, getChanges as apiGetChanges, fetchChangeDiff, fetchPricingPlans, fetchExecutiveReport, fetchPriceHistory } from '@/lib/api';
import type { Competitor, Snapshot, Change, ChangeDiffResult, PriceRecord, PricingPlan } from '@/types';

export type CheckResult =
  | { outcome: 'changed'; changeId: string }
  | { outcome: 'same' | 'first' | 'pending' }
  | { outcome: 'failed'; reason: string };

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

export function useCompetitors() {
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  const [loading, setLoading] = useState(true);
  // True once every competitor's snapshots, changes and plans have arrived, or failed to
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [collectingMap, setCollectingMap] = useState<Record<string, boolean>>({});
  const [snapshotsMap, setSnapshotsMap] = useState<Record<string, Snapshot[]>>({});
  const [changesMap, setChangesMap] = useState<Record<string, Change[]>>({});
  const [pricingMap, setPricingMap] = useState<Record<string, PricingPlan[]>>({});
  const [priceHistoryMap, setPriceHistoryMap] = useState<Record<string, PriceRecord[]>>({});
  const [selectedDiff, setSelectedDiff] = useState<ChangeDiffResult | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const diffRequest = useRef(0);

  // === QUERIES (Read-only) ===
  const loadCompetitors = useCallback(async () => {
    try {
      const data = await fetchCompetitors();
      setCompetitors(data);
      if (Array.isArray(data)) {
        data.forEach((c) => {
          apiGetSnapshots(c.id).then((snaps) => setSnapshotsMap((prev) => ({ ...prev, [c.id]: snaps }))).catch(() => {});
          apiGetChanges(c.id).then((chgs) => setChangesMap((prev) => ({ ...prev, [c.id]: chgs }))).catch(() => {});
          fetchPricingPlans(c.id).then((prc) => setPricingMap((prev) => ({ ...prev, [c.id]: prc }))).catch(() => {});
          fetchPriceHistory(c.id).then((records) => setPriceHistoryMap((prev) => ({ ...prev, [c.id]: records }))).catch(() => {});
        });
      }
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    let isMounted = true;
    fetchCompetitors()
      .then((data) => {
        if (isMounted) {
          setCompetitors(data);
          setLoading(false);
          if (Array.isArray(data)) {
            const details = data.map((c) => {
              const snapshots = apiGetSnapshots(c.id).then((snaps) => {
                if (isMounted) setSnapshotsMap((prev) => ({ ...prev, [c.id]: snaps }));
              }).catch(() => {});
              const changes = apiGetChanges(c.id).then((chgs) => {
                if (isMounted) setChangesMap((prev) => ({ ...prev, [c.id]: chgs }));
              }).catch(() => {});
              const plans = fetchPricingPlans(c.id).then((prc) => {
                if (isMounted) setPricingMap((prev) => ({ ...prev, [c.id]: prc }));
              }).catch(() => {});
              fetchPriceHistory(c.id).then((records) => {
                if (isMounted) setPriceHistoryMap((prev) => ({ ...prev, [c.id]: records }));
              }).catch(() => {});
              return Promise.all([snapshots, changes, plans]);
            });
            void Promise.all(details).then(() => isMounted && setReady(true));
          }
        }
      })
      .catch((err: unknown) => {
        if (isMounted) {
          if (err instanceof Error) setError(err.message);
          else setError(String(err));
          setLoading(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const loadSnapshots = useCallback(async (id: string) => {
    try {
      const data = await apiGetSnapshots(id);
      setSnapshotsMap(prev => ({ ...prev, [id]: data }));
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError(String(err));
    }
  }, []);

  const loadChanges = useCallback(async (id: string) => {
    try {
      const data = await apiGetChanges(id);
      setChangesMap(prev => ({ ...prev, [id]: data }));
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError(String(err));
    }
  }, []);

  const loadChangeDiff = useCallback(async (competitorId: string, changeId: string) => {
    // Ignore a response that arrives after the dialog was closed or another change was opened
    const request = ++diffRequest.current;
    setSelectedDiff(null);
    setDiffLoading(true);
    setError('');
    try {
      const data = await fetchChangeDiff(competitorId, changeId);
      if (request === diffRequest.current) setSelectedDiff(data);
    } catch (err: unknown) {
      if (request === diffRequest.current) setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (request === diffRequest.current) setDiffLoading(false);
    }
  }, []);

  const closeDiffModal = useCallback(() => {
    diffRequest.current++;
    setDiffLoading(false);
    setSelectedDiff(null);
  }, []);

  const loadPricing = useCallback(async (id: string) => {
    try {
      const [plans, records] = await Promise.all([fetchPricingPlans(id), fetchPriceHistory(id)]);
      setPricingMap(prev => ({ ...prev, [id]: plans }));
      setPriceHistoryMap(prev => ({ ...prev, [id]: records }));
    } catch {
      // ignore background error
    }
  }, []);

  const downloadReport = useCallback(async (id: string, url: string) => {
    try {
      const report = await fetchExecutiveReport(id);
      const blob = new Blob([report.reportMarkdown], { type: 'text/markdown;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      const cleanUrl = url.replace(/https?:\/\//, '').replace(/[^a-zA-Z0-9]/g, '_');
      link.download = `intelligence_report_${cleanUrl}.md`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError(String(err));
    }
  }, []);

  // === MUTATIONS (Write-only) ===
  const addCompetitorMutation = async (url: string) => {
    setAdding(true);
    setError('');
    try {
      const competitor: Competitor = await apiAddCompetitor(url);
      await loadCompetitors();
      return competitor;
    } catch (err: unknown) {
      // Shown next to the form that caused it, not as a page-level error
      throw err instanceof Error ? err : new Error(String(err));
    } finally {
      setAdding(false);
    }
  };

  const deleteCompetitorMutation = async (id: string) => {
    try {
      await apiDeleteCompetitor(id);
      await loadCompetitors();
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError(String(err));
    }
  };

  /** Checks a page now and waits for the outcome, so the person can be told what happened. */
  const checkMutation = async (id: string): Promise<CheckResult> => {
    setCollectingMap((prev) => ({ ...prev, [id]: true }));
    try {
      const snapshot = await apiTriggerCollection(id);
      if (snapshot.status !== 'SUCCESS') {
        await loadSnapshots(id);
        return { outcome: 'failed', reason: readFailure(snapshot.metadata) };
      }

      // The backend compares the versions after it replies
      for (let attempt = 0; attempt < CHECK_ATTEMPTS; attempt++) {
        const changes: Change[] = await apiGetChanges(id);
        const change = changes.find((c) => c.newSnapshotId === snapshot.id);
        if (change) {
          setChangesMap((prev) => ({ ...prev, [id]: changes }));
          await Promise.all([loadSnapshots(id), loadPricing(id)]);
          if (change.hasChanges) return { outcome: 'changed', changeId: change.id };
          return { outcome: change.oldSnapshotId ? 'same' : 'first' };
        }
        await new Promise((resolve) => setTimeout(resolve, CHECK_INTERVAL_MS));
      }
      await loadSnapshots(id);
      return { outcome: 'pending' };
    } catch (err: unknown) {
      return { outcome: 'failed', reason: err instanceof Error ? err.message : String(err) };
    } finally {
      setCollectingMap((prev) => ({ ...prev, [id]: false }));
    }
  };

  // Auto-refreshing UI via polling
  useEffect(() => {
    const intervalId = setInterval(async () => {
      // Reload competitors list
      const latestCompetitors = await fetchCompetitors().catch(() => null);
      if (latestCompetitors) {
        setCompetitors(latestCompetitors);
        
        // For each competitor we already have expanded, reload their details
        for (const comp of latestCompetitors) {
          if (snapshotsMap[comp.id] || changesMap[comp.id]) {
            apiGetSnapshots(comp.id)
              .then(data => setSnapshotsMap(prev => ({ ...prev, [comp.id]: data })))
              .catch(() => {});
            apiGetChanges(comp.id)
              .then(data => setChangesMap(prev => ({ ...prev, [comp.id]: data })))
              .catch(() => {});
            fetchPricingPlans(comp.id)
              .then(data => setPricingMap(prev => ({ ...prev, [comp.id]: data })))
              .catch(() => {});
          }
        }
      }
    }, 15000); // poll every 15 seconds

    return () => clearInterval(intervalId);
  }, [snapshotsMap, changesMap]); // Depend on the maps to know which competitors to refresh

  return {
    queries: {
      ready,
      competitors,
      loading,
      error,
      loadCompetitors,
      loadSnapshots,
      loadChanges,
      loadPricing,
      pricingMap,
      priceHistoryMap,
      snapshotsMap,
      changesMap,
      selectedDiff,
      diffLoading,
      loadChangeDiff,
      closeDiffModal,
      downloadReport,
    },
    mutations: {
      addCompetitorMutation,
      deleteCompetitorMutation,
      checkMutation,
      adding,
      collectingMap,
    },
    setError,
  };
}
