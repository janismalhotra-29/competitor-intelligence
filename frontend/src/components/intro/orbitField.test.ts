import { expect, it } from 'vitest';
import { ringFor, turnTowards } from './orbitField';

it('puts the busiest competitors closest, and those without changes furthest away', () => {
  expect([6, 5, 3, 1, 0].map((changes) => ringFor(changes, 6))).toEqual([0, 0, 1, 1, 2]);
  expect(ringFor(0, 1)).toBe(2);
});

it('closes a gap by the shortest way around', () => {
  expect(turnTowards(0.9, 0.1)).toBeCloseTo(0.2);
  expect(turnTowards(0.1, 0.9)).toBeCloseTo(-0.2);
  expect(turnTowards(0.25, 0.5)).toBeCloseTo(0.25);
});
