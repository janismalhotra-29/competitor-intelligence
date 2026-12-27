import { API_URL } from '@/lib/api';
import { latestScreenshot } from '@/components/ui/Screenshot';
import { domainOf, timeAgo } from '@/lib/format';
import { DAY_MS, changesBetween, competitorColors, entryPrice, formatMoney } from '@/lib/insights';
import { plainChange, type PlainChange } from '@/lib/plainChange';
import type { Change, Competitor, PriceRecord, PricingPlan, Snapshot } from '@/types';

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
  /** The latest change in plain words */
  news?: PlainChange;
  image?: string;
};

type Shared = { key: string; row: Row; /** The front card as a sentence, after the name */ caption: string; when?: string };
export type Card = Shared &
  ({ kind: 'change'; news: PlainChange } | { kind: 'price'; price: string } | { kind: 'site'; image: string });

/** More would overlap too much to be read */
const MOST_CARDS = 14;

interface Data {
  competitors: Competitor[];
  snapshotsMap: Record<string, Snapshot[]>;
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
  priceHistoryMap?: Record<string, PriceRecord[]>;
}

/** One row per competitor, the busiest first. */
export function toRows({ competitors, snapshotsMap, changesMap, pricingMap, priceHistoryMap = {} }: Data, now: number): Row[] {
  const colors = competitorColors(competitors);
  return competitors
    .map((c) => {
      const changes = changesMap[c.id] ?? [];
      const snapshots = snapshotsMap[c.id] ?? [];
      const plans = pricingMap[c.id] ?? [];
      const latest = changes.find((change) => change.hasChanges);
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
        latest,
        news: latest && plainChange(latest, priceHistoryMap[c.id]),
        image: picture ? API_URL + picture : undefined,
      };
    })
    .sort((a, b) => b.count - a.count);
}

/** Up to three cards per competitor, mixed so that neighbours are different. Only what was really found gets a card. */
export function toCards(rows: Row[]): Card[] {
  const changes = rows.map((row): Card | null =>
    row.latest && row.news
      ? {
          key: `${row.id}-change`,
          kind: 'change',
          row,
          caption: row.news.prices ? `${row.news.did} from ${row.news.prices.from} to ${row.news.prices.to}` : row.news.did,
          when: timeAgo(row.latest.detectedAt),
          news: row.news,
        }
      : null,
  );
  const prices = rows.map((row): Card | null =>
    row.price
      ? { key: `${row.id}-price`, kind: 'price', row, caption: `costs ${formatMoney(row.price)} a month at the lowest`, price: formatMoney(row.price) }
      : null,
  );
  const sites = rows.map((row): Card | null => (row.image ? { key: `${row.id}-site`, kind: 'site', row, caption: 'looks like this today', image: row.image } : null));

  return rows
    .flatMap((_, i) => [changes[i], sites[(i + 1) % rows.length], prices[(i + 2) % rows.length]])
    .filter((card) => card !== null)
    .slice(0, MOST_CARDS);
}
