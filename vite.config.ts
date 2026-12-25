import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Also for the files of landing/ that a test reads (leveSupport.test.ts): landing/tsconfig.json needs the landing's packages,
  // which GitHub and test:linux do not install for the app.
  tsconfig: './tsconfig.json',
  base: './',
  worker: { format: 'es' },
  // Only this page: by default Vite looks for dependencies in every .html of the repository, .cache/ included.
  optimizeDeps: { entries: ['index.html'] },
  // Nor does it watch .cache/, where the light version's setup keeps MuseScore's source: that held the page for a minute.
  server: { watch: { ignored: ['**/.cache/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 9000 },
  // (some start Python or Node a few times, which on a busy machine passed Vitest's 5 seconds with nothing wrong: L29, L30b, L39d)
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 20_000 },
});
