import { Injectable, Logger } from '@nestjs/common';
import * as cheerio from 'cheerio';
import { BrowserService } from '../browser/browser.service.js';
import { errorMessage } from '../common/errors.js';
import { validatePublicUrl } from '../common/url-validator.js';
import { isPathAllowed, parseRobots, type RobotsRule } from './robots.js';

export interface CrawlResult {
  url: string;
  pageTitle: string | null;
  extractedText: string | null;
  metadata: Record<string, unknown> | null;
  status: 'SUCCESS' | 'FAILED';
  capturedAt: Date;
}

interface RobotsCacheEntry {
  rules: RobotsRule[];
  expiresAt: number;
}

const MAX_BODY_BYTES = 5 * 1024 * 1024; // 5 MB limit
const MIN_DOMAIN_REQUEST_INTERVAL_MS = 1000; // 1 second rate limit per domain
const ROBOTS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour cache
// With less text than this, a page that runs scripts is probably built in the browser
const MIN_STATIC_TEXT = 200;
const RENDER_WAIT_MS = 5000;
const BLOCK_ELEMENTS =
  'address, article, aside, blockquote, button, dd, div, dt, fieldset, figcaption, footer, form, h1, h2, h3, h4, h5, h6, header, hr, li, main, nav, ol, option, p, pre, section, table, td, th, tr, ul';

@Injectable()
export class CrawlerService {
  private readonly logger = new Logger(CrawlerService.name);
  private readonly lastDomainRequestTimes = new Map<string, number>();
  private readonly robotsCache = new Map<string, RobotsCacheEntry>();

  constructor(private readonly browser: BrowserService) {}

  async crawlPublicPage(url: string): Promise<CrawlResult> {
    const timestamp = new Date();

    // 1. SSRF and Protocol Validation
    const validation = await validatePublicUrl(url);
    if (!validation.valid || !validation.parsedUrl) {
      this.logger.warn(`Blocked crawling to unsafe or non-public URL ${url}: ${validation.reason}`);
      return this.createFailedResult(url, timestamp, { error: validation.reason || 'Blocked by SSRF protection' });
    }

    const targetUrl = validation.parsedUrl;
    const origin = targetUrl.origin;

    // 2. Domain-Level Rate Limiting
    await this.enforceRateLimit(origin);

    // 3. Robots.txt Compliance Check
    const isAllowed = await this.isAllowedByRobots(targetUrl);
    if (!isAllowed) {
      this.logger.warn(`Crawling disallowed by robots.txt directive for: ${url}`);
      return this.createFailedResult(url, timestamp, { error: 'Blocked by target robots.txt policy' });
    }

    // 4. Safe Fetch with Retry and Size Limits
    return this.fetchWithRetry(url, targetUrl, timestamp, 1);
  }

  private async fetchWithRetry(
    url: string,
    parsedUrl: URL,
    timestamp: Date,
    retriesRemaining: number,
  ): Promise<CrawlResult> {
    try {
      this.logger.log(`Fetching public page: ${url}`);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(10000),
        redirect: 'manual', // Check redirects to prevent redirect-based SSRF
      });

