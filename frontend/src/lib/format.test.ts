import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { domainOf, parseFeatures, plural, timeAgo } from './format';

describe('timeAgo', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-26T12:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  it.each([
    ['2026-12-26T11:59:40Z', 'just now'],
    ['2026-12-26T11:15:00Z', '45 min ago'],
    ['2026-12-26T03:00:00Z', '9 hr ago'],
    ['2026-12-25T11:00:00Z', 'yesterday'],
    ['2026-12-20T12:00:00Z', '6 days ago'],
  ])('describes %s as %s', (date, expected) => {
    expect(timeAgo(date)).toBe(expected);
  });
});

it('shows a competitor by its domain', () => {
  expect(domainOf('https://www.acme.com/pricing?ref=1')).toBe('acme.com');
  expect(domainOf('acme.com/pricing')).toBe('acme.com');
});

it('counts in words', () => {
  expect(plural(1, 'change')).toBe('1 change');
  expect(plural(0, 'change')).toBe('0 changes');
});

it('survives broken feature lists', () => {
  expect(parseFeatures('["Boards","SSO"]')).toEqual(['Boards', 'SSO']);
  expect(parseFeatures('not json')).toEqual([]);
  expect(parseFeatures(null)).toEqual([]);
});
