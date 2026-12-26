import { describe, expect, it } from 'vitest';
import { isPathAllowed, parseRobots } from './robots.js';

const allowed = (robots: string, path: string) => isPathAllowed(parseRobots(robots), path);

describe('robots.txt', () => {
  it('should ignore rules written for other bots', () => {
    const robots = 'User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin';
    expect(allowed(robots, '/pricing')).toBe(true);
    expect(allowed(robots, '/admin/users')).toBe(false);
  });

  it('should apply rules shared by several user agents', () => {
    const robots = 'User-agent: GPTBot\nUser-agent: *\nDisallow: /private';
    expect(allowed(robots, '/private')).toBe(false);
  });

  it('should let the longest rule win, and allow win a tie', () => {
    const robots = 'User-agent: *\nDisallow: /\nAllow: /pricing\nDisallow: /pricing/old\nAllow: /same\nDisallow: /same';
    expect(allowed(robots, '/pricing')).toBe(true);
    expect(allowed(robots, '/pricing/old')).toBe(false);
    expect(allowed(robots, '/about')).toBe(false);
    expect(allowed(robots, '/same')).toBe(true);
  });

  it('should understand wildcards, end markers and comments', () => {
    const robots = 'User-agent: * # everyone\nDisallow: /*?sort=\nDisallow: /*.pdf$\nDisallow:';
    expect(allowed(robots, '/list?sort=price')).toBe(false);
    expect(allowed(robots, '/files/a.pdf')).toBe(false);
    expect(allowed(robots, '/files/a.pdf?view=1')).toBe(true);
    expect(allowed(robots, '/list')).toBe(true);
  });

  it('should allow everything when there are no rules', () => {
    expect(allowed('', '/')).toBe(true);
    expect(allowed('<html>Not found</html>', '/')).toBe(true);
  });
});
