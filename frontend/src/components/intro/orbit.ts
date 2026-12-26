/** Distance from the middle of the table, from the inner ring to the outer. */
export const RINGS = [3.1, 4.15, 5.2];

/** The most changes come closest. Nothing at all stays on the outer ring. */
export function ringFor(changes: number, most: number): number {
  if (changes === 0) return 2;
  return changes >= most * 0.67 ? 0 : 1;
}

/** Shortest way around from one place on the ring to another. */
export function turnTowards(from: number, to: number): number {
  return ((((to - from + 0.5) % 1) + 1) % 1) - 0.5;
}
