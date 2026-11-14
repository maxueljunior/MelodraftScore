// Address of the app. Until the domain is chosen, the build uses a placeholder.
export const APP_URL = (import.meta.env.PUBLIC_APP_URL || 'https://app.notavia.example').replace(/\/+$/, '');

// The app serves its complete source code (code, patch, Qt sources, THIRD-PARTY-NOTICES.txt) here.
export const SOURCE_URL = `${APP_URL}/source.html`;

// The license text is always linked in English.
export const GPL_URL = 'https://www.gnu.org/licenses/gpl-3.0.html';

// Google Analytics 4 measurement ID. Without it the build has no cookie banner and no Analytics at all.
// Only a well-formed ID is used, since it ends up in a script URL.
const rawGaId = (import.meta.env.PUBLIC_GA_ID || '').trim();
export const GA_ID = /^G-[A-Z0-9]{4,20}$/.test(rawGaId) ? rawGaId : '';
