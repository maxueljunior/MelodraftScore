// The light version's browser test (tests/e2e/leve.spec.ts, leveConvert.spec.ts for Convert file against its service, leveMoving.spec.ts for the move to the new address, leveConsent.spec.ts for Google Analytics, leveHeaders.spec.ts for the security headers, levePublish.spec.ts for the moment of a publishing, leveSupport.spec.ts for the support by Pix and on Ko-fi, leveAsk.spec.ts for the search "What do you want to do?", leveInk.spec.ts for the pen mode, leveNews.spec.ts for what is new in each version, leveVitrine.spec.ts for the invitation to the Vitrine, leveCopies.spec.ts for the copies of auto save, leveSaid.spec.ts for the selection said on a phone, leveCloud.spec.ts for Google Drive and OneDrive) alone: `npm run test:leve`.
// The test serves dist-leve/ itself and picks its browser, so neither is configured here.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '../tests/e2e',
  testMatch: ['leve.spec.ts', 'leveConvert.spec.ts', 'leveMoving.spec.ts', 'leveConsent.spec.ts', 'leveHeaders.spec.ts', 'levePublish.spec.ts', 'leveSupport.spec.ts', 'leveAsk.spec.ts', 'leveInk.spec.ts', 'leveNews.spec.ts', 'leveVitrine.spec.ts', 'leveCopies.spec.ts', 'leveSaid.spec.ts', 'leveCloud.spec.ts'],
  timeout: 120_000,
  workers: 1,
  use: { viewport: { width: 1280, height: 800 } },
});
