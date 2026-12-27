import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '@/lib/api';
import type { Change, Snapshot } from '@/types';
import { useCompetitors } from './useCompetitors';

vi.mock('@/lib/api');

const acme = { id: 'acme', url: 'https://acme.example', createdAt: '' };
const change = (hasChanges: boolean, oldSnapshotId: string | null = 's1') => ({ id: 'c2', newSnapshotId: 's2', oldSnapshotId, hasChanges }) as Change;

/** Everything is loaded, and the next check is saved as snapshot s2 */
async function open() {
  const { result } = renderHook(() => useCompetitors());
  await waitFor(() => expect(result.current.queries.ready).toBe(true));
  return result;
}

describe('useCompetitors', () => {
  beforeEach(() => {
    vi.mocked(api.fetchCompetitors).mockResolvedValue([acme]);
    vi.mocked(api.fetchSnapshots).mockResolvedValue([]);
    vi.mocked(api.fetchChanges).mockResolvedValue([]);
    vi.mocked(api.fetchPricingPlans).mockResolvedValue([]);
    vi.mocked(api.fetchPriceHistory).mockResolvedValue([]);
    vi.mocked(api.collectSnapshot).mockResolvedValue({ id: 's2', status: 'SUCCESS' } as Snapshot);
  });
  afterEach(() => vi.resetAllMocks());

  it('is ready even when a part of a competitor could not be loaded', async () => {
    vi.mocked(api.fetchPricingPlans).mockRejectedValue(new Error('Too busy'));
    const result = await open();
    expect(result.current.queries).toMatchObject({ competitors: [acme], changesMap: { acme: [] }, pricingMap: {}, error: '' });
  });

  it('says when the backend cannot be reached', async () => {
    vi.mocked(api.fetchCompetitors).mockRejectedValue(new Error('Failed to fetch'));
    const { result } = renderHook(() => useCompetitors());
    await waitFor(() => expect(result.current.queries).toMatchObject({ loading: false, ready: false, error: 'Failed to fetch' }));
  });

  it.each([
    ['a change', change(true), { outcome: 'changed', changeId: 'c2' }],
    ['no change', change(false), { outcome: 'same' }],
    ['the first check', change(false, null), { outcome: 'first' }],
  ])('tells the outcome of a check: %s', async (_, found, outcome) => {
    const result = await open();
    vi.mocked(api.fetchChanges).mockResolvedValue([found]);
    await act(async () => expect(await result.current.mutations.checkMutation('acme')).toEqual(outcome));
    expect(result.current.queries.changesMap.acme).toEqual([found]);
    expect(result.current.mutations.collectingMap.acme).toBe(false);
  });

  it('explains why a page could not be read', async () => {
    const result = await open();
    vi.mocked(api.collectSnapshot).mockResolvedValue({ id: 's2', status: 'FAILED', metadata: '{"httpStatus":404}' } as Snapshot);
    await act(async () => expect(await result.current.mutations.checkMutation('acme')).toEqual({ outcome: 'failed', reason: 'The site answered with error 404.' }));
  });
});
