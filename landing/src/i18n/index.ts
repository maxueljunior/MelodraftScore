import en, { type Dict } from './en';
import ptBr from './pt-br';
import es from './es';
import fr from './fr';
import de from './de';
import ja from './ja';
import zhCn from './zh-cn';
import { DEFAULT_LOCALE, GUIDES, LOCALES, PAGES, isGuide, type Locale, type Page, type SitePage } from './locales';

export * from './locales';
export type { Dict };

const DICTS: Record<Locale, Dict> = {
  en,
  'pt-br': ptBr,
  es,
  fr,
  de,
  ja,
  'zh-cn': zhCn,
};

export function t(locale: Locale): Dict {
  return DICTS[locale];
}

/** Site-relative path of a page in a language, always with a trailing slash. English lives at the root. */
export function localePath(locale: Locale, page: Page): string {
  const parts = [locale === DEFAULT_LOCALE ? '' : locale, { ...PAGES, ...GUIDES }[page]].filter(Boolean);
  return parts.length ? `/${parts.join('/')}/` : '/';
}

/** The languages a page exists in: every one, but a guide page only where its texts are written. */
export function pageLocales(page: Page): Locale[] {
  return LOCALES.filter((locale) => !isGuide(page) || DICTS[locale].guides);
}

/** The page a language link goes to: the same page in that language, or its home page (from the 404 page, and from a
 *  guide that language does not have). */
export function languageTarget(page: SitePage, locale: Locale): Page {
  return page !== 'notFound' && pageLocales(page).includes(locale) ? page : 'home';
}

/** The sticker's small line in pieces: the phrases at even indexes, the dots between them at odd ones. A line breaks
 *  only at a dot, so "no sign-up" (and each translation's phrase) stays whole. */
export function stickerNoteParts(note: string): string[] {
  return note.split(/(\s*[·・]\s*)/);
}

/** A text in pieces around the names the required notices give, which sit at the odd indexes: "GPL-3.0",
 *  "MuseScore Studio 4.7.6", "MuseScore Limited" and "Muse Group" never break across a line ("GPL- / 3.0" reads as two
 *  words, and Japanese and Chinese, with no spaces of their own, would break "Muse / Group"). Nor do the hyphenated
 *  words the running text leans on, "sign-up" and "código-fonte" ("sign- / up" reads as two words too), nor the
 *  file name "THIRD-PARTY-NOTICES.txt". */
export function unbreakableParts(text: string): string[] {
  return text.split(
    /(GPL-3\.0|MuseScore Studio 4\.7\.6|MuseScore Limited|Muse Group|[Ss]ign-up|[Cc]ódigo-fonte|THIRD-PARTY-NOTICES\.txt)/,
  );
}

/** getStaticPaths for a page under src/pages/[...locale]/: one route per language. */
export function localeStaticPaths() {
  return LOCALES.map((locale) => ({
    params: { locale: locale === DEFAULT_LOCALE ? undefined : locale },
    props: { locale },
  }));
}
