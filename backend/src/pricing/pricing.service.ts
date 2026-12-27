import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type OpenAI from 'openai';
import { z } from 'zod';
import { zodResponseFormat } from 'openai/helpers/zod';
import { findPlansInText, type ExtractedPlan } from './price-text.js';
import { buildCompetitorReport } from './competitor-report.js';
import { createOpenAiClient, getOpenAiModel } from '../common/openai.js';

const PricingExtractionSchema = z.object({
  plans: z.array(
    z.object({
      name: z.string().describe('Tier name, e.g. Free, Starter, Pro, Team, Enterprise'),
      price: z.string().describe('Price with currency, e.g. $0, $29, ₹999, Custom'),
      // Structured Outputs requires every field, so "not stated" is null rather than missing
      period: z.string().nullable().describe('Billing frequency, e.g. monthly, yearly, one-time. Null if not stated'),
      features: z
        .array(z.string())
        .nullable()
        .describe('Key highlights/features of this tier. Null if none are listed'),
    }),
  ),
});

@Injectable()
export class PricingService {
  private readonly logger = new Logger(PricingService.name);
  private readonly openai: OpenAI | null;

  constructor(private prisma: PrismaService) {
    this.openai = createOpenAiClient();
  }

  async extractPricingFromText(competitorId: string, snapshotId: string, text: string) {
    this.logger.log(`Extracting pricing for competitor ${competitorId}`);
    if (!text || text.trim().length === 0) return [];

    let extractedPlans: ExtractedPlan[] = [];

    if (this.openai) {
      try {
        const response = await this.openai.chat.completions.parse({
          model: getOpenAiModel(),
          messages: [
            {
              role: 'system',
              content:
                'You are a rigorous business intelligence extraction agent. Extract only explicit pricing tiers and plan details from the provided webpage text. If no explicit pricing tables or tiers exist with concrete currency amounts or stated custom pricing, return an empty plans array. CRITICAL: NEVER invent, hallucinate, or assume plans that are not explicitly stated in the text.',
            },
            {
              role: 'user',
              content: `WEBPAGE CONTENT:\n${text.slice(0, 8000)}`,
            },
          ],
          response_format: zodResponseFormat(PricingExtractionSchema, 'pricing_extraction'),
        });

        const parsed = response.choices[0]?.message?.parsed;
        if (parsed && Array.isArray(parsed.plans)) {
          extractedPlans = parsed.plans;
        }
      } catch (err) {
        // A failed call says nothing about the page, so keep the plans already saved
        this.logger.error('Failed to parse pricing via OpenAI. Keeping existing plans.', err);
        return this.getPricingByCompetitor(competitorId);
      }
    } else {
      // Heuristic extraction when API key is not present - strictly grounded, no fabrication
      this.logger.log('Running heuristic pricing extraction...');
      extractedPlans = findPlansInText(text);
    }

    // Always sync with database: replace with authentically identified plans
    await this.prisma.pricingPlan.deleteMany({
      where: { competitorId },
    });

    if (extractedPlans.length > 0) {
      for (const plan of extractedPlans) {
        await this.prisma.pricingPlan.create({
          data: {
            competitorId,
            snapshotId,
            name: plan.name,
            price: plan.price,
            period: plan.period || 'monthly',
            features: plan.features ? JSON.stringify(plan.features) : null,
          },
        });
      }
      await this.recordPrices(competitorId, extractedPlans);
      this.logger.log(`Saved ${extractedPlans.length} authentic pricing plans for competitor ${competitorId}`);
    } else {
      this.logger.log(`No explicit pricing tables detected for competitor ${competitorId}`);
    }

    return this.getPricingByCompetitor(competitorId);
  }

  /** Adds to the price history, but only when a name, price or period differs from the last record. */
  private async recordPrices(competitorId: string, extracted: ExtractedPlan[]) {
    const plans = JSON.stringify(
      extracted
        .map(({ name, price, period }) => ({ name, price, period: period || 'monthly' }))
        // Order on the page is not a price change
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
    const last = await this.prisma.priceRecord.findFirst({
      where: { competitorId },
      orderBy: { recordedAt: 'desc' },
    });
    if (last?.plans !== plans) {
      await this.prisma.priceRecord.create({ data: { competitorId, plans } });
    }
  }

  async getPriceHistory(competitorId: string) {
    const records = await this.prisma.priceRecord.findMany({
      where: { competitorId },
      orderBy: { recordedAt: 'asc' },
    });
    return records.map(({ recordedAt, plans }) => ({ recordedAt, plans: JSON.parse(plans) }));
  }

  async getPricingByCompetitor(competitorId: string) {
    const competitor = await this.prisma.competitor.findUnique({
      where: { id: competitorId },
    });
    if (!competitor) {
      throw new NotFoundException('Competitor not found');
    }

    return this.prisma.pricingPlan.findMany({
      where: { competitorId },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async generateExecutiveReport(competitorId: string) {
    const competitor = await this.prisma.competitor.findUnique({
      where: { id: competitorId },
      include: {
        snapshots: {
          orderBy: { capturedAt: 'desc' },
          take: 5,
        },
        changes: {
          orderBy: { detectedAt: 'desc' },
          take: 5,
          include: { aiSummary: true },
        },
        pricing: true,
        alerts: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    if (!competitor) {
      throw new NotFoundException('Competitor not found');
    }

    return {
      competitorId,
      competitorUrl: competitor.url,
      generatedAt: new Date().toISOString(),
      reportMarkdown: buildCompetitorReport(competitor),
    };
  }
}
