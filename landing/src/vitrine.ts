// The Vitrine (docs/VITRINE.md): where musicians publish themselves, a service of its own (vitrine/). The site's footer and the
// app's Home open it in another tab; neither asks it for anything before that. No import here: the app reads it too.
export const VITRINE_URL = 'https://vitrine.melodraft.com/';

/** Its page in a language, by the codes that the site, the app and the Vitrine share ("en" is the one with no code). */
export const vitrineUrl = (locale: string): string => (locale === 'en' ? VITRINE_URL : `${VITRINE_URL}${locale}/`);
