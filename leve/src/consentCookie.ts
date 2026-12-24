// The cookie that keeps the answer about Google Analytics for the site and the app (item L17). The same as in
// landing/src/cookies.ts, which tests/unit/leveConsentCookie.test.ts checks.

/** "granted" or "denied", on the whole domain (melodraft.com and app.melodraft.com). */
export const CONSENT_COOKIE = 'melodraft-consent';
/** One year, counted again at every visit. */
export const CONSENT_SECONDS = 365 * 24 * 60 * 60;
