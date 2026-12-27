/** Anything can be thrown, so the message has to be looked for. */
export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Known Prisma errors have a code, such as P2025 for "record not found". */
export function hasPrismaCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
