// The seven languages of the landing page. English is the default and lives at the root.
export const LOCALES = ['en', 'pt-br', 'es', 'fr', 'de', 'ja', 'zh-cn'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

// BCP 47 tags for <html lang>, hreflang and the sitemap.
export const LANG_TAGS: Record<Locale, string> = {
  en: 'en',
  'pt-br': 'pt-BR',
  es: 'es',
  fr: 'fr',
  de: 'de',
  ja: 'ja',
  'zh-cn': 'zh-CN',
};

// Open Graph wants language_TERRITORY.
export const OG_LOCALES: Record<Locale, string> = {
  en: 'en_US',
  'pt-br': 'pt_BR',
  es: 'es_ES',
  fr: 'fr_FR',
  de: 'de_DE',
  ja: 'ja_JP',
  'zh-cn': 'zh_CN',
};

// The three pages every language has. The value is the path segment after the locale.
export const PAGES = {
  home: '',
  openSource: 'open-source',
  privacy: 'privacy',
} as const;
export type Page = keyof typeof PAGES;

// Every page a layout can render: the three above, and the page for an address that does not exist. That one is
// not a route of its own: the server sends it, with status 404, for any address it has no file for.
export type SitePage = Page | 'notFound';

/** The page a language link goes to: the same page in that language, or its home page from the 404 page. */
export function languageTarget(page: SitePage): Page {
  return page === 'notFound' ? 'home' : page;
}
