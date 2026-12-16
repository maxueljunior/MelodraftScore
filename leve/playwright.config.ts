// The light version's browser test (tests/e2e/leve.spec.ts, and leveMoving.spec.ts for the move to the new address) alone: `npm run test:leve`.
// The test serves dist-leve/ itself and picks its browser, so neither is configured here.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '../tests/e2e',
  testMatch: ['leve.spec.ts', 'leveMoving.spec.ts'],
  timeout: 120_000,
  workers: 1,
  use: { viewport: { width: 1280, height: 800 } },
});
