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

// The pages every language has, besides the guides. The value is the path segment after the locale.
export const PAGES = {
  home: '',
  openSource: 'open-source',
  privacy: 'privacy',
  cookies: 'cookie-policy',
} as const;

// The guide pages (tasks L40 and L41): one page for one thing people search for. The address is the same in every language.
// The first three have a plate that works (task L69).
export const GUIDES = {
  scan: 'pdf-photo-to-sheet-music',
  audio: 'audio-to-sheet-music',
  online: 'write-sheet-music-online',
  mscz: 'open-mscz-file',
  chromebook: 'sheet-music-editor-chromebook',
  tablet: 'sheet-music-editor-ipad-tablet',
  export: 'export-sheet-music-pdf-midi-mp3',
  musicxml: 'musicxml-to-editable-score',
} as const;
export type Guide = keyof typeof GUIDES;
export const GUIDE_KEYS = Object.keys(GUIDES) as Guide[];
export const isGuide = (page: SitePage): page is Guide => page in GUIDES;

export type Page = keyof typeof PAGES | Guide;

// Every page a layout can render: the ones above, and the page for an address that does not exist. That one is
// not a route of its own: the server sends it, with status 404, for any address it has no file for.
export type SitePage = Page | 'notFound';
