import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CrawlerService } from '../crawler/crawler.service.js';
import { ChangeDetectionService } from '../change-detection/change-detection.service.js';
import { PricingService } from '../pricing/pricing.service.js';
import { ScreenshotService } from '../screenshots/screenshot.service.js';

@Injectable()
export class SnapshotsService {
  private readonly logger = new Logger(SnapshotsService.name);

  constructor(
    private prisma: PrismaService,
    private crawler: CrawlerService,
    private changeDetection: ChangeDetectionService,
    private pricingService: PricingService,
    private screenshotService: ScreenshotService,
  ) {}

  async triggerCollection(competitorId: string) {
    const competitor = await this.prisma.competitor.findUnique({
      where: { id: competitorId },
    });

    if (!competitor) {
      throw new NotFoundException('Competitor not found');
    }

    const result = await this.crawler.crawlPublicPage(competitor.url);

    const snapshot = await this.prisma.snapshot.create({
      data: {
        competitorId,
        url: result.url,
        pageTitle: result.pageTitle,
        extractedText: result.extractedText,
        metadata: result.metadata ? JSON.stringify(result.metadata) : null,
        status: result.status,
        capturedAt: result.capturedAt,
      },
    });

    if (snapshot.status === 'SUCCESS') {
      // Capture desktop screenshot in the background
      this.screenshotService
        .captureScreenshot(competitor.url, snapshot.id)
        .then(async (screenshotUrl) => {
          if (screenshotUrl) {
            await this.prisma.snapshot.update({
              where: { id: snapshot.id },
              data: { screenshotUrl },
            });
          }
        })
        .catch((err) => {
          this.logger.error('Could not save a screenshot', err);
        });

      // Run change detection asynchronously so we don't block the API response
      this.changeDetection.detectChangesForNewSnapshot(snapshot.id, competitorId).catch((err) => {
        this.logger.error('Could not look for changes', err);
      });

      // Extract pricing tiers in the background
      this.pricingService
        .extractPricingFromText(competitorId, snapshot.id, snapshot.extractedText || '')
        .catch((err) => {
          this.logger.error('Could not read the prices', err);
        });
    }

    return snapshot;
  }

  async getSnapshots(competitorId: string) {
    return this.prisma.snapshot.findMany({
      where: { competitorId },
      orderBy: { capturedAt: 'desc' },
      // The page text can be very long and the dashboard refreshes this list often, so leave it out
      select: {
        id: true,
        competitorId: true,
        url: true,
        pageTitle: true,
        metadata: true,
        capturedAt: true,
        status: true,
        screenshotUrl: true,
      },
    });
  }
}
