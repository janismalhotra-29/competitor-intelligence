import { describe, expect, it } from 'vitest';
import type { Change, Competitor } from '@/types';
import { changesToCsv, filterChanges, listChanges } from './changes';

const acme: Competitor = { id: 'acme', url: 'https://acme.example', createdAt: '' };
const birch: Competitor = { id: 'birch', url: 'https://birch.example', createdAt: '' };
const change = (id: string, detectedAt: string, significance: string, analysis: string, hasChanges = true) =>
  ({ id, detectedAt, hasChanges, aiSummary: { significance, analysis } }) as Change;

const entries = listChanges([acme, birch], {
  acme: [change('1', '2026-01-01', 'HIGH', 'Price went up'), change('2', '2026-01-04', 'LOW', 'Nothing', false)],
  birch: [change('3', '2026-01-03', 'LOW', 'New "Pro" plan')],
});
const ids = (list: typeof entries) => list.map((e) => e.change.id);

describe('changes', () => {
  it('lists real changes, newest first', () => expect(ids(entries)).toEqual(['3', '1']));

  it('filters by words and by impact', () => {
    expect(ids(filterChanges(entries, 'plan BIRCH', 'ALL'))).toEqual(['3']);
    expect(ids(filterChanges(entries, '', 'HIGH'))).toEqual(['1']);
    expect(ids(filterChanges(entries, 'plan', 'HIGH'))).toEqual([]);
  });

  it('writes a CSV that a spreadsheet reads as text', () => {
    const csv = changesToCsv([entries[0], { competitor: acme, change: change('4', '2026-01-05', 'LOW', '=HYPERLINK("x")') }]);
    expect(csv.split('\r\n').slice(1)).toEqual(['"2026-01-03","birch.example","LOW","New ""Pro"" plan"', '"2026-01-05","acme.example","LOW","\'=HYPERLINK(""x"")"']);
  });
});
