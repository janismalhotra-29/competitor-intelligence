import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AlertsService } from '../alerts/alerts.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { findMentions } from './mentions.js';

const MOST_WORDS = 30;

/** Words to be told about when a competitor starts or stops using them, however small the change is. */
@Injectable()
export class WatchWordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly alerts: AlertsService,
  ) {}

  findAll() {
    return this.prisma.watchWord.findMany({ orderBy: { createdAt: 'asc' } });
  }

  async add(word: string) {
    const words = await this.findAll();
    if (words.some((saved) => saved.word.toLowerCase() === word.toLowerCase()))
      throw new ConflictException(`"${word}" is already on the list.`);
    if (words.length >= MOST_WORDS) throw new BadRequestException(`The list is full. It holds ${MOST_WORDS} words.`);
    return this.prisma.watchWord.create({ data: { word } });
  }

  async remove(id: string) {
    const { count } = await this.prisma.watchWord.deleteMany({ where: { id } });
    if (count === 0) throw new NotFoundException('This word is not on the list.');
    return { id };
  }

  async alertOnMentions(change: { id: string; competitorId: string }, before: string, after: string) {
    const words = (await this.findAll()).map((saved) => saved.word);
    for (const { word, appeared } of findMentions(before, after, words)) {
      await this.alerts.createAlert({
        competitorId: change.competitorId,
        changeId: change.id,
        title: `Watch word: ${word}`,
        message: appeared ? `"${word}" now appears on this page.` : `"${word}" is no longer on this page.`,
        significance: 'HIGH',
      });
    }
  }
}
