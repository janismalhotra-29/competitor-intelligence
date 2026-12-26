import type { Change, Competitor, PriceRecord } from '@/types';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEK_MS = 7 * DAY_MS;

/**
 * One color per competitor, kept for life: it follows the order they were added in.
 * This order stays distinguishable for color-blind viewers, so don't rearrange it.
 */
const SCENE_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
const OTHER_COLOR = '#8a94aa';

export type CompetitorColor = { css: string; hex: string };

export function competitorColors(competitors: Competitor[]): Record<string, CompetitorColor> {
  const byAge = [...competitors].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return Object.fromEntries(
    byAge.map((c, i) => [c.id, i < SCENE_COLORS.length ? { css: `var(--c${i + 1})`, hex: SCENE_COLORS[i] } : { css: OTHER_COLOR, hex: OTHER_COLOR }]),
  );
}

const IMPACT: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };

export const impactOf = (change: Change): number => IMPACT[change.aiSummary?.significance ?? ''] ?? 1;

export type WeekActivity = { score: number; changes: Change[] };

/** Real changes per week, oldest week first. The last week ends now. */
export function weeklyActivity(changes: Change[], weeks: number, now: number): WeekActivity[] {
  const result: WeekActivity[] = Array.from({ length: weeks }, () => ({ score: 0, changes: [] }));
  for (const change of changes) {
    if (!change.hasChanges) continue;
    const week = weeks - 1 - Math.floor(Math.max(0, now - new Date(change.detectedAt).getTime()) / WEEK_MS);
    if (week < 0) continue;
    result[week].score += impactOf(change);
    result[week].changes.push(change);
  }
  return result;
}

export function changesBetween(changes: Change[], from: number, to: number): Change[] {
  return changes.filter((c) => {
    const time = new Date(c.detectedAt).getTime();
    return c.hasChanges && time > from && time <= to;
  });
}

export type Money = { currency: string; amount: number };

/** Cost per month, or null when there is no number to compare, as in "Custom". */
export function parsePrice(price?: string | null, period?: string | null): Money | null {
  if (!price) return null;
  if (/^\s*free\b/i.test(price)) return { currency: '', amount: 0 };
  const match = price.match(/([^\d\s,]*)\s*(\d[\d,]*(?:\.\d+)?)/);
  if (!match || /one[- ]?time/i.test(period ?? '')) return null;
  const amount = parseFloat(match[2].replace(/,/g, ''));
  return { currency: match[1], amount: /year|yr|annual/i.test(period ?? '') ? amount / 12 : amount };
}

export const formatMoney = ({ currency, amount }: Money): string =>
  `${currency}${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

type Priced = { price?: string | null; period?: string | null };

/** The cheapest plan that costs something: what a new customer would first pay. */
export function entryPrice(plans: Priced[]): Money | null {
  return plans
    .map((p) => parsePrice(p.price, p.period))
    .filter((m) => m !== null)
    .filter((m) => m.amount > 0)
    .reduce<Money | null>((lowest, m) => (!lowest || m.amount < lowest.amount ? m : lowest), null);
}

/** The currency most competitors use. Others can't share a scale with it. */
export function mainCurrency(prices: (Money | null)[]): string {
  const counts = new Map<string, number>();
  for (const price of prices) if (price) counts.set(price.currency, (counts.get(price.currency) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

export type PricePoint = { time: number; amount: number };

export function entryPriceSeries(records: PriceRecord[], currency: string): PricePoint[] {
  return records.flatMap((record) => {
    const price = entryPrice(record.plans);
    return price && price.currency === currency ? [{ time: new Date(record.recordedAt).getTime(), amount: price.amount }] : [];
  });
}
