import { describe, it, expect } from 'vitest';
import { buildChangeExcerpt, diffPageText } from './text-diff.js';

const filler = (n: number) => Array.from({ length: n }, (_, i) => `Paragraph ${i} about the product`);

describe('diffPageText', () => {
  it('pinpoints a changed line instead of the whole page', () => {
    const before = [...filler(50), 'Pro', '$29', ...filler(50)].join('\n');
    const after = before.replace('$29', '$39');

    const changed = diffPageText(before, after).filter((p) => p.added || p.removed);

    expect(changed.map((p) => p.value.trim())).toEqual(['$29', '$39']);
  });

  it('pinpoints a changed word in older single-line snapshots', () => {
    const before = [...filler(50), 'Pro $29', ...filler(50)].join(' ');
    const after = before.replace('$29', '$39');

    const changed = diffPageText(before, after).filter((p) => p.added || p.removed);

    expect(changed.map((p) => p.value).join('').length).toBeLessThan(10);
  });
});

describe('buildChangeExcerpt', () => {
  it('includes changes far beyond the first 7,500 characters, with context', () => {
    const before = [...filler(500), 'Pro', '$29', 'per seat'].join('\n');
    const after = before.replace('$29', '$39');
    expect(before.indexOf('$29')).toBeGreaterThan(7500);

    const excerpt = buildChangeExcerpt(diffPageText(before, after));

    expect(excerpt).toContain('[REMOVED] $29');
    expect(excerpt).toContain('[ADDED] $39');
    expect(excerpt).toContain('Pro');
    expect(excerpt.length).toBeLessThan(600);
  });

  it('caps very large changes', () => {
    const excerpt = buildChangeExcerpt([{ value: 'x'.repeat(50000), added: true, removed: false }]);

    expect(excerpt.length).toBeLessThan(15100);
    expect(excerpt).toContain('[TRUNCATED]');
  });
});
