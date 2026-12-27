import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  /** Docker asks this to find out whether the backend is running. */
  @Get('health')
  getHealth() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  }
}
