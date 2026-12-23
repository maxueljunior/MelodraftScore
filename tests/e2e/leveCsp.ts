// Item L19 of docs/LEVE.md: `test` for the light version's browser tests, failing when the Content-Security-Policy the app is
// published with (leve/public/_headers) blocked something in any page the test opened. The servers of these tests send that
// policy (tools/leve/pages-headers.mjs); the browser says what it blocked in the console, a worker's too.
import { expect, test as base, type BrowserContext, type ConsoleMessage } from '@playwright/test';

/** What the browser blocked, or does not know, of the app's headers. */
export const headerComplaint = (message: ConsoleMessage): string | null =>
  /Content[- ]Security[- ]Policy|Permissions[- ]Policy/i.test(message.text()) ? message.text() : null;

/** What WebKit's console says, and Playwright gives as an error of the page, of a file of the app it refused to download
 *  because the page was being left: loaded again, or for another address, while it was still starting (item L29). */
export const refusedInLeaving = (message: string): boolean => /\/(?:assets|v)\/\S+ due to access control checks\.$/.test(message);

export const test = base.extend<{ allowedByPolicy: void }>({
  allowedByPolicy: [
    async ({ browser }, use) => {
      const complaints: string[] = [];
      const newContext = browser.newContext;
      browser.newContext = async (...options): Promise<BrowserContext> => {
        const context = await newContext.apply(browser, options);
        context.on('console', (message) => {
          const complaint = headerComplaint(message);
          if (complaint) complaints.push(complaint);
        });
        return context;
      };
      await use();
      browser.newContext = newContext;
      expect(complaints, 'blocked by the Content-Security-Policy of leve/public/_headers').toEqual([]);
    },
    { auto: true },
  ],
});
