import { Injectable, Logger, BadGatewayException, BadRequestException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { AiSummary, Change, Competitor, PricingPlan, Snapshot } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { extractDomain } from '../common/domain.js';
import { errorMessage } from '../common/errors.js';
import { WebhookNotifierService } from '../alerts/webhook-notifier.service.js';
import {
  buildDigestReport,
  type DigestCompetitorBreakdown,
  type DigestHighlight,
  type ExecutiveDigestPayload,
} from './digest-report.js';

// Monday 08:00 server time: well after the nightly crawl, so the digest includes its results.
const WEEKLY_DIGEST_CRON = '0 8 * * 1';

function parseNumericPrice(priceStr: string | null): number | null {
  if (!priceStr) return null;
  const lower = priceStr.toLowerCase();
  if (lower.includes('free') || lower === '$0' || lower === '0') return 0;
  const match = priceStr.match(/[\d,.]+/);
  if (!match) return null;
  const num = parseFloat(match[0].replace(/,/g, ''));
  return Number.isNaN(num) ? null : num;
}

type TrackedCompetitor = Competitor & {
  snapshots: Snapshot[];
  changes: (Change & { aiSummary: AiSummary | null })[];
  pricing: PricingPlan[];
};

const SIGNIFICANCE_ORDER: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };

const mostImportantFirst = (a: DigestHighlight, b: DigestHighlight) =>
  (SIGNIFICANCE_ORDER[b.significance] ?? 0) - (SIGNIFICANCE_ORDER[a.significance] ?? 0) ||
  b.detectedAt.localeCompare(a.detectedAt);

const significanceOf = (summary: AiSummary | null) =>
  (summary?.significance || 'LOW').toUpperCase() as DigestHighlight['significance'];

function toHighlights({ url, changes }: TrackedCompetitor): DigestHighlight[] {
  return changes.map(({ id, aiSummary, diffSummary, detectedAt }) => ({
    id,
    competitorDomain: extractDomain(url),
    competitorUrl: url,
    significance: significanceOf(aiSummary),
    summary: aiSummary?.analysis || diffSummary || 'Detected layout or copy modification.',
    diffSummary,
    detectedAt: detectedAt.toISOString(),
  }));
}

function lowestPriceOf(plans: PricingPlan[]): string {
  if (plans.length === 0) return 'Unlisted';
  const [cheapest] = plans
    .flatMap(({ price }) => {
      const amount = parseNumericPrice(price);
      return amount === null ? [] : [{ price, amount }];
    })
    .sort((a, b) => a.amount - b.amount);
  return cheapest?.price ?? plans[0].price;
}

function toBreakdown({ id, url, snapshots, changes, pricing }: TrackedCompetitor): DigestCompetitorBreakdown {
  const domain = extractDomain(url);
  return {
    id,
    domain,
    url,
    changesCount: changes.length,
    highImpactCount: changes.filter((change) => significanceOf(change.aiSummary) === 'HIGH').length,
    latestHeadline: snapshots[0]?.pageTitle || `${domain} Landing Page`,
    pricingCount: pricing.length,
    lowestPrice: lowestPriceOf(pricing),
  };
}

@Injectable()
export class DigestService {
  private readonly logger = new Logger(DigestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly webhookNotifier: WebhookNotifierService,
  ) {}

