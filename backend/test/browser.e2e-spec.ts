import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BrowserService } from '../src/browser/browser.service.js';
import { CrawlerService } from '../src/crawler/crawler.service.js';

// The test server runs on this computer, which the real check rightly refuses.
// Here "localhost" stands for a public site and "127.0.0.1" for the private network.
vi.mock('../src/common/url-validator.js', () => ({
  validatePublicUrl: async (url: string) => {
    const parsedUrl = new URL(url);
    return parsedUrl.hostname === 'localhost'
      ? { valid: true, parsedUrl }
      : { valid: false, reason: 'Private address' };
  },
}));

/** Opens a real Chromium. Needs `npx playwright install chromium`. */
describe('Pages opened in a real browser', () => {
  const browser = new BrowserService();
  const crawler = new CrawlerService(browser);
  const seen: string[] = [];
  let server: Server;
  let site: string;

  beforeAll(async () => {
    server = createServer((req, res) => {
      seen.push(`${req.headers.host?.split(':')[0]}${req.url}`);
      const privateAddress = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      if (req.url === '/moved') return res.writeHead(302, { location: `${privateAddress}/secret` }).end();
      if (req.url === '/robots.txt') return res.writeHead(404).end();
      res.setHeader('content-type', 'text/html');
      if (req.url === '/app') {
        return res.end(`<title>App</title><div id="root"></div><script>
          setTimeout(() => { root.innerHTML = '<h1>Pro plan</h1><p>$29 a month</p><p>' + 'Everything your team needs. '.repeat(10) + '</p>' }, 1500)
        </script>`);
      }
      if (req.url === '/curious')
        return res.end(
          `<p>Hello</p><img src="${privateAddress}/secret-image"><script>fetch('${privateAddress}/secret-data')</script>`,
        );
      return res.end('<p>secret</p>');
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    site = `http://localhost:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await browser.onModuleDestroy();
    server.close();
  });

  it('should read a page that only appears after its scripts have run', async () => {
    const result = await crawler.crawlPublicPage(`${site}/app`);
    expect(result.metadata).toMatchObject({ readWith: 'browser' });
    expect(result.extractedText).toMatch(/^Pro plan\n\$29 a month\n/);
  }, 30000);

  it('should not let a page load anything from the private network', async () => {
    await browser.withPage(`${site}/curious`, (page) => page.content());
    expect(seen).toContain('localhost/curious');
    expect(seen.filter((address) => address.includes('secret'))).toEqual([]);
  }, 30000);

  it('should not show a page that redirects to the private network', async () => {
    const use = vi.fn();
    await expect(browser.withPage(`${site}/moved`, use)).rejects.toThrow('Private address');
    expect(use).not.toHaveBeenCalled();
  }, 30000);
});
