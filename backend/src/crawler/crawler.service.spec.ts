import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import * as dns from 'dns';
import { BrowserService } from '../browser/browser.service.js';
import { CrawlerService } from './crawler.service.js';

describe('CrawlerService', () => {
  let service: CrawlerService;
  const withPage = vi.fn();

  beforeEach(async () => {
    vi.spyOn(dns.promises, 'lookup').mockResolvedValue([{ address: '93.184.216.34', family: 4 }] as any);

    const module: TestingModule = await Test.createTestingModule({
      providers: [CrawlerService, { provide: BrowserService, useValue: { withPage } }],
    }).compile();

    service = module.get<CrawlerService>(CrawlerService);
    withPage.mockReset();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should collect a valid public URL', async () => {
    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('robots.txt')) {
        return new Response('User-agent: *\nAllow: /', { status: 200 });
      }
      return new Response(
        '<html><head><title>Example Domain</title></head><body>This domain is for use in examples.</body></html>',
        { status: 200 },
      );
    }) as any;

    try {
      const result = await service.crawlPublicPage('https://example.com');
      expect(result.status).toBe('SUCCESS');
      expect(result.url).toBe('https://example.com');
      expect(result.pageTitle).toContain('Example Domain');
      expect(result.extractedText).toBeDefined();
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('should keep one line per block element so changes can be pinpointed', async () => {
    const html = `<html><body><nav><a>Home</a> <a>Docs</a></nav>
      <div><h3>Pro</h3><p>Only <b>$29</b>
        per seat</p><ul><li>SSO</li><li>API</li></ul>Line one<br>Line two</div></body></html>`;
    const fetchSpy = vi
      .spyOn(global, 'fetch')
      .mockImplementation(async (url) =>
        String(url).includes('robots.txt') ? new Response('', { status: 404 }) : new Response(html, { status: 200 }),
      );

    try {
      const result = await service.crawlPublicPage('https://example.com');
      expect(result.extractedText).toBe('Home Docs\nPro\nOnly $29 per seat\nSSO\nAPI\nLine one\nLine two');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  describe('pages that are built in the browser', () => {
    const shell =
      '<html><head><title>App</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>';
    const crawl = async (html: string) => {
      const fetchSpy = vi
        .spyOn(global, 'fetch')
        .mockImplementation(async (url) =>
          String(url).includes('robots.txt')
            ? new Response('', { status: 404 })
            : new Response(html, { status: 200, headers: { 'content-type': 'text/html' } }),
        );
      try {
        return await service.crawlPublicPage('https://example.com');
      } finally {
        fetchSpy.mockRestore();
      }
    };

    it('should be opened in a browser when their HTML has almost no text', async () => {
      withPage.mockResolvedValue(
        '<html><head><title>App</title></head><body><h1>Pro</h1><p>$29 a month</p></body></html>',
      );
      const result = await crawl(shell);
      expect(result.extractedText).toBe('Pro\n$29 a month');
      expect(result.metadata?.readWith).toBe('browser');
    });

    it('should fail rather than save an empty page when the browser cannot open them', async () => {
      withPage.mockRejectedValue(new Error('no browser'));
      const result = await crawl(shell);
      expect(result.status).toBe('FAILED');
      expect(result.metadata?.error).toContain('needs a browser');
    });

    it('should not use the browser for a short page without scripts, or a page with enough text', async () => {
      await crawl('<html><body>Short page</body></html>');
      await crawl(`<html><body>${'Words '.repeat(60)}<script></script></body></html>`);
      expect(withPage).not.toHaveBeenCalled();
    });
  });

  it('should immediately reject SSRF attempts to localhost/private IP', async () => {
    const result = await service.crawlPublicPage('http://127.0.0.1:3001/alerts');
    expect(result.status).toBe('FAILED');
    expect(result.pageTitle).toBeNull();
    expect(result.metadata?.error).toBeDefined();
  });

  it('should handle invalid or unresolvable URL', async () => {
    const result = await service.crawlPublicPage('http://invalid.local');
    expect(result.status).toBe('FAILED');
    expect(result.pageTitle).toBeNull();
  });

  it('should handle unavailable page gracefully', async () => {
    const result = await service.crawlPublicPage('https://httpstat.us/404');
    expect(result.status).toBe('FAILED');
  }, 15000);
});
