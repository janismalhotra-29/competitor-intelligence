import { describeChange, domainOf } from './format';
import type { Change, Competitor } from '@/types';

export type ChangeEntry = { competitor: Competitor; change: Change };
export type ImpactFilter = 'ALL' | 'HIGH' | 'MEDIUM' | 'LOW';

/** Real changes only, newest first. */
export function listChanges(competitors: Competitor[], changesMap: Record<string, Change[]>): ChangeEntry[] {
  return competitors
    .flatMap((competitor) => (changesMap[competitor.id] ?? []).filter((c) => c.hasChanges).map((change) => ({ competitor, change })))
    .sort((a, b) => b.change.detectedAt.localeCompare(a.change.detectedAt));
}

/** Every word of the search has to be in the description or the address, in any order. */
export function filterChanges(entries: ChangeEntry[], search: string, impact: ImpactFilter): ChangeEntry[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter(({ competitor, change }) => {
    if (impact !== 'ALL' && change.aiSummary?.significance !== impact) return false;
    const text = `${domainOf(competitor.url)} ${describeChange(change)}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** The text comes from other people's websites, so a cell must never start like a formula. */
const cell = (value: string) => `"${(/^[\s]*[=+\-@]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;

export function changesToCsv(entries: ChangeEntry[]): string {
  const rows = entries.map(({ competitor, change }) => [change.detectedAt, domainOf(competitor.url), change.aiSummary?.significance ?? '', describeChange(change)]);
  return [['Found at', 'Competitor', 'Size (HIGH is big)', 'What changed'], ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
}
