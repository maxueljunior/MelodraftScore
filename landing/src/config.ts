// Address of the app: the light version, where it is published today (user decision of 2026-12-15).
export const APP_URL = (import.meta.env.PUBLIC_APP_URL || 'https://app.melodraft.com').replace(/\/+$/, '');

// The complete source code: the project's repository on GitHub (user decision of 2026-12-15), which keeps the name it was
// created with. The release build still asks for the address, so a published page never relies on this default.
export const SOURCE_URL = (import.meta.env.PUBLIC_SOURCE_URL || 'https://github.com/maxueljunior/MelodraftScore').replace(/\/+$/, '');

// The license text is always linked in English.
export const GPL_URL = 'https://www.gnu.org/licenses/gpl-3.0.html';

// Google Analytics 4 measurement ID. Without it the build has no cookie banner and no Analytics at all.
// Only a well-formed ID is used, since it ends up in a script URL.
const rawGaId = (import.meta.env.PUBLIC_GA_ID || '').trim();
export const GA_ID = /^G-[A-Z0-9]{4,20}$/.test(rawGaId) ? rawGaId : '';

// Melodraft's own profiles: the footer of every page, the Organization in the structured data and llms.txt.
export type Platform = 'Instagram' | 'TikTok' | 'YouTube';
export const SOCIAL: { name: Platform; href: string }[] = [
  { name: 'Instagram', href: 'https://www.instagram.com/melodraftapp/' },
  { name: 'TikTok', href: 'https://www.tiktok.com/@melodraftapp' },
  { name: 'YouTube', href: 'https://www.youtube.com/@melodraftapp' },
];
