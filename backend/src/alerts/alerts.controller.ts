import { Controller, Get, Post, Patch, Param, Query, Body } from '@nestjs/common';
import { AlertsService } from './alerts.service.js';
import { UpdateWebhookConfigDto, TestWebhookDto } from './dto/webhook-config.dto.js';

@Controller('alerts')
export class AlertsController {
  constructor(private alertsService: AlertsService) {}

  @Get()
  async getAlerts(@Query('unread') unread?: string) {
    const unreadOnly = unread === 'true';
    return this.alertsService.findAll(unreadOnly);
  }

  @Get('config')
  async getConfig() {
    return this.alertsService.getWebhookConfig();
  }

  @Post('config')
  async updateConfig(@Body() dto: UpdateWebhookConfigDto) {
    return this.alertsService.updateWebhookConfig(dto);
  }

  @Post('test-webhook')
  async testWebhook(@Body() dto: TestWebhookDto) {
    return this.alertsService.sendTestWebhook(dto.provider, dto.webhookUrl);
  }

  @Patch('read-all')
  async markAllAsRead() {
    return this.alertsService.markAllAsRead();
  }

  @Patch(':id/read')
  async markAsRead(@Param('id') id: string) {
    return this.alertsService.markAsRead(id);
  }
}
