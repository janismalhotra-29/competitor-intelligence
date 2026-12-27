import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { extractDomain } from '../common/domain.js';
import { parseFeatures } from '../common/plan-features.js';
import {
  buildBattlecardReport,
  type BattlecardPayload,
  type CompetitorBenchmarkSummary,
  type FeatureMatrixItem,
} from './battlecard-report.js';

interface PricedTier {
  price: string | null;
  period: string | null;
}

/**
 * Finds the cheapest tier in each currency, compared per month.
 * Currencies are kept apart because their numbers are not comparable without exchange rates.
 */
export function summarizeLowestPrices(tiers: PricedTier[]): string {
  const lowest = new Map<string, { monthly: number; label: string }>();

  for (const { price, period } of tiers) {
    if (!price) continue;
    if (/^\s*free\b/i.test(price)) return 'Free';

    const match = price.match(/([^\d\s,]*)\s*(\d[\d,]*(?:\.\d+)?)/);
    if (!match) continue; // e.g. "Custom"

    const amount = parseFloat(match[2].replace(/,/g, ''));
    if (amount === 0) return 'Free';

    const isYearly = /year|yr|annual/i.test(period ?? '');
    const isOneTime = /one[- ]?time/i.test(period ?? '');
    const currency = match[1];
    const monthly = isYearly ? amount / 12 : amount;
    const suffix = isOneTime ? ' one-time' : isYearly ? '/yr' : '/mo';

    const current = lowest.get(currency);
    if (!current || monthly < current.monthly) {
      lowest.set(currency, { monthly, label: `${currency}${match[2]}${suffix}` });
    }
  }

  return lowest.size > 0 ? Array.from(lowest.values(), (p) => p.label).join(', ') : 'Not listed';
}

@Injectable()
export class BattlecardService {
  private readonly logger = new Logger(BattlecardService.name);

  constructor(private readonly prisma: PrismaService) {}

  async generateBattlecard(): Promise<BattlecardPayload> {
    this.logger.log('Generating competitive intelligence battlecard and benchmarking matrix...');

    const competitorsData = await this.prisma.competitor.findMany({
      include: {
        snapshots: {
          orderBy: { capturedAt: 'desc' },
          take: 5,
        },
        changes: {
          // Every scan writes a Change row, including "No changes detected" ones.
          where: { hasChanges: true },
          orderBy: { detectedAt: 'desc' },
        },
        pricing: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const competitors: CompetitorBenchmarkSummary[] = competitorsData.map((c) => {
      const domain = extractDomain(c.url);
      const latestSnapshot = c.snapshots[0];
      const totalChanges = c.changes.length;

      let velocity: 'HIGH' | 'MODERATE' | 'LOW' = 'LOW';
      if (totalChanges >= 10) {
        velocity = 'HIGH';
      } else if (totalChanges >= 3) {
        velocity = 'MODERATE';
      }

      const pricingTiers = c.pricing.map(({ name, price, period, features }) => ({
        name,
        price,
        period,
        features: parseFeatures(features),
      }));

      return {
        id: c.id,
        url: c.url,
        domain,
        headline: latestSnapshot?.pageTitle || `${domain} Landing Page`,
        velocity,
        totalChanges,
        totalSnapshots: c.snapshots.length,
        lastChecked: latestSnapshot?.capturedAt || c.createdAt,
        pricingTiers,
      };
    });

    const customFeaturesSet = new Set<string>();
    competitors.forEach((c) => {
      c.pricingTiers.forEach((p) => {
        p.features.forEach((f) => customFeaturesSet.add(f.trim()));
      });
    });

    // Only features read from competitors' own pages belong here
    const featureMatrix: FeatureMatrixItem[] = Array.from(customFeaturesSet).map((feature) => {
      const availability: Record<string, boolean> = {};

      competitors.forEach((c) => {
        availability[c.domain] = c.pricingTiers.some((p) =>
          p.features.some((f) => f.trim().toLowerCase() === feature.toLowerCase()),
        );
      });

      return {
        feature,
        availability,
      };
    });

    const totalCompetitors = competitors.length;
    let mostActiveCompetitor = 'None';
    let highestChanges = 0;

    competitors.forEach((c) => {
      if (c.totalChanges > highestChanges) {
        highestChanges = c.totalChanges;
        mostActiveCompetitor = c.domain;
      }
    });

    const lowestEntryPrice = summarizeLowestPrices(competitors.flatMap((c) => c.pricingTiers));

    // Built only from recorded data
    const pricedCount = competitors.filter((c) => c.pricingTiers.length > 0).length;

    const strategicSummary =
      `Monitoring ${totalCompetitors} competitor(s). ` +
      (highestChanges > 0
        ? `${mostActiveCompetitor} is the most active, with ${highestChanges} detected change(s). `
        : 'No website changes have been detected yet. ') +
      (pricedCount > 0
        ? `${pricedCount} of ${totalCompetitors} publish pricing, with the lowest entry price at ${lowestEntryPrice}. `
        : 'No published pricing has been found yet. ') +
      `${featureMatrix.length} feature(s) were identified from their pricing pages.`;

    const battlecard = {
      generatedAt: new Date().toISOString(),
      totalCompetitors,
      mostActiveCompetitor,
      lowestEntryPrice,
      totalTrackedFeatures: featureMatrix.length,
      competitors,
      featureMatrix,
      strategicSummary,
    };
    return { ...battlecard, markdownReport: buildBattlecardReport(battlecard) };
  }
}
