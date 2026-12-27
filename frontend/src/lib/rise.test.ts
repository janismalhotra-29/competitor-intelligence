import { describe, expect, it } from 'vitest';
import type { Change, Competitor, PriceRecord, PricingPlan } from '@/types';
import { WEEK_MS } from './insights';
import { RISE_WEEKS, riseOf, riseStory } from './rise';

const NOW = Date.parse('2026-06-01T00:00:00Z');
const weeksAgo = (weeks: number) => new Date(NOW - weeks * WEEK_MS).toISOString();
const competitors: Competitor[] = ['acme', 'birch', 'cedar'].map((id) => ({ id, url: `https://${id}.example`, createdAt: id }));
const plan = (price: string) => [{ id: price, name: 'Pro', price, period: 'monthly' }] as PricingPlan[];
const record = (weeks: number, price: string): PriceRecord => ({ recordedAt: weeksAgo(weeks), plans: [{ name: 'Pro', price, period: 'monthly' }] });
const data = {
  competitors,
  changesMap: { birch: [{ hasChanges: true, detectedAt: weeksAgo(2) }, { hasChanges: false, detectedAt: weeksAgo(1) }, { hasChanges: true, detectedAt: weeksAgo(30) }] as Change[] },
  pricingMap: { acme: plan('$10'), birch: plan('$15') },
  priceHistoryMap: { birch: [record(3, '$15'), record(20, '$12')], acme: [record(5, '$10')] },
  company: { name: 'Mine', price: '$13', features: [] },
};

describe('riseOf', () => {
  it('follows each price week by week, the highest first', () => {
    const { rows, own } = riseOf('price', data, NOW);
    expect(rows.map((r) => r.id)).toEqual(['birch', 'acme', 'cedar']);
    expect(rows[0].values).toHaveLength(RISE_WEEKS + 1);
    expect([rows[0].values[0], rows[0].values[8], rows[0].values[9]]).toEqual([12, 12, 15]);
    expect(rows[1].values[0]).toBeNull();
    expect(own).toEqual({ name: 'Mine', value: 13 });
  });

  it('adds up real changes of the last 12 weeks', () => {
    const birch = riseOf('changes', data, NOW).rows[0];
    expect([birch.values[9], birch.values.at(-1)]).toEqual([0, 1]);
  });

  it('leaves you out when your price is in another currency', () => {
    expect(riseOf('price', { ...data, company: { name: 'Mine', price: '€13', features: [] } }, NOW).own).toBeNull();
  });
});

it('riseStory says what moved and what it means for you', () => {
  const rise = riseOf('price', data, NOW);
  expect(riseStory(rise, rise.rows[0])).toEqual({ moved: 'Its price went up by $3, from $12 to $15.', you: 'It costs $2 more than you.' });
  expect(riseStory(rise, rise.rows[1])).toEqual({ moved: 'Its price stayed at $10.', you: 'It costs $3 less than you.' });
  expect(riseStory(rise, rise.rows[2]).moved).toBe('No price was found on its website yet.');
});
