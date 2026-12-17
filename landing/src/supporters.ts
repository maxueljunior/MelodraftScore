// Who supports Melodraft: the home page's "Supporters" section, in the order it prints them. A new supporter is one entry
// here and one under home.supporters.people in each src/i18n/<locale>.ts; the page needs no change. Names are never
// translated, and each text says only what the supporter wrote about themselves (docs/LANDING.md, task L54).
import type { ImageMetadata } from 'astro';
import laFolia from './assets/supporters/la-folia.png';
import type { Dict } from './i18n';

export interface Supporter {
  key: keyof Dict['home']['supporters']['people'];
  name: string;
  project: string;
  /** Round, on a transparent ground: it is the label of the record in the sleeve. */
  logo: ImageMetadata;
  /** The supporter's own site, shown by its address; its name is translated (home.supporters.website). */
  site: { href: string; label: string };
  profiles: { name: string; href: string; label: string }[];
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
