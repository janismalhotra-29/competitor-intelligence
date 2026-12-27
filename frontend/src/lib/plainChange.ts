import { entryPrice, formatMoney } from './insights';
import type { Change, PriceRecord } from '@/types';

export type PlainChange = {
  kind: 'up' | 'down' | 'page';
  /** Comes after the name of the competitor: "acme.com raised its price" */
  did: string;
  /** Two words for a card */
  short: string;
  prices?: { from: string; to: string };
};

/** Prices are saved during the same check that finds a change, or shortly after it */
const SAME_CHECK_MS = 60 * 60 * 1000;

/** What happened, in words that need no explanation. A price move is only named when both prices were saved. */
export function plainChange(change: Change, history: PriceRecord[] = []): PlainChange {
  const found = Date.parse(change.detectedAt);
  const records = [...history].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const at = records.findIndex((r) => Math.abs(Date.parse(r.recordedAt) - found) < SAME_CHECK_MS);
  const [before, after] = [records[at - 1], records[at]].map((r) => (r ? entryPrice(r.plans) : null));

  if (before && after && before.currency === after.currency && before.amount !== after.amount) {
    const prices = { from: formatMoney(before), to: formatMoney(after) };
    return after.amount > before.amount ? { kind: 'up', did: 'raised its price', short: 'Price up', prices } : { kind: 'down', did: 'lowered its price', short: 'Price down', prices };
  }
  return { kind: 'page', did: 'changed its website', short: 'New text' };
}
