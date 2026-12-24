// Which of its languages the app speaks, chosen from what the browser keeps and says: for the app (i18n.ts) and for the
// page's own first script (guard.ts, item L29), which has to say something before any file of the app is here.

export type Lang = 'en' | 'pt' | 'es' | 'fr' | 'de' | 'ja' | 'zh';
/** Each language by MuseScore's code (share/locale, Preferences > General) and its BCP 47 tag. */
export const CODES: Record<Lang, [string, string]> = {
  en: ['en_US', 'en'],
  pt: ['pt_BR', 'pt-BR'],
  es: ['es', 'es'],
  fr: ['fr', 'fr'],
  de: ['de', 'de'],
  ja: ['ja', 'ja'],
  zh: ['zh_CN', 'zh-CN'],
};

/** Where the browser keeps the app's settings (appPrefs.ts), the language among them. */
export const PREFS_STORE = 'leve.prefs.app';

/** The language of Preferences > General (`kept`, item L3g). With "System default", the first of the browser's languages
 *  the app has, as LanguagesService::effectiveLanguageCode takes the first of the system's (with "zh" for zh_CN and "en"
 *  for en_US); a language the app has only in another country's form (pt-PT, es-MX, zh-TW) gets that one (decision of items
 *  L3g and L3d), and English when none. */
export function languageOf(kept: unknown): Lang {
  const codes = Object.keys(CODES) as Lang[];
  const chosen = codes.find((l) => CODES[l][0] === kept);
  if (chosen) return chosen;
  for (const tag of navigator.languages?.length ? navigator.languages : [navigator.language ?? 'en']) {
    const base = tag.toLowerCase().split(/[-_]/)[0];
    if (base in CODES) return base as Lang;
  }
  return 'en';
}
