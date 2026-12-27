import { Body, Controller, Get, Put } from '@nestjs/common';
import { SaveOwnCompanyDto } from './dto/save-own-company.dto.js';
import { OwnCompanyService } from './own-company.service.js';

@Controller('own-company')
export class OwnCompanyController {
  constructor(private readonly ownCompany: OwnCompanyService) {}

  @Get()
  find() {
    return this.ownCompany.find();
  }

  @Put()
  save(@Body() dto: SaveOwnCompanyDto) {
    return this.ownCompany.save(dto);
  }
}
