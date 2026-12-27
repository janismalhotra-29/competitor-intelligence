import { Module } from '@nestjs/common';
import { BrowserModule } from '../browser/browser.module.js';
import { CrawlerService } from './crawler.service.js';

@Module({
  imports: [BrowserModule],
  providers: [CrawlerService],
  exports: [CrawlerService],
})
export class CrawlerModule {}
