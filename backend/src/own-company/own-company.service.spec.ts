import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { OwnCompanyService } from './own-company.service.js';

describe('OwnCompanyService', () => {
  const ownCompany = { findUnique: vi.fn(), upsert: vi.fn() };
  const service = new OwnCompanyService({ ownCompany } as unknown as PrismaService);

  beforeEach(() => vi.resetAllMocks());

  it('should answer with empty fields before anything was saved', async () => {
    ownCompany.findUnique.mockResolvedValue(null);
    expect(await service.find()).toEqual({ name: '', price: '', features: [] });
  });

  it('should save each feature once, without empty ones', async () => {
    ownCompany.findUnique.mockResolvedValue({ name: 'Acme', price: '$12', features: '["SSO"]' });
    await service.save({ name: ' Acme ', price: '$12', features: ['Boards', ' ', 'sso', 'SSO '] });
    expect(ownCompany.upsert.mock.calls[0][0].update).toEqual({
      name: 'Acme',
      price: '$12',
      features: '["Boards","SSO"]',
    });
  });
});
