import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

const root = resolve(import.meta.dirname, 'web');

/** Skrót wersji skryptu Apps Script (z pliku zbudowanego przez scripts/build-gas.mjs). */
function gasBuild(): string {
  try {
    return /var APP_BUILD = '([^']*)';/.exec(readFileSync(resolve(root, 'public/apps-script.js'), 'utf8'))?.[1] ?? 'dev';
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  root,
  base: './',
  plugins: [preact()],
  define: { __GAS_BUILD__: JSON.stringify(gasBuild()) },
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
