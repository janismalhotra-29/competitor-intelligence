import { Injectable, ConflictException, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCompetitorDto } from './dto/create-competitor.dto.js';
import { hasPrismaCode } from '../common/errors.js';
import { validatePublicUrl } from '../common/url-validator.js';

@Injectable()
export class CompetitorsService {
  constructor(private prisma: PrismaService) {}

  async create(createCompetitorDto: CreateCompetitorDto) {
    const validation = await validatePublicUrl(createCompetitorDto.url);
    if (!validation.valid) {
      throw new BadRequestException(validation.reason || 'Invalid competitor URL');
    }

    try {
      return await this.prisma.competitor.create({
        data: { url: createCompetitorDto.url },
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Competitor URL already exists');
      }
      throw new BadRequestException('Invalid data');
    }
  }

  async findAll() {
    return this.prisma.competitor.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async remove(id: string) {
    try {
      return await this.prisma.competitor.delete({
        where: { id },
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2025')) {
        throw new NotFoundException('Competitor not found');
      }
      throw new BadRequestException('Failed to delete competitor');
    }
  }
}
