import { domainOf, plural } from './format';
import { entryPrice, formatMoney, parsePrice, type Money } from './insights';
import type { BattlecardPayload, Competitor, OwnCompany, PricingPlan } from '@/types';

export type PriceRow = { id: string; name: string; money: Money; isOwn: boolean };
export type Standing = {
  /** Everyone whose price can be compared with yours, the cheapest first */
  rows: PriceRow[];
  /** No price found, or one in another currency */
  left: string[];
  verdict: string;
};

export const ownPrice = (company: OwnCompany | null): Money | null => {
  const money = parsePrice(company?.price);
  return money && money.amount > 0 ? money : null;
};

/** Where your cheapest paid plan sits among those of the competitors. */
export function priceStanding(company: OwnCompany, competitors: Competitor[], pricingMap: Record<string, PricingPlan[]>): Standing | null {
  const own = ownPrice(company);
  if (!own) return null;

  const priced = competitors.map((c) => ({ id: c.id, name: domainOf(c.url), money: entryPrice(pricingMap[c.id] ?? []) }));
  const others = priced.flatMap(({ id, name, money }) => (money?.currency === own.currency ? [{ id, name, money, isOwn: false }] : []));
  const left = priced.filter((p) => !others.some((o) => o.id === p.id)).map((p) => p.name);
  const rows = [{ id: 'own', name: company.name, money: own, isOwn: true }, ...others].sort((a, b) => a.money.amount - b.money.amount);

  const dearer = others.filter((o) => o.money.amount > own.amount).length;
  const cheaper = others.filter((o) => o.money.amount < own.amount).length;
  const start = `${company.name} starts at ${formatMoney(own)} a month`;
  let verdict = `${start}, but no competitor has a price in the same currency yet.`;
  if (others.length > 0) {
    if (dearer === others.length) verdict = `${start}, less than every competitor.`;
    else if (cheaper === others.length) verdict = `${start}, more than every competitor.`;
    else verdict = `${start}. ${plural(cheaper, 'competitor')} ${cheaper === 1 ? 'costs' : 'cost'} less and ${dearer} ${dearer === 1 ? 'costs' : 'cost'} more.`;
  }
  return { rows, left, verdict };
}

const known = (company: OwnCompany) => new Set(company.features.map((f) => f.toLowerCase()));

export const hasFeature = (company: OwnCompany, feature: string) => known(company).has(feature.toLowerCase());

export function toggleFeature(company: OwnCompany, feature: string): OwnCompany {
  const features = hasFeature(company, feature) ? company.features.filter((f) => f.toLowerCase() !== feature.toLowerCase()) : [...company.features, feature];
  return { ...company, features };
}

/** What competitors list and you don't, the most common first. */
export function missingFeatures(company: OwnCompany, matrix: BattlecardPayload['featureMatrix']): { feature: string; count: number }[] {
  const own = known(company);
  return matrix
    .filter((row) => !own.has(row.feature.toLowerCase()))
    .map((row) => ({ feature: row.feature, count: Object.values(row.availability).filter(Boolean).length }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count);
}
