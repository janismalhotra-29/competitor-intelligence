import { describe, expect, it } from 'vitest';
import type { Change, Competitor } from '@/types';
import { DAY_MS, WEEK_MS, competitorColors, entryPrice, entryPriceSeries, formatMoney, mainCurrency, parsePrice, weeklyActivity } from './insights';

const NOW = new Date('2026-12-26T12:00:00Z').getTime();
const change = (daysAgo: number, significance?: string, hasChanges = true): Change => ({
  id: `${daysAgo}-${significance}`,
  newSnapshotId: 's',
  hasChanges,
  diffSummary: null,
  detectedAt: new Date(NOW - daysAgo * DAY_MS).toISOString(),
  aiSummary: significance ? { id: 'a', analysis: '', significance, createdAt: '' } : null,
});

describe('parsePrice', () => {
  it.each([
    ['$29', 'monthly', { currency: '$', amount: 29 }],
    ['₹1,499', 'monthly', { currency: '₹', amount: 1499 }],
    ['$120', 'yearly', { currency: '$', amount: 10 }],
    ['Free', null, { currency: '', amount: 0 }],
  ])('reads %s %s as a cost per month', (price, period, expected) => {
    expect(parsePrice(price, period)).toEqual(expected);
  });

  it.each([
    ['Custom', 'monthly'],
    ['$299', 'one-time'],
    [null, null],
  ])('finds nothing to compare in %s %s', (price, period) => {
    expect(parsePrice(price, period)).toBeNull();
  });
});

describe('entryPrice', () => {
  it('is the cheapest plan that is not free', () => {
    const price = entryPrice([{ price: '$0' }, { price: '$49' }, { price: '$15' }, { price: 'Custom' }]);
    expect(price && formatMoney(price)).toBe('$15');
  });

  it('is empty when every plan is free or has no price', () => {
    expect(entryPrice([{ price: 'Free' }, { price: 'Contact us' }])).toBeNull();
  });
});

describe('prices in different currencies', () => {
  it('never share one line', () => {
    const plan = (price: string) => [{ name: 'Pro', price, period: 'monthly' }];
    const records = [
      { recordedAt: new Date(NOW - WEEK_MS).toISOString(), plans: plan('$10') },
      { recordedAt: new Date(NOW).toISOString(), plans: plan('₹900') },
    ];
    expect(entryPriceSeries(records, '$')).toEqual([{ time: NOW - WEEK_MS, amount: 10 }]);
  });

  it('use the one that most competitors have', () => {
    const price = (currency: string) => ({ currency, amount: 1 });
    expect(mainCurrency([price('₹'), price('$'), null, price('$')])).toBe('$');
    expect(mainCurrency([null])).toBe('');
  });
});

describe('weeklyActivity', () => {
  it('adds up impact per week, with this week last', () => {
    const weeks = weeklyActivity([change(1, 'HIGH'), change(2, 'LOW'), change(8, 'MEDIUM')], 3, NOW);
    expect(weeks.map((week) => week.score)).toEqual([0, 2, 4]);
  });

  it('leaves out checks that found nothing, and changes from before the chart', () => {
    const weeks = weeklyActivity([change(1, undefined, false), change(100, 'HIGH')], 3, NOW);
    expect(weeks.map((week) => week.changes.length)).toEqual([0, 0, 0]);
  });
});

describe('competitorColors', () => {
  const competitor = (id: string, createdAt: string): Competitor => ({ id, url: `https://${id}.example`, createdAt });

  it('keeps a competitor its color when others are added or the list is reordered', () => {
    const [a, b, c] = [competitor('a', '2026-01-01'), competitor('b', '2026-02-01'), competitor('c', '2026-03-01')];
    const before = competitorColors([a, b]);
    const after = competitorColors([c, b, a]);
    expect(after.a).toBe(before.a);
    expect(after.b).toBe(before.b);
    expect(new Set(Object.values(after)).size).toBe(3);
  });
});
