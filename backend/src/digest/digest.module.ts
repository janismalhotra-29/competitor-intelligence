import { Module } from '@nestjs/common';
import { DigestController } from './digest.controller.js';
import { DigestService } from './digest.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AlertsModule } from '../alerts/alerts.module.js';

@Module({
  imports: [PrismaModule, AlertsModule],
  controllers: [DigestController],
  providers: [DigestService],
  exports: [DigestService],
})
export class DigestModule {}
