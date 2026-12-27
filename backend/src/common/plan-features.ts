/** Features are stored as a JSON list. Text that isn't one counts as a single feature. */
export function parseFeatures(stored: string | null): string[] {
  if (!stored) return [];
  try {
    return JSON.parse(stored);
  } catch {
    return [stored];
  }
}
