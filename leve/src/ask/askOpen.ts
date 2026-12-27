// "What do you want to do?" (item L45): what the app has to know before the search is opened: its name, in the languages it
// works in. The rest (the panel, its phrases and the small model) is downloaded when it first opens.
import type { Lang } from '../languages';

const TITLES: Partial<Record<Lang, string>> = { pt: 'O que você quer fazer?', en: 'What do you want to do?', es: '¿Qué quieres hacer?' };

/** On a phone with a score open there is no room for the name beside the score's: a label that still says what it is for */
const SHORT: Partial<Record<Lang, string>> = { pt: 'Como faço?', en: 'How do I?', es: '¿Cómo hago?' };
/** What it says for a moment on the first visits, one a visit (askHint.ts): each one finds its function */
export const HINTS: Partial<Record<Lang, string[]>> = {
  pt: ['Ex.: mudar o tom', 'Ex.: colocar a letra', 'Ex.: apagar um compasso'],
  en: ['E.g. change the key', 'E.g. add lyrics', 'E.g. delete a measure'],
  es: ['Ej.: cambiar el tono', 'Ej.: poner la letra', 'Ej.: borrar un compás'],
};
export const askShort = (lang: Lang): string => SHORT[lang] ?? '';

/** The search's name, or null in a language it has no phrases for yet: the app does not offer it there. */
export const askTitle = (lang: Lang): string | null => TITLES[lang] ?? null;
