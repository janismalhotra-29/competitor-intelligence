import { expect, it } from 'vitest';
import type { Change, Competitor, PricingPlan, Snapshot } from '@/types';
import { toCards, toRows } from './cards';

const competitor = (id: string): Competitor => ({ id, url: `https://${id}.example`, createdAt: `2026-01-0${id.length}` });
const change: Change = { id: 'x', newSnapshotId: 's', hasChanges: true, diffSummary: 'New headline', detectedAt: new Date().toISOString() };
const plan = { id: 'p', competitorId: '', name: 'Pro', price: '$20', period: 'monthly', updatedAt: '' } as PricingPlan;
const snapshot: Snapshot = { id: 's', url: '', pageTitle: null, status: 'SUCCESS', capturedAt: '', screenshotUrl: '/s.png' };

const data = {
  competitors: [competitor('a'), competitor('bb'), competitor('ccc')],
  snapshotsMap: { a: [snapshot], bb: [snapshot] },
  changesMap: { bb: [change] },
  pricingMap: { a: [plan], bb: [plan] },
};

it('starts with the busiest competitor', () => {
  expect(toRows(data, Date.now()).map((row) => row.domain)).toEqual(['bb.example', 'a.example', 'ccc.example']);
});

it('makes a card only for what was found', () => {
  const cards = toCards(toRows(data, Date.now()));
  expect(cards.map((card) => card.key).sort()).toEqual(['a-price', 'a-site', 'bb-change', 'bb-price', 'bb-site']);
  expect(cards[0].kind).toBe('change');
});

it('works before anything has been checked', () => {
  expect(toCards(toRows({ ...data, snapshotsMap: {}, changesMap: {}, pricingMap: {} }, Date.now()))).toEqual([]);
});
