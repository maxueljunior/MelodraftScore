import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// One answer for the site and the app (item L17): both have to write the same cookie, for as long.
describe('the consent cookie', () => {
  it("is declared in the app as in the landing", () => {
    const declared = (file: string) =>
      [...readFileSync(file, 'utf8').matchAll(/^export const (CONSENT_COOKIE|CONSENT_SECONDS) = (.+);\r?$/gm)].map((m) => [m[1], m[2]]);
    const app = declared('leve/src/consentCookie.ts');
    expect(app.map(([name]) => name)).toEqual(['CONSENT_COOKIE', 'CONSENT_SECONDS']);
    expect(declared('landing/src/cookies.ts')).toEqual(app);
  });
});
