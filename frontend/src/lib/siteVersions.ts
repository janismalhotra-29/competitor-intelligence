import { listChanges } from './changes';
import { parsePrice, type Money } from './insights';
import type { Change, Competitor, PriceRecord, PricingPlan, Snapshot } from '@/types';

export type SiteVersion = {
  image: string;
  /** What was new in this version, and when it was found. Null for the first page that was saved. */
  change: Change | null;
  plans: { name: string; money: Money }[];
};

/** More than these would stand too far back to be seen */
const MOST = 6;
/** Prices can be saved a moment after the change of the same check */
const SAME_CHECK_MS = 60 * 60 * 1000;

const toPlans = (plans: { name: string; price: string; period?: string | null }[]) =>
  plans.flatMap(({ name, price, period }) => {
    const money = parsePrice(price, period);
    return money ? [{ name, money }] : [];
  });

/** Every page of a competitor that was saved as a picture, today's first. One per change, as the nights in between look the same. */
export function siteVersions(competitor: Competitor, snapshots: Snapshot[], changes: Change[], plans: PricingPlan[], history: PriceRecord[]): SiteVersion[] {
  const latest = snapshots.find((s) => s.status === 'SUCCESS' && s.screenshotUrl);
  if (!latest?.screenshotUrl) return [];

  const real = listChanges([competitor], { [competitor.id]: changes }).map((entry) => entry.change);
  const records = [...history].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  const versions: SiteVersion[] = [{ image: latest.screenshotUrl, change: real[0] ?? null, plans: toPlans(plans) }];

  for (let i = 0; i < real.length && versions.length < MOST; i++) {
    const before = snapshots.find((s) => s.id === real[i].oldSnapshotId);
    if (!before?.screenshotUrl) break;
    // The prices on that page: the last ones saved before it was replaced
    const replaced = Date.parse(real[i].detectedAt);
    const record = records.find((r) => Date.parse(r.recordedAt) < replaced - SAME_CHECK_MS);
    versions.push({ image: before.screenshotUrl, change: real[i + 1] ?? null, plans: toPlans(record?.plans ?? []) });
  }
  return versions;
}
