// What the cookie policy describes and src/scripts/consent.ts writes (task L50). Its own file, with no import.meta.env, so
// the checks can read it with plain Node. The app writes the same cookie (leve/src/consentCookie.ts, L17 of docs/LEVE.md):
// tests/unit/leveConsentCookie.test.ts fails when the two differ.

/** The answer to the banner, on the landing's whole domain (the landing and the app): "granted" or "denied". */
export const CONSENT_COOKIE = 'melodraft-consent';
/** The same answer in this address's localStorage. Kept from before the name Melodraft (task L46): the names of stored
 *  data do not change, and an answer given before the cookie existed still counts. */
export const CONSENT_STORAGE = 'notavia-consent';
/** One year, counted again at every visit. */
export const CONSENT_SECONDS = 365 * 24 * 60 * 60;

/** The date printed on the cookie policy: change it whenever what the page says changes. */
export const COOKIES_UPDATED = '2026-12-23';

/** The same for the privacy page (task L66). */
export const PRIVACY_UPDATED = '2026-12-23';
