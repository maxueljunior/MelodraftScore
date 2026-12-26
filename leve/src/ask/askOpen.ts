// "What do you want to do?" (item L45): what the app has to know before the search is opened: its name, in the languages it
// works in. The rest (the panel, its phrases and the small model) is downloaded when it first opens.
import type { Lang } from '../languages';

const TITLES: Partial<Record<Lang, string>> = { pt: 'O que você quer fazer?', en: 'What do you want to do?' };

/** The search's name, or null in a language it has no phrases for yet: the app does not offer it there. */
export const askTitle = (lang: Lang): string | null => TITLES[lang] ?? null;
