// Item L23e: builds the measuring page (index.html, main.ts) with the app's own modules into .cache/conversao/bp-web/.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  logLevel: 'warn',
  worker: { format: 'es' },
  build: { outDir: fileURLToPath(new URL('../../../../.cache/conversao/bp-web', import.meta.url)), emptyOutDir: true, target: 'es2022' },
});
