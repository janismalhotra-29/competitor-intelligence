import { Module } from '@nestjs/common';
import { OwnCompanyController } from './own-company.controller.js';
import { OwnCompanyService } from './own-company.service.js';

@Module({
  controllers: [OwnCompanyController],
  providers: [OwnCompanyService],
})
export class OwnCompanyModule {}
