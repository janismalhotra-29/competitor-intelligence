import { describe, expect, it } from 'vitest';
import type { Change, PriceRecord } from '@/types';
import { plainChange } from './plainChange';

const change = { detectedAt: '2026-01-10T02:00:00Z' } as Change;
const record = (recordedAt: string, price: string): PriceRecord => ({ recordedAt, plans: [{ name: 'Pro', price, period: 'monthly' }] });
const before = record('2026-01-01T02:00:00Z', '$12');

describe('plainChange', () => {
  it('names a price that moved, in either order of the list', () => {
    expect(plainChange(change, [record('2026-01-10T02:01:00Z', '$15'), before])).toMatchObject({ did: 'raised its price', prices: { from: '$12', to: '$15' } });
    expect(plainChange(change, [before, record('2026-01-10T02:01:00Z', '$9')]).did).toBe('lowered its price');
  });

  it('claims nothing about the price without proof', () => {
    expect(plainChange(change).kind).toBe('page');
    expect(plainChange(change, [before]).kind).toBe('page');
    expect(plainChange(change, [record('2026-01-10T02:01:00Z', '$15')]).kind).toBe('page');
    expect(plainChange(change, [before, record('2026-01-10T02:01:00Z', '€15')]).kind).toBe('page');
    // Moved at another check
    expect(plainChange(change, [before, record('2026-01-12T02:00:00Z', '$15')]).kind).toBe('page');
  });
});
