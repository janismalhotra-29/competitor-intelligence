import { Controller, Get, Post, Query } from '@nestjs/common';
import { DigestService } from './digest.service.js';

@Controller('digest')
export class DigestController {
  constructor(private readonly digestService: DigestService) {}

  @Get()
  async getDigest(@Query('days') days?: string) {
    const parsedDays = days ? parseInt(days, 10) : 7;
    return this.digestService.generateDigest(Number.isNaN(parsedDays) ? 7 : parsedDays);
  }

  @Post('send')
  async sendDigest(@Query('days') days?: string) {
    const parsedDays = days ? parseInt(days, 10) : 7;
    return this.digestService.dispatchDigestToWebhooks(Number.isNaN(parsedDays) ? 7 : parsedDays);
  }
}
