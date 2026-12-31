// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { LOCALES, DEFAULT_LOCALE, LANG_TAGS } from './src/i18n/locales.ts';

// SITE_URL is the landing address. The release build asks for it; an ordinary build uses the domain of 2026-12-16.
const site = process.env.SITE_URL || 'https://melodraft.com';

export default defineConfig({
  site,
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  i18n: {
    locales: [...LOCALES],
    defaultLocale: DEFAULT_LOCALE,
    routing: {
      prefixDefaultLocale: false,
      // No redirect by browser language: every URL serves its own language.
      redirectToDefaultLocale: false,
    },
  },
  integrations: [
    sitemap({
      // Not robots.txt nor the drawings, and not the 404 pages, which are never indexed.
      filter: (page) => !/\.(txt|svg)$/.test(page) && !/\/404\/?$/.test(page),
      i18n: {
        defaultLocale: DEFAULT_LOCALE,
        locales: { ...LANG_TAGS },
      },
    }),
  ],
});
