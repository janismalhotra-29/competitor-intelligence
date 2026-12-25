import { Injectable, Logger, BadGatewayException, BadRequestException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { WebhookNotifierService } from '../alerts/webhook-notifier.service.js';

// Monday 08:00 server time: well after the nightly crawl, so the digest includes its results.
const WEEKLY_DIGEST_CRON = '0 8 * * 1';

export interface DigestHighlight {
  id: string;
  competitorDomain: string;
  competitorUrl: string;
  significance: 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE' | 'UNKNOWN';
  summary: string;
  diffSummary: string | null;
  detectedAt: string;
}

export interface DigestCompetitorBreakdown {
  id: string;
  domain: string;
  url: string;
  changesCount: number;
  highImpactCount: number;
  latestHeadline: string;
  pricingCount: number;
  lowestPrice: string;
}

export interface ExecutiveDigestPayload {
  generatedAt: string;
  periodDays: number;
  periodStart: string;
  periodEnd: string;
  totalCompetitors: number;
  totalChangesInPeriod: number;
  highImpactCount: number;
  mediumImpactCount: number;
  lowImpactCount: number;
  totalPricingTiers: number;
  topMover: string;
  executiveBrief: string;
  highlights: DigestHighlight[];
  competitorBreakdown: DigestCompetitorBreakdown[];
  markdownReport: string;
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url.replace(/https?:\/\//, '').split('/')[0] || url;
  }
}

function parseNumericPrice(priceStr: string | null): number | null {
  if (!priceStr) return null;
  const lower = priceStr.toLowerCase();
  if (lower.includes('free') || lower === '$0' || lower === '0') return 0;
  const match = priceStr.match(/[\d,.]+/);
  if (!match) return null;
  const num = parseFloat(match[0].replace(/,/g, ''));
  return Number.isNaN(num) ? null : num;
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

    let totalChangesInPeriod = 0;
    let highImpactCount = 0;
    let mediumImpactCount = 0;
    let lowImpactCount = 0;
    let totalPricingTiers = 0;

    const highlights: DigestHighlight[] = [];
    const competitorBreakdown: DigestCompetitorBreakdown[] = [];

    for (const comp of competitors) {
      const domain = extractDomain(comp.url);
      const changesCount = comp.changes.length;
      totalChangesInPeriod += changesCount;
      totalPricingTiers += comp.pricing.length;

      let compHighCount = 0;

      for (const ch of comp.changes) {
        const sig = ((ch.aiSummary?.significance || 'LOW').toUpperCase()) as DigestHighlight['significance'];
        if (sig === 'HIGH') {
          highImpactCount++;
          compHighCount++;
        } else if (sig === 'MEDIUM') {
          mediumImpactCount++;
        } else {
          lowImpactCount++;
        }

        highlights.push({
          id: ch.id,
          competitorDomain: domain,
          competitorUrl: comp.url,
          significance: sig,
          summary: ch.aiSummary?.analysis || ch.diffSummary || 'Detected layout or copy modification.',
          diffSummary: ch.diffSummary,
          detectedAt: ch.detectedAt.toISOString(),
        });
      }

      // Compute lowest pricing tier for this competitor
      let lowestNumeric = Infinity;
      let lowestPrice = comp.pricing.length > 0 ? comp.pricing[0].price : 'Unlisted';
      for (const tier of comp.pricing) {
        const val = parseNumericPrice(tier.price);
        if (val !== null && val < lowestNumeric) {
          lowestNumeric = val;
          lowestPrice = tier.price || 'Free';
        }
      }

      competitorBreakdown.push({
        id: comp.id,
        domain,
        url: comp.url,
        changesCount,
        highImpactCount: compHighCount,
        latestHeadline: comp.snapshots[0]?.pageTitle || `${domain} Landing Page`,
        pricingCount: comp.pricing.length,
        lowestPrice,
      });
    }

    // Sort highlights: HIGH -> MEDIUM -> LOW, then newest
    const sigOrder: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1, NONE: 0, UNKNOWN: 0 };
    highlights.sort((a, b) => {
      const diff = (sigOrder[b.significance] ?? 0) - (sigOrder[a.significance] ?? 0);
      if (diff !== 0) return diff;
      return new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime();
    });

    // Top mover
    const sortedByChanges = [...competitorBreakdown].sort((a, b) => b.changesCount - a.changesCount);
    const topMover =
      sortedByChanges.length > 0 && sortedByChanges[0].changesCount > 0
        ? sortedByChanges[0].domain
        : 'None';

    const executiveBrief =
      competitors.length === 0
        ? 'No competitors are currently tracked. Add competitor URLs to start generating automated weekly executive digests.'
        : totalChangesInPeriod === 0
          ? `Over the last ${periodDays} days, ${competitors.length} tracked competitors remained stable with 0 structural or pricing changes detected across ${totalPricingTiers} monitored pricing tiers.`
          : `Over the last ${periodDays} days, ${competitors.length} tracked competitors recorded ${totalChangesInPeriod} total shifts (${highImpactCount} high-impact, ${mediumImpactCount} medium-impact). ${topMover} led market activity, with ${totalPricingTiers} pricing tiers actively benchmarked.`;

    const generatedAt = new Date().toISOString();
    const markdownReport = this.buildMarkdownDigest({
      generatedAt,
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
    });

    return {
      generatedAt,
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
      markdownReport,
    };
  }

  async dispatchDigestToWebhooks(days = 7): Promise<{
    dispatched: boolean;
    providers: string[];
    message: string;
    digest: ExecutiveDigestPayload;
  }> {
    const digest = await this.generateDigest(days);
    const config = this.webhookNotifier.getConfig();
    const hasSlack = config.slackEnabled && Boolean(config.slackWebhookUrl);
    const hasDiscord = config.discordEnabled && Boolean(config.discordWebhookUrl);

    if (!hasSlack && !hasDiscord) {
      throw new BadRequestException(
        'No active Slack or Discord webhook configured. Open Integrations (⌘I) to connect a channel first.',
      );
    }

    const providers = await this.webhookNotifier.sendDigestNotification({
      title: `${digest.periodDays}-Day Competitive Intelligence Digest`,
      summary: digest.executiveBrief,
      stats: `${digest.totalCompetitors} Competitors | ${digest.totalChangesInPeriod} Shifts (${digest.highImpactCount} High) | Top Mover: ${digest.topMover}`,
      highlights: digest.highlights.map(
        (h) => `[${h.significance}] ${h.competitorDomain}: ${h.summary}`,
      ),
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
      const config = this.webhookNotifier.getConfig();
      if (
        (!config.slackEnabled || !config.slackWebhookUrl) &&
        (!config.discordEnabled || !config.discordWebhookUrl)
      ) {
        this.logger.debug('No external webhooks enabled for weekly digest. Skipping dispatch.');
        return;
      }

      const result = await this.dispatchDigestToWebhooks(7);
      this.logger.log(`Weekly Executive Digest dispatched to: ${result.providers.join(', ')}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Weekly Executive Digest cron failed: ${msg}`);
    }
  }

  private buildMarkdownDigest(data: Omit<ExecutiveDigestPayload, 'markdownReport'>): string {
    const dateLabel = new Date(data.generatedAt).toLocaleString();
    const lines: string[] = [];

    lines.push(`# 📑 ${data.periodDays}-Day Executive Competitive Digest`);
    lines.push(`*Generated on: ${dateLabel}*`);
    lines.push('');
    lines.push('---');
    lines.push('');
    lines.push('## 1. Executive Brief');
    lines.push(`> ${data.executiveBrief}`);
    lines.push('');
    lines.push('## 2. Period Scorecard');
    lines.push(`- **Monitored Competitors:** ${data.totalCompetitors}`);
    lines.push(`- **Total Changes Detected:** ${data.totalChangesInPeriod}`);
    lines.push(`- **High-Impact Shifts:** ${data.highImpactCount}`);
    lines.push(`- **Medium-Impact Shifts:** ${data.mediumImpactCount}`);
    lines.push(`- **Top Mover:** ${data.topMover}`);
    lines.push(`- **Pricing Tiers Tracked:** ${data.totalPricingTiers}`);
    lines.push('');
    lines.push('## 3. Key Competitive Highlights');
    if (data.highlights.length === 0) {
      lines.push('*No significant changes recorded in this period.*');
    } else {
      for (const h of data.highlights) {
        lines.push(`- **[${h.significance}] ${h.competitorDomain}** (${new Date(h.detectedAt).toLocaleDateString()}): ${h.summary}`);
      }
    }
    lines.push('');
    lines.push('## 4. Competitor Breakdown');
    lines.push('| Domain | Changes | High Impact | Pricing Tiers | Entry Price | Latest Headline |');
    lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
    for (const c of data.competitorBreakdown) {
      lines.push(`| ${c.domain} | ${c.changesCount} | ${c.highImpactCount} | ${c.pricingCount} | ${c.lowestPrice} | ${c.latestHeadline} |`);
    }
    lines.push('');
    lines.push('---');
    lines.push('*Generated automatically by Competitor Intelligence Platform*');

    return lines.join('\n');
  }
}
