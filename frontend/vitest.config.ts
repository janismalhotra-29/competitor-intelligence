import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    // Lets Testing Library clean up after each test
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
