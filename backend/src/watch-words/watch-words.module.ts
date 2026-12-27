import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module.js';
import { WatchWordsController } from './watch-words.controller.js';
import { WatchWordsService } from './watch-words.service.js';

@Module({
  imports: [AlertsModule],
  controllers: [WatchWordsController],
  providers: [WatchWordsService],
  exports: [WatchWordsService],
})
export class WatchWordsModule {}
