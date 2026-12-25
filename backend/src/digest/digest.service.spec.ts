import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { DigestService } from './digest.service.js';

describe('DigestService', () => {
  let service: DigestService;
  let mockPrisma: any;
  let mockWebhookNotifier: any;

  beforeEach(() => {
    mockPrisma = {
      competitor: {
        findMany: vi.fn(),
      },
    };
    mockWebhookNotifier = {
      getConfig: vi.fn(),
      sendDigestNotification: vi.fn(),
    };
    service = new DigestService(mockPrisma, mockWebhookNotifier);
  });

  it('should generate an empty digest when no competitors are tracked', async () => {
    mockPrisma.competitor.findMany.mockResolvedValue([]);

    const digest = await service.generateDigest(7);

    expect(digest.totalCompetitors).toBe(0);
    expect(digest.totalChangesInPeriod).toBe(0);
    expect(digest.topMover).toBe('None');
    expect(digest.executiveBrief).toContain('No competitors are currently tracked');
    expect(digest.markdownReport).toContain('Executive Competitive Digest');
  });

  it('should aggregate competitor changes, highlights, and pricing properly', async () => {
    const now = new Date();
    mockPrisma.competitor.findMany.mockResolvedValue([
      {
        id: 'comp-1',
        url: 'https://linear.app',
        createdAt: now,
        snapshots: [{ pageTitle: 'Linear – Planning Products', capturedAt: now }],
        changes: [
          {
            id: 'chg-1',
            diffSummary: 'Updated headline copy',
            detectedAt: now,
            aiSummary: { analysis: 'Repositioned as full product planning suite', significance: 'HIGH' },
          },
          {
            id: 'chg-2',
            diffSummary: 'Minor footer tweak',
            detectedAt: now,
            aiSummary: { analysis: 'Added security link', significance: 'LOW' },
          },
        ],
        pricing: [
          { name: 'Free', price: '$0', period: 'monthly' },
          { name: 'Standard', price: '$8', period: 'monthly' },
        ],
      },
      {
        id: 'comp-2',
        url: 'https://asana.com',
        createdAt: now,
        snapshots: [{ pageTitle: 'Asana Work Management', capturedAt: now }],
        changes: [],
        pricing: [{ name: 'Starter', price: '$10.99', period: 'monthly' }],
      },
    ]);

    const digest = await service.generateDigest(7);

    expect(digest.totalCompetitors).toBe(2);
    expect(digest.totalChangesInPeriod).toBe(2);
    expect(digest.highImpactCount).toBe(1);
    expect(digest.lowImpactCount).toBe(1);
    expect(digest.totalPricingTiers).toBe(3);
    expect(digest.topMover).toBe('linear.app');
    expect(digest.highlights[0].significance).toBe('HIGH');
    expect(digest.competitorBreakdown).toHaveLength(2);
    expect(digest.competitorBreakdown[0].lowestPrice).toBe('$0');
    expect(digest.markdownReport).toContain('linear.app');
    expect(digest.markdownReport).toContain('asana.com');
  });

  it('should throw BadRequestException if no webhooks are enabled when dispatching digest', async () => {
    mockPrisma.competitor.findMany.mockResolvedValue([]);
    mockWebhookNotifier.getConfig.mockReturnValue({
      slackWebhookUrl: '',
      discordWebhookUrl: '',
      minSeverity: 'HIGH',
      slackEnabled: false,
      discordEnabled: false,
    });

    await expect(service.dispatchDigestToWebhooks(7)).rejects.toThrow(BadRequestException);
  });

  it('should dispatch digest to enabled Slack/Discord webhooks', async () => {
    mockPrisma.competitor.findMany.mockResolvedValue([]);
    mockWebhookNotifier.getConfig.mockReturnValue({
      slackWebhookUrl: 'https://hooks.slack.com/services/T00/B00/XYZ',
      discordWebhookUrl: '',
      minSeverity: 'HIGH',
      slackEnabled: true,
      discordEnabled: false,
    });
    mockWebhookNotifier.sendDigestNotification.mockResolvedValue(['Slack']);

    const res = await service.dispatchDigestToWebhooks(7);

    expect(res.dispatched).toBe(true);
    expect(res.providers).toEqual(['Slack']);
    expect(mockWebhookNotifier.sendDigestNotification).toHaveBeenCalledTimes(1);
  });

  it('should only query real changes, not "no change" scan records', async () => {
    mockPrisma.competitor.findMany.mockResolvedValue([]);

    await service.generateDigest(7);

    const query = mockPrisma.competitor.findMany.mock.calls[0][0];
    expect(query.include.changes.where.hasChanges).toBe(true);
  });

  it('should not name a top mover when nothing changed', async () => {
    mockPrisma.competitor.findMany.mockResolvedValue([
      { id: 'c1', url: 'https://quiet.com', createdAt: new Date(), snapshots: [], changes: [], pricing: [] },
    ]);

    const digest = await service.generateDigest(7);

    expect(digest.topMover).toBe('None');
  });

  it('should report an error when no channel accepted the digest', async () => {
    mockPrisma.competitor.findMany.mockResolvedValue([]);
    mockWebhookNotifier.getConfig.mockReturnValue({
      slackWebhookUrl: 'https://hooks.slack.com/services/T00/B00/XYZ',
      slackEnabled: true,
      discordEnabled: false,
    });
    mockWebhookNotifier.sendDigestNotification.mockResolvedValue([]);

    await expect(service.dispatchDigestToWebhooks(7)).rejects.toThrow(BadGatewayException);
  });
});
