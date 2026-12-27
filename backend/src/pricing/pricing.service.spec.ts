import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PricingService } from './pricing.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotFoundException } from '@nestjs/common';

describe('PricingService', () => {
  let service: PricingService;
  let prismaMock: any;

  beforeEach(() => {
    prismaMock = {
      competitor: {
        findUnique: vi.fn(),
      },
      pricingPlan: {
        findMany: vi.fn(),
        deleteMany: vi.fn(),
        create: vi.fn(),
      },
      priceRecord: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn(),
        create: vi.fn(),
      },
    };
    service = new PricingService(prismaMock as unknown as PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getPricingByCompetitor', () => {
    it('should throw NotFoundException if competitor not found', async () => {
      prismaMock.competitor.findUnique.mockResolvedValue(null);
      await expect(service.getPricingByCompetitor('invalid-id')).rejects.toThrow(NotFoundException);
    });

    it('should return pricing plans for existing competitor', async () => {
      prismaMock.competitor.findUnique.mockResolvedValue({ id: 'comp-1' });
      prismaMock.pricingPlan.findMany.mockResolvedValue([{ id: 'plan-1', name: 'Pro', price: '$29' }]);

      const result = await service.getPricingByCompetitor('comp-1');
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Pro');
    });
  });

  describe('generateExecutiveReport', () => {
    it('should throw NotFoundException if competitor not found', async () => {
      prismaMock.competitor.findUnique.mockResolvedValue(null);
      await expect(service.generateExecutiveReport('invalid-id')).rejects.toThrow(NotFoundException);
    });

    it('should generate markdown report with competitor details and pricing', async () => {
      const mockCompetitor = {
        id: 'comp-1',
        url: 'https://example.com',
        createdAt: new Date('2026-10-01'),
        snapshots: [{ pageTitle: 'Example', capturedAt: new Date(), status: 'SUCCESS' }],
        changes: [
          {
            hasChanges: true,
            diffSummary: 'Price change',
            detectedAt: new Date(),
            aiSummary: { significance: 'HIGH', analysis: 'Pro plan increased' },
          },
        ],
        pricing: [{ name: 'Pro', price: '$29', period: 'monthly', features: '["Feature A"]' }],
        alerts: [],
      };

      prismaMock.competitor.findUnique.mockResolvedValue(mockCompetitor);

      const result = await service.generateExecutiveReport('comp-1');
      expect(result.competitorId).toBe('comp-1');
      expect(result.reportMarkdown).toContain('Competitor Intelligence Executive Report');
      expect(result.reportMarkdown).toContain('https://example.com');
      expect(result.reportMarkdown).toContain('Pro');
      expect(result.reportMarkdown).toContain('$29');
    });
  });

  describe('price history', () => {
    const extract = (text: string) => service.extractPricingFromText('comp-1', 'snap-1', text);

    beforeEach(() => {
      prismaMock.competitor.findUnique.mockResolvedValue({ id: 'comp-1' });
      prismaMock.pricingPlan.findMany.mockResolvedValue([]);
    });

    it('should add a record only when a price changes', async () => {
      await extract('Pro Plan: $29/mo');
      const { data } = prismaMock.priceRecord.create.mock.calls[0][0];
      expect(JSON.parse(data.plans)).toEqual([{ name: 'Pro', price: '$29', period: 'monthly' }]);

      prismaMock.priceRecord.findFirst.mockResolvedValue({ plans: data.plans });
      await extract('Pro Plan: $29/mo');
      expect(prismaMock.priceRecord.create).toHaveBeenCalledTimes(1);

      await extract('Pro Plan: $39/mo');
      expect(prismaMock.priceRecord.create).toHaveBeenCalledTimes(2);
    });

    it('should not record anything when no prices are found', async () => {
      await extract('A page about planning.');
      expect(prismaMock.priceRecord.create).not.toHaveBeenCalled();
    });

    it('should return the history oldest first with parsed plans', async () => {
      const recordedAt = new Date('2026-12-01');
      prismaMock.priceRecord.findMany.mockResolvedValue([
        { recordedAt, plans: '[{"name":"Pro","price":"$29","period":"monthly"}]' },
      ]);

      expect(await service.getPriceHistory('comp-1')).toEqual([
        { recordedAt, plans: [{ name: 'Pro', price: '$29', period: 'monthly' }] },
      ]);
    });
  });

  describe('extractPricingFromText', () => {
    it('should return empty array for empty text', async () => {
      const result = await service.extractPricingFromText('comp-1', 'snap-1', '');
      expect(result).toEqual([]);
    });

    it('should not fabricate pricing plans for generic text with the word plan', async () => {
      prismaMock.competitor.findUnique.mockResolvedValue({ id: 'comp-1' });
      prismaMock.pricingPlan.findMany.mockResolvedValue([]);

      const result = await service.extractPricingFromText(
        'comp-1',
        'snap-1',
        'Wikipedia is an encyclopedia with an editorial plan for volunteer editors.',
      );

      expect(prismaMock.pricingPlan.create).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it('should extract authentic heuristic plans when actual currency prices are present', async () => {
      prismaMock.competitor.findUnique.mockResolvedValue({ id: 'comp-1' });
      prismaMock.pricingPlan.findMany.mockResolvedValue([{ id: 'plan-1', name: 'Pro', price: '$29' }]);

      const result = await service.extractPricingFromText(
        'comp-1',
        'snap-1',
        'Check out our Pro Plan: $29/mo with unlimited monitoring and alerts.',
      );

      expect(prismaMock.pricingPlan.deleteMany).toHaveBeenCalled();
      expect(prismaMock.pricingPlan.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: 'Pro',
            price: '$29',
            period: 'monthly',
          }),
        }),
      );
      expect(result).toBeDefined();
    });

    it('should send a request OpenAI accepts and save the plans it returns', async () => {
      const plans = [{ name: 'Pro', price: '$29', period: null, features: ['SSO'] }];
      const parse = vi.fn().mockResolvedValue({ choices: [{ message: { parsed: { plans } } }] });
      (service as any).openai = { chat: { completions: { parse } } };
      prismaMock.competitor.findUnique.mockResolvedValue({ id: 'comp-1' });
      prismaMock.pricingPlan.findMany.mockResolvedValue([]);

      await service.extractPricingFromText('comp-1', 'snap-1', 'Pro $29');

      // Building the request throws if the schema is not valid for Structured Outputs
      expect(parse).toHaveBeenCalledTimes(1);
      const schema = parse.mock.calls[0][0].response_format.json_schema.schema;
      expect(schema.properties.plans.items.required).toEqual(['name', 'price', 'period', 'features']);
      expect(prismaMock.pricingPlan.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ name: 'Pro', price: '$29', features: '["SSO"]' }),
      });
    });

    it('should keep saved plans when the OpenAI call fails', async () => {
      const saved = [{ id: 'plan-1', name: 'Pro', price: '$29' }];
      prismaMock.competitor.findUnique.mockResolvedValue({ id: 'comp-1' });
      prismaMock.pricingPlan.findMany.mockResolvedValue(saved);
      (service as any).openai = {
        chat: { completions: { parse: vi.fn().mockRejectedValue(new Error('429 rate limited')) } },
      };

      const result = await service.extractPricingFromText('comp-1', 'snap-2', 'Pro $29');

      expect(prismaMock.pricingPlan.deleteMany).not.toHaveBeenCalled();
      expect(result).toEqual(saved);
    });
  });
});
