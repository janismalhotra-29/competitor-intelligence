import { describe, expect, it } from 'vitest';
import { findMentions, mentions } from './mentions.js';

describe('mentions', () => {
  it('should find whole words in any case', () => {
    expect(mentions('Now with ai agents', 'AI')).toBe(true);
    expect(mentions('Send an email', 'AI')).toBe(false);
  });

  it('should find words that are split over two lines', () => {
    expect(mentions('Start your free\ntrial today', 'free trial')).toBe(true);
  });

  it('should treat special characters as text', () => {
    expect(mentions('Only $5 (new)', '$5 (new)')).toBe(true);
    expect(mentions('Anything', '.*')).toBe(false);
  });

  it('should work in other scripts', () => {
    expect(mentions('अब हिंदी में उपलब्ध', 'हिंदी')).toBe(true);
  });
});

describe('findMentions', () => {
  it('should report only what appeared or disappeared', () => {
    const words = ['free trial', 'AI', 'SSO'];
    expect(findMentions('Free trial. SSO.', 'SSO and AI.', words)).toEqual([
      { word: 'free trial', appeared: false },
      { word: 'AI', appeared: true },
    ]);
  });
});
