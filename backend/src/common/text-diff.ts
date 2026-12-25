import * as diff from 'diff';

export interface TextDiffPart {
  value: string;
  added: boolean;
  removed: boolean;
}

const MAX_WORD_DIFF_MS = 2000;

/**
 * Compares two versions of a page's text.
 *
 * Pages are normally stored with one line per block, so a line diff pinpoints the edit.
 * Snapshots taken before that format are a single long line; those are compared word by word,
 * otherwise any edit would show the whole page as removed and re-added.
 */
export function diffPageText(oldText: string, newText: string): TextDiffPart[] {
  const hasLines = oldText.includes('\n') && newText.includes('\n');
  const parts =
    (hasLines ? undefined : diff.diffWords(oldText, newText, { timeout: MAX_WORD_DIFF_MS })) ??
    diff.diffLines(oldText, newText);

  return parts.map((part) => ({ value: part.value, added: !!part.added, removed: !!part.removed }));
}

/**
 * Builds a compact description of a diff for the LLM: every changed part, plus a little
 * of the unchanged text around it (so "$39" keeps its "Pro plan" heading).
 */
export function buildChangeExcerpt(parts: TextDiffPart[], contextChars = 200, maxChars = 15000): string {
  const sections: string[] = [];

  parts.forEach((part, i) => {
    if (part.added) {
      sections.push(`[ADDED] ${part.value.trim()}`);
      return;
    }
    if (part.removed) {
      sections.push(`[REMOVED] ${part.value.trim()}`);
      return;
    }

    const isFirst = i === 0;
    const isLast = i === parts.length - 1;
    const text = part.value.trim();
    if (!text) return;

    if (!isFirst && !isLast && text.length <= contextChars * 2) {
      sections.push(`[UNCHANGED] ${text}`);
      return;
    }
    if (!isFirst) sections.push(`[UNCHANGED] ${text.slice(0, contextChars)}`);
    if (!isLast) sections.push(`[UNCHANGED] ${text.slice(-contextChars)}`);
  });

  const excerpt = sections.join('\n');
  return excerpt.length > maxChars ? `${excerpt.slice(0, maxChars)}\n[TRUNCATED]` : excerpt;
}
