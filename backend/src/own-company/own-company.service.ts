import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { SaveOwnCompanyDto } from './dto/save-own-company.dto.js';

/** There is one team per installation, so there is one row */
const ID = 'own';

/** The company that the competitors are compared with. */
@Injectable()
export class OwnCompanyService {
  constructor(private readonly prisma: PrismaService) {}

  async find() {
    const row = await this.prisma.ownCompany.findUnique({ where: { id: ID } });
    return row
      ? { name: row.name, price: row.price, features: JSON.parse(row.features) as string[] }
      : { name: '', price: '', features: [] };
  }

  async save({ name, price, features }: SaveOwnCompanyDto) {
    const unique = [
      ...new Map(
        features
          .map((f) => f.trim())
          .filter(Boolean)
          .map((f) => [f.toLowerCase(), f]),
      ).values(),
    ];
    const data = { name: name.trim(), price: price.trim(), features: JSON.stringify(unique) };
    await this.prisma.ownCompany.upsert({ where: { id: ID }, create: { id: ID, ...data }, update: data });
    return this.find();
  }
}
