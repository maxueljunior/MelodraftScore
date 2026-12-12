// The status bar's texts in the app's language, for the engine (item L5j2): MuseScore's translation of the texts the
// engine writes to say the selection, as the desktop's status bar does (NotationAccessibility: the engraving's own texts,
// "Note; Pitch: C4; Duration: Quarter...", and "Range selection", "Staff %1"), in locales/status.<code>.data.ts, written by
// tools/leve/menus.mjs. Downloaded at the first selection, only the app's language (English's too, item L10i5: the
// app's en_US, which gives the plural names their form for one, "Rest" and not "Rest(s)").
import { lang } from './i18n';

const LOADERS: Partial<Record<typeof lang, () => Promise<{ default: string }>>> = {
  en: () => import('./locales/status.en.data'),
  pt: () => import('./locales/status.pt.data'),
  es: () => import('./locales/status.es.data'),
  fr: () => import('./locales/status.fr.data'),
  de: () => import('./locales/status.de.data'),
  ja: () => import('./locales/status.ja.data'),
  zh: () => import('./locales/status.zh.data'),
};

/** The texts for the app's language, or null when the engine's own (English) are the ones. */
export async function loadStatusTexts(): Promise<string | null> {
  const load = LOADERS[lang];
  return load ? (await load()).default : null;
}
