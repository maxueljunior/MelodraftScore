// Address of the app. Until the domain is chosen, the build uses a placeholder.
export const APP_URL = (import.meta.env.PUBLIC_APP_URL || 'https://app.notavia.example').replace(/\/+$/, '');

// The app serves its complete source code (code, patch, Qt sources, THIRD-PARTY-NOTICES.txt) here.
export const SOURCE_URL = `${APP_URL}/source.html`;

// The license text is always linked in English.
export const GPL_URL = 'https://www.gnu.org/licenses/gpl-3.0.html';