      // Handle Redirects Safely
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          return this.createFailedResult(url, timestamp, { error: 'Redirect location missing' });
        }

        const resolvedRedirect = new URL(location, parsedUrl.origin).toString();
        const redirectCheck = await validatePublicUrl(resolvedRedirect);
        if (!redirectCheck.valid) {
          this.logger.warn(`Blocked redirect to unsafe target: ${resolvedRedirect}`);
          return this.createFailedResult(url, timestamp, { error: 'Redirected to private or prohibited address' });
        }

        if (retriesRemaining > 0) {
          return this.fetchWithRetry(resolvedRedirect, new URL(resolvedRedirect), timestamp, retriesRemaining - 1);
        } else {
          return this.createFailedResult(url, timestamp, { error: 'Too many redirects' });
        }
      }

      if (!response.ok) {
        this.logger.warn(`Failed to fetch ${url}, status: ${response.status}`);
        return this.createFailedResult(url, timestamp, { httpStatus: response.status });
      }

      // Check Content-Type (Only parse text/html/xml)
      const contentType = response.headers.get('content-type') || '';
      if (
        !contentType.includes('text/html') &&
        !contentType.includes('application/xhtml+xml') &&
        !contentType.includes('text/plain') &&
        !contentType.includes('application/xml')
      ) {
        this.logger.warn(`Skipping non-HTML/text content-type: ${contentType} for ${url}`);
        return this.createFailedResult(url, timestamp, { error: `Unsupported content-type: ${contentType}` });
      }

      // Check Content-Length if provided
      const contentLength = response.headers.get('content-length');
      if (contentLength && parseInt(contentLength, 10) > MAX_BODY_BYTES) {
        this.logger.warn(`Payload exceeds maximum allowed size (${contentLength} bytes) for ${url}`);
        return this.createFailedResult(url, timestamp, { error: 'Payload exceeds size limit' });
      }

      const html = await response.text();
      if (html.length > MAX_BODY_BYTES) {
        return this.createFailedResult(url, timestamp, { error: 'Response body exceeds size limit' });
      }

      let page = this.readHtml(html);
      const needsBrowser = page.hasScripts && (page.extractedText?.length ?? 0) < MIN_STATIC_TEXT;
      if (needsBrowser) {
        const rendered = await this.renderHtml(url);
        // Saving the near-empty page instead would look as if everything on it had been removed
        if (!rendered) {
          return this.createFailedResult(url, timestamp, {
            error: 'This page needs a browser, and it could not be opened in one',
          });
        }
        page = this.readHtml(rendered);
      }

      return {
        url,
        pageTitle: page.pageTitle,
        extractedText: page.extractedText,
        metadata: { contentLength: String(html.length), readWith: needsBrowser ? 'browser' : 'fetch' },
        status: 'SUCCESS',
        capturedAt: timestamp,
      };
    } catch (error) {
      if (retriesRemaining > 0 && !(error instanceof Error && error.name === 'AbortError')) {
        this.logger.warn(`Retrying fetch for ${url} after transient error: ${errorMessage(error)}`);
        await new Promise((r) => setTimeout(r, 1000));
        return this.fetchWithRetry(url, parsedUrl, timestamp, retriesRemaining - 1);
      }

      this.logger.error(`Error crawling ${url}: ${errorMessage(error)}`);
      return this.createFailedResult(url, timestamp, { error: errorMessage(error) || 'Crawl failed' });
    }
  }

  /** Title and visible text, with one line per block so that change detection can pinpoint an edit. */
  private readHtml(html: string) {
    const $ = cheerio.load(html);
    const pageTitle = $('title').first().text().trim() || null;
    const hasScripts = $('script').length > 0;

    $('script, style, noscript, iframe, img, svg, video, audio, link, meta').remove();

    // Whitespace inside the HTML source is not meaningful; block boundaries are
    $('body')
      .find('*')
      .addBack()
      .contents()
      .each((_, node) => {
        if (node.type === 'text') node.data = node.data.replace(/\s+/g, ' ');
      });
    $('br').replaceWith('\n');
    $(BLOCK_ELEMENTS).before('\n').after('\n');

    const extractedText =
      $('body')
        .text()
        .split('\n')
        .map((line) => line.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('\n') || null;

    return { pageTitle, extractedText, hasScripts };
  }

  /** The page after its scripts have run, or null when it can't be opened. */
  private async renderHtml(url: string): Promise<string | null> {
    this.logger.log(`Little text in the HTML of ${url}, opening it in a browser`);
    try {
      return await this.browser.withPage(url, async (page) => {
        // A page that really is short never gets there, and is then read as it is
        await page
          .waitForFunction((min) => document.body.innerText.length >= min, MIN_STATIC_TEXT, { timeout: RENDER_WAIT_MS })
          .catch(() => {});
        const html = await page.content();
        return html.length > MAX_BODY_BYTES ? null : html;
      });
    } catch (error) {
      this.logger.warn(`Could not open ${url} in a browser: ${errorMessage(error)}`);
      return null;
    }
  }

  private async enforceRateLimit(origin: string): Promise<void> {
    const now = Date.now();
    const lastRequest = this.lastDomainRequestTimes.get(origin) || 0;
    const elapsed = now - lastRequest;

    if (elapsed < MIN_DOMAIN_REQUEST_INTERVAL_MS) {
      const waitTime = MIN_DOMAIN_REQUEST_INTERVAL_MS - elapsed;
      await new Promise((resolve) => setTimeout(resolve, waitTime));
    }

    this.lastDomainRequestTimes.set(origin, Date.now());
  }

  private async isAllowedByRobots(url: URL): Promise<boolean> {
    const origin = url.origin;
    const now = Date.now();

    let entry = this.robotsCache.get(origin);
    if (!entry || entry.expiresAt < now) {
      let rules: RobotsRule[] = [];
      try {
        const res = await fetch(`${origin}/robots.txt`, {
          method: 'GET',
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) rules = parseRobots(await res.text());
      } catch {
        // If robots.txt cannot be fetched, default to permissive (standard web practice)
      }

      entry = {
        rules,
        expiresAt: now + ROBOTS_CACHE_TTL_MS,
      };
      this.robotsCache.set(origin, entry);
    }

    return isPathAllowed(entry.rules, url.pathname + url.search);
  }

  private createFailedResult(
    url: string,
    timestamp: Date,
    metadata: Record<string, unknown> | null = null,
  ): CrawlResult {
    return {
      url,
      pageTitle: null,
      extractedText: null,
      metadata,
      status: 'FAILED',
      capturedAt: timestamp,
    };
  }
}
