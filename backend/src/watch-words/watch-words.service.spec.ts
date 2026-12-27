import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AlertsService } from '../alerts/alerts.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { WatchWordsService } from './watch-words.service.js';

describe('WatchWordsService', () => {
  const watchWord = { findMany: vi.fn(), create: vi.fn(), deleteMany: vi.fn() };
  const createAlert = vi.fn();
  let service: WatchWordsService;

  beforeEach(() => {
    vi.resetAllMocks();
    watchWord.findMany.mockResolvedValue([
      { id: '1', word: 'Free trial' },
      { id: '2', word: 'SSO' },
    ]);
    service = new WatchWordsService(
      { watchWord } as unknown as PrismaService,
      { createAlert } as unknown as AlertsService,
    );
  });

  it('should refuse a word that is already there in another case', async () => {
    await expect(service.add('free TRIAL')).rejects.toThrow(ConflictException);
    expect(watchWord.create).not.toHaveBeenCalled();
  });

  it('should refuse more words than the list holds', async () => {
    watchWord.findMany.mockResolvedValue(Array.from({ length: 30 }, (_, i) => ({ word: `word ${i}` })));
    await expect(service.add('one more')).rejects.toThrow(BadRequestException);
  });

  it('should say when a word to remove is not there', async () => {
    watchWord.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.remove('x')).rejects.toThrow(NotFoundException);
  });

  it('should send one alert per word that came or went', async () => {
    await service.alertOnMentions({ id: 'change', competitorId: 'acme' }, 'SSO included', 'Start a free trial');
    expect(createAlert.mock.calls.map(([alert]) => alert.message)).toEqual([
      '"Free trial" now appears on this page.',
      '"SSO" is no longer on this page.',
    ]);
    expect(createAlert).toHaveBeenCalledWith(
      expect.objectContaining({ competitorId: 'acme', changeId: 'change', significance: 'HIGH' }),
    );
  });
});
