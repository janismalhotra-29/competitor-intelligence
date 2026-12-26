import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { chromium, type Browser, type Page } from 'playwright';
import { validatePublicUrl } from '../common/url-validator.js';

const PAGE_TIMEOUT_MS = 15000;
// Gives pages that build themselves in the browser a moment to appear
const SETTLE_MS = 1000;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

/** Opens public pages in one shared headless browser. Used for screenshots and for pages that need JavaScript. */
@Injectable()
export class BrowserService implements OnModuleDestroy {
  private browser: Promise<Browser> | null = null;

  async onModuleDestroy() {
    const browser = await this.browser?.catch(() => null);
    this.browser = null;
    await browser?.close().catch(() => {});
  }

  /** Opens the page, runs `use` on it and always closes it again. Throws if it can't be opened safely. */
  async withPage<T>(url: string, use: (page: Page) => Promise<T>): Promise<T> {
    await this.assertPublic(url);

    const browser = await this.getBrowser();
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      userAgent: USER_AGENT,
      // Requests made by a service worker would skip the check below
      serviceWorkers: 'block',
    });

    try {
      const page = await context.newPage();
      const checkedHosts = new Map<string, Promise<boolean>>();

      await page.route('**/*', async (route) => {
        const request = route.request();
        if (['media', 'font'].includes(request.resourceType())) return route.abort();

        // A public page may try to load something from the private network, so every host is checked
        const { host } = new URL(request.url());
        let isPublic = checkedHosts.get(host);
        if (!isPublic) {
          isPublic = validatePublicUrl(request.url()).then((result) => result.valid);
          checkedHosts.set(host, isPublic);
        }
        return (await isPublic) ? route.continue() : route.abort();
      });

      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: PAGE_TIMEOUT_MS });
      await page.waitForTimeout(SETTLE_MS);
      // The page may have redirected somewhere else in the meantime
      await this.assertPublic(page.url());

      return await use(page);
    } finally {
      await context.close().catch(() => {});
    }
  }

  private async assertPublic(url: string) {
    const { valid, reason } = await validatePublicUrl(url);
    if (!valid) throw new Error(reason ?? 'This address is not public.');
  }

  private async getBrowser(): Promise<Browser> {
    const current = await this.browser?.catch(() => null);
    if (current?.isConnected()) return current;

    // Stored before it resolves, so that two checks at once share one browser
    this.browser = chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    });
    return this.browser;
  }
}
