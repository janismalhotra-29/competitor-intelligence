import { API_URL } from '@/lib/api';
import { latestScreenshot } from '@/components/ui/Screenshot';
import { describeChange, domainOf, timeAgo } from '@/lib/format';
import { DAY_MS, changesBetween, competitorColors, entryPrice, formatMoney } from '@/lib/insights';
import type { Change, Competitor, PricingPlan, Snapshot } from '@/types';

export type Row = {
  id: string;
  domain: string;
  color: string;
  changes: Change[];
  /** Changes in the last 30 days */
  count: number;
  checks: number;
  plans: PricingPlan[];
  price: ReturnType<typeof entryPrice>;
  latest?: Change;
  image?: string;
};

type Shared = { key: string; row: Row; /** What the front card is about, in a few words */ caption: string };
export type Card = Shared &
  ({ kind: 'change'; text: string; impact: string; when: string } | { kind: 'price'; price: string; plans: string } | { kind: 'site'; image: string });

/** More would overlap too much to be read */
const MOST_CARDS = 14;

interface Data {
  competitors: Competitor[];
  snapshotsMap: Record<string, Snapshot[]>;
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
}

/** One row per competitor, the busiest first. */
export function toRows({ competitors, snapshotsMap, changesMap, pricingMap }: Data, now: number): Row[] {
  const colors = competitorColors(competitors);
  return competitors
    .map((c) => {
      const changes = changesMap[c.id] ?? [];
      const snapshots = snapshotsMap[c.id] ?? [];
      const plans = pricingMap[c.id] ?? [];
      const picture = latestScreenshot(snapshots)?.screenshotUrl;
      return {
        id: c.id,
        domain: domainOf(c.url),
        color: colors[c.id],
        changes,
        count: changesBetween(changes, now - 30 * DAY_MS, now).length,
        checks: snapshots.length,
        plans,
        price: entryPrice(plans),
        latest: changes.find((change) => change.hasChanges),
        image: picture ? API_URL + picture : undefined,
      };
    })
    .sort((a, b) => b.count - a.count);
}

/** Up to three cards per competitor, mixed so that neighbours are different. Only what was really found gets a card. */
export function toCards(rows: Row[]): Card[] {
  const changes = rows.map((row): Card | null =>
    row.latest
      ? {
          key: `${row.id}-change`,
          kind: 'change',
          row,
          caption: `Changed ${timeAgo(row.latest.detectedAt)}`,
          text: describeChange(row.latest),
          impact: row.latest.aiSummary?.significance ?? '',
          when: timeAgo(row.latest.detectedAt),
        }
      : null,
  );
  const prices = rows.map((row): Card | null =>
    row.price
      ? { key: `${row.id}-price`, kind: 'price', row, caption: 'The cheapest paid plan', price: formatMoney(row.price), plans: row.plans.map((plan) => plan.name).join(', ') }
      : null,
  );
  const sites = rows.map((row): Card | null => (row.image ? { key: `${row.id}-site`, kind: 'site', row, caption: 'The page as it looks now', image: row.image } : null));

  return rows
    .flatMap((_, i) => [changes[i], sites[(i + 1) % rows.length], prices[(i + 2) % rows.length]])
    .filter((card) => card !== null)
    .slice(0, MOST_CARDS);
}
