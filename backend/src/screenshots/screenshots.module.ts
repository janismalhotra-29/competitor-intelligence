import { Module } from '@nestjs/common';
import { BrowserModule } from '../browser/browser.module.js';
import { ScreenshotService } from './screenshot.service.js';
import { ScreenshotsController } from './screenshots.controller.js';

@Module({
  imports: [BrowserModule],
  controllers: [ScreenshotsController],
  providers: [ScreenshotService],
  exports: [ScreenshotService],
})
export class ScreenshotsModule {}
