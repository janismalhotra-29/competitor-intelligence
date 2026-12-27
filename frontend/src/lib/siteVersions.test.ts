import { describe, expect, it } from 'vitest';
import type { Change, Competitor, PriceRecord, PricingPlan, Snapshot } from '@/types';
import { siteVersions } from './siteVersions';

const acme: Competitor = { id: 'acme', url: 'https://acme.example', createdAt: '' };
const snapshot = (id: string, screenshotUrl: string | null = `/${id}.png`, status = 'SUCCESS') => ({ id, status, screenshotUrl }) as Snapshot;
const change = (day: number, oldSnapshotId: string, hasChanges = true) => ({ id: `c${day}`, detectedAt: `2026-01-${day}T02:00:00Z`, oldSnapshotId, hasChanges }) as Change;
const prices = (day: number, price: string): PriceRecord => ({ recordedAt: `2026-01-${day}T02:01:00Z`, plans: [{ name: 'Pro', price, period: 'monthly' }] });
const now = [{ name: 'Pro', price: '$15', period: 'monthly' }] as PricingPlan[];

describe('siteVersions', () => {
  it('has one page per change, each with its own prices', () => {
    const versions = siteVersions(acme, [snapshot('s3'), snapshot('s2'), snapshot('s1')], [change(20, 's2'), change(15, 'x', false), change(12, 's1')], now, [prices(20, '$15'), prices(12, '$12'), prices(10, '$9')]);
    expect(versions.map((v) => [v.image, v.change?.id ?? null, v.plans[0].money.amount])).toEqual([
      ['/s3.png', 'c20', 15],
      ['/s2.png', 'c12', 12],
      ['/s1.png', null, 9],
    ]);
  });

  it('stops where a picture is missing', () => {
    expect(siteVersions(acme, [snapshot('s3'), snapshot('s2', null), snapshot('s1')], [change(20, 's2'), change(12, 's1')], now, [])).toHaveLength(1);
  });

  it('skips failed checks, and has nothing without a picture', () => {
    expect(siteVersions(acme, [snapshot('bad', '/bad.png', 'FAILED'), snapshot('ok')], [], now, [])[0].image).toBe('/ok.png');
    expect(siteVersions(acme, [snapshot('s1', null)], [], now, [])).toEqual([]);
  });
});
