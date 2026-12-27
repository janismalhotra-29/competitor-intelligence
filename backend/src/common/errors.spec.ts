import { errorMessage, hasPrismaCode } from './errors.js';

describe('errors', () => {
  it('finds a message in whatever was thrown', () => {
    expect(errorMessage(new Error('Too slow'))).toBe('Too slow');
    expect(errorMessage('Too slow')).toBe('Too slow');
    expect(errorMessage(undefined)).toBe('undefined');
  });

  it('recognizes Prisma errors by their code', () => {
    expect(hasPrismaCode({ code: 'P2025' }, 'P2025')).toBe(true);
    expect(hasPrismaCode({ code: 'P2002' }, 'P2025')).toBe(false);
    expect(hasPrismaCode(null, 'P2025')).toBe(false);
  });
});
