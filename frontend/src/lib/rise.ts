import { domainOf } from './format';
import { WEEK_MS, competitorColors, entryPrice, formatMoney, mainCurrency, entryPriceSeries, type Money } from './insights';
import { ownPrice } from './standing';
import type { Change, Competitor, OwnCompany, PriceRecord, PricingPlan } from '@/types';

/** How far back the model goes. There is one value per week, and one for today. */
export const RISE_WEEKS = 12;

export type RiseMode = 'price' | 'changes';
export type RiseRow = {
  id: string;
  name: string;
  color: string;
  /** Null as long as nothing was known */
  values: (number | null)[];
};
export type Rise = { mode: RiseMode; rows: RiseRow[]; currency: string; /** Your own price, when it can be compared */ own: { name: string; value: number } | null };

interface Data {
  competitors: Competitor[];
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
  priceHistoryMap: Record<string, PriceRecord[]>;
  company: OwnCompany | null;
}

/** The highest companies first. */
export function riseOf(mode: RiseMode, { competitors, changesMap, pricingMap, priceHistoryMap, company }: Data, now: number): Rise {
  const colors = competitorColors(competitors);
  const times = Array.from({ length: RISE_WEEKS + 1 }, (_, week) => now - (RISE_WEEKS - week) * WEEK_MS);
  const prices = new Map<string, Money | null>(competitors.map((c) => [c.id, entryPrice(pricingMap[c.id] ?? [])]));
  const own = ownPrice(company);
  const currency = mainCurrency([...prices.values()]) || own?.currency || '';

  const valuesOf = (id: string): (number | null)[] => {
    if (mode === 'changes') {
      const found = (changesMap[id] ?? []).filter((c) => c.hasChanges).map((c) => Date.parse(c.detectedAt));
      return times.map((time) => found.filter((t) => t > times[0] && t <= time).length);
    }
    const points = entryPriceSeries(priceHistoryMap[id] ?? [], currency).sort((a, b) => a.time - b.time);
    const today = prices.get(id);
    return times.map((time, week) => {
      // What the plans say now is newer than the history
      if (week === RISE_WEEKS && today?.currency === currency) return today.amount;
      return points.findLast((p) => p.time <= time)?.amount ?? null;
    });
  };

  const rows = competitors
    .map((c) => ({ id: c.id, name: domainOf(c.url), color: colors[c.id], values: valuesOf(c.id) }))
    .sort((a, b) => (b.values.at(-1) ?? -1) - (a.values.at(-1) ?? -1));
  return { mode, rows, currency, own: mode === 'price' && own?.currency === currency ? { name: company!.name, value: own.amount } : null };
}

/** The first value that is known: where a tower starts from. */
export const firstOf = (row: RiseRow): number | null => row.values.find((v) => v !== null) ?? null;

export const showValue = ({ mode, currency }: Rise, value: number | null): string => {
  if (value === null) return 'No price';
  return mode === 'price' ? formatMoney({ currency, amount: value }) : String(value);
};

/** Two short sentences: what happened to it, and what that means for you. */
export function riseStory(rise: Rise, row: RiseRow): { moved: string; you: string } {
  const [first, last] = [firstOf(row), row.values.at(-1) ?? null];
  if (last === null || first === null) return { moved: 'No price was found on its website yet.', you: '' };
  if (rise.mode === 'changes') return { moved: last === 0 ? 'It changed nothing in 12 weeks.' : `It changed its website ${last === 1 ? 'once' : `${last} times`} in 12 weeks.`, you: '' };

  const show = (value: number) => showValue(rise, value);
  const moved = last === first ? `Its price stayed at ${show(last)}.` : `Its price went ${last > first ? 'up' : 'down'} by ${show(Math.abs(last - first))}, from ${show(first)} to ${show(last)}.`;
  if (!rise.own) return { moved, you: '' };
  const gap = last - rise.own.value;
  return { moved, you: gap === 0 ? 'It costs the same as you.' : `It costs ${show(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than you.` };
}
