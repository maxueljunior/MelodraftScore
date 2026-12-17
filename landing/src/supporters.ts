// Who uses Melodraft and approves of it: the home page's "Used and approved by" section, in the order it prints them.
// "Supporter", here and in #supporters, is only the code's word for such a person and does not mean a sponsor. A new
// one is one entry here and one under home.supporters.people in each src/i18n/<locale>.ts; the page needs no change. Names
// are never translated. Each text says only what the person wrote about themselves (docs/LANDING.md, task L54), and that
// they use and recommend Melodraft, which has to be true of everyone added here (task L55).
import type { ImageMetadata } from 'astro';
import laFolia from './assets/supporters/la-folia.png';
import type { Platform } from './config';
import type { Dict } from './i18n';

export interface Supporter {
  key: keyof Dict['home']['supporters']['people'];
  name: string;
  project: string;
  /** Round, on a transparent ground: it is the label of the record in the sleeve. */
  logo: ImageMetadata;
  /** The supporter's own site, shown by its address; its name is translated (home.supporters.website). */
  site: { href: string; label: string };
  profiles: { name: Platform; href: string; label: string }[];
}

export const SUPPORTERS: Supporter[] = [
  {
    key: 'alvaro',
    name: 'Álvaro Benfica',
    project: 'La\u00a0Folia',
    logo: laFolia,
    site: { href: 'https://lafoliaviolino.com.br/', label: 'lafoliaviolino.com.br' },
    profiles: [
      { name: 'Instagram', href: 'https://www.instagram.com/lafolia.63/', label: '@lafolia.63' },
      { name: 'YouTube', href: 'https://www.youtube.com/@lafoliarv63', label: '@lafoliarv63' },
      { name: 'TikTok', href: 'https://www.tiktok.com/@lafolia.63', label: '@lafolia.63' },
    ],
  },
];
