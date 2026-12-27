import { describe, expect, it } from 'vitest';
import type { Competitor, OwnCompany, PricingPlan } from '@/types';
import { missingFeatures, priceStanding, toggleFeature } from './standing';

const competitors: Competitor[] = ['acme', 'birch', 'cedar'].map((id) => ({ id, url: `https://${id}.example`, createdAt: '2026-01-01' }));
const plans = (id: string, price: string, period = 'monthly'): PricingPlan[] => [{ id, competitorId: id, name: 'Pro', price, period, updatedAt: '' }];
const pricingMap = { acme: plans('acme', '$20'), birch: plans('birch', '$96', 'yearly'), cedar: plans('cedar', '₹900') };
const own = (price: string, features: string[] = []): OwnCompany => ({ name: 'Mine', price, features });

describe('priceStanding', () => {
  it('ranks by monthly price and leaves out other currencies', () => {
    const standing = priceStanding(own('$12'), competitors, pricingMap)!;
    expect(standing.rows.map((r) => r.name)).toEqual(['birch.example', 'Mine', 'acme.example']);
    expect(standing.left).toEqual(['cedar.example']);
    expect(standing.verdict).toBe('Mine starts at $12 a month. 1 competitor costs less and 1 costs more.');
  });

  it('says when you are the cheapest or the dearest', () => {
    expect(priceStanding(own('$5'), competitors, pricingMap)!.verdict).toMatch(/less than every competitor/);
    expect(priceStanding(own('$50'), competitors, pricingMap)!.verdict).toMatch(/more than every competitor/);
  });

  it('has nothing to say without a price, and says so when nothing is comparable', () => {
    expect(priceStanding(own(''), competitors, pricingMap)).toBeNull();
    expect(priceStanding(own('€9'), competitors, pricingMap)!.verdict).toMatch(/no competitor has a price in the same currency/);
  });
});

describe('features', () => {
  const matrix = [
    { feature: 'SSO', availability: { a: true, b: false } },
    { feature: 'Boards', availability: { a: true, b: true } },
    { feature: 'AI', availability: { a: true, b: true } },
  ];

  it('lists what others have and you do not, the most common first', () => {
    expect(missingFeatures(own('', ['boards']), matrix)).toEqual([
      { feature: 'AI', count: 2 },
      { feature: 'SSO', count: 1 },
    ]);
  });

  it('switches a feature on and off, in any case', () => {
    expect(toggleFeature(own('', ['boards']), 'Boards').features).toEqual([]);
    expect(toggleFeature(own('', ['boards']), 'SSO').features).toEqual(['boards', 'SSO']);
  });
});
