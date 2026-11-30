import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  resolve: {
    alias: { '@shared': resolve(import.meta.dirname, 'shared') },
  },
  test: {
    include: ['shared/**/*.test.ts', 'web/src/**/*.test.{ts,tsx}', 'apps-script/**/*.test.ts'],
  },
});
