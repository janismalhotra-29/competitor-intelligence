export type Mention = { word: string; appeared: boolean };

/** Whole words only, so that "AI" is not found in "email". Any amount of space may stand between two words. */
export function mentions(text: string, word: string): boolean {
  const pattern = word
    .trim()
    .split(/\s+/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, 'iu').test(text);
}

/** The words that are new on a page, or gone from it. One that is there both times is no news. */
export function findMentions(before: string, after: string, words: string[]): Mention[] {
  return words.flatMap((word) => {
    const [was, is] = [mentions(before, word), mentions(after, word)];
    return was === is ? [] : [{ word, appeared: is }];
  });
}
