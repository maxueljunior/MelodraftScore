import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  // Only this page: by default Vite looks for dependencies in every .html of the repository, .cache/ included.
  optimizeDeps: { entries: ['index.html'] },
  // Nor does it watch .cache/, where the light version's setup keeps MuseScore's source: that held the page for a minute.
  server: { watch: { ignored: ['**/.cache/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 9000 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