  async generateDigest(days = 7): Promise<ExecutiveDigestPayload> {
    const periodDays = Math.min(Math.max(Math.floor(days) || 7, 1), 90);
    const periodEnd = new Date();
    const periodStart = new Date(periodEnd.getTime() - periodDays * 24 * 60 * 60 * 1000);

    this.logger.log(`Generating ${periodDays}-day Executive Competitive Digest...`);

    const competitors = await this.prisma.competitor.findMany({
      include: {
        snapshots: {
          orderBy: { capturedAt: 'desc' },
          take: 1,
        },
        changes: {
          where: {
            // Every scan writes a Change row, including "No changes detected" ones.
            hasChanges: true,
            detectedAt: {
              gte: periodStart,
            },
          },
          include: {
            aiSummary: true,
          },
          orderBy: { detectedAt: 'desc' },
        },
        pricing: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const highlights = competitors.flatMap(toHighlights).sort(mostImportantFirst);
    const competitorBreakdown = competitors.map(toBreakdown);

    const totalChangesInPeriod = highlights.length;
    const highImpactCount = highlights.filter((h) => h.significance === 'HIGH').length;
    const mediumImpactCount = highlights.filter((h) => h.significance === 'MEDIUM').length;
    const lowImpactCount = totalChangesInPeriod - highImpactCount - mediumImpactCount;
    const totalPricingTiers = competitors.reduce((sum, c) => sum + c.pricing.length, 0);

    const [mostChanged] = [...competitorBreakdown].sort((a, b) => b.changesCount - a.changesCount);
    const topMover = mostChanged?.changesCount > 0 ? mostChanged.domain : 'None';

    const executiveBrief =
      competitors.length === 0
        ? 'No competitors are currently tracked. Add competitor URLs to start generating automated weekly executive digests.'
        : totalChangesInPeriod === 0
          ? `Over the last ${periodDays} days, ${competitors.length} tracked competitors remained stable with 0 structural or pricing changes detected across ${totalPricingTiers} monitored pricing tiers.`
          : `Over the last ${periodDays} days, ${competitors.length} tracked competitors recorded ${totalChangesInPeriod} total shifts (${highImpactCount} high-impact, ${mediumImpactCount} medium-impact). ${topMover} led market activity, with ${totalPricingTiers} pricing tiers actively benchmarked.`;

    const digest = {
      generatedAt: new Date().toISOString(),
      periodDays,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
      totalCompetitors: competitors.length,
      totalChangesInPeriod,
      highImpactCount,
      mediumImpactCount,
      lowImpactCount,
      totalPricingTiers,
      topMover,
      executiveBrief,
      highlights,
      competitorBreakdown,
    };
    return { ...digest, markdownReport: buildDigestReport(digest) };
  }

  async dispatchDigestToWebhooks(days = 7): Promise<{
    dispatched: boolean;
    providers: string[];
    message: string;
    digest: ExecutiveDigestPayload;
  }> {
    const digest = await this.generateDigest(days);
    if (!this.webhookNotifier.hasEnabledChannel()) {
      throw new BadRequestException(
        'No active Slack or Discord webhook configured. Open Integrations (⌘I) to connect a channel first.',
      );
    }

    const providers = await this.webhookNotifier.sendDigestNotification({
      title: `${digest.periodDays}-Day Competitive Intelligence Digest`,
      summary: digest.executiveBrief,
      stats: `${digest.totalCompetitors} Competitors | ${digest.totalChangesInPeriod} Shifts (${digest.highImpactCount} High) | Top Mover: ${digest.topMover}`,
      highlights: digest.highlights.map((h) => `[${h.significance}] ${h.competitorDomain}: ${h.summary}`),
    });

    if (providers.length === 0) {
      throw new BadGatewayException(
        'Digest could not be delivered. Check that the webhook URL is still valid in Integrations.',
      );
    }

    return {
      dispatched: true,
      providers,
      message: `Executive Digest delivered to ${providers.join(' & ')}!`,
      digest,
    };
  }

  @Cron(WEEKLY_DIGEST_CRON)
  async handleWeeklyDigestCron(): Promise<void> {
    this.logger.log('Running scheduled weekly Executive Digest check...');
    try {
      if (!this.webhookNotifier.hasEnabledChannel()) {
        this.logger.debug('No external webhooks enabled for weekly digest. Skipping dispatch.');
        return;
      }

      const result = await this.dispatchDigestToWebhooks(7);
      this.logger.log(`Weekly Executive Digest dispatched to: ${result.providers.join(', ')}`);
    } catch (error) {
      this.logger.error(`Weekly Executive Digest cron failed: ${errorMessage(error)}`);
    }
  }
}
