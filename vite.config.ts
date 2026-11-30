import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

const root = resolve(import.meta.dirname, 'web');

export default defineConfig({
  root,
  base: './',
  plugins: [preact()],
  resolve: {
    alias: { '@shared': resolve(import.meta.dirname, 'shared') },
  },
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        editor: resolve(root, 'index.html'),
        student: resolve(root, 'k.html'),
      },
    },
  },
});
