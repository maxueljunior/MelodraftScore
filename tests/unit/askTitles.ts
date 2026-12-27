// The menus' titles in one of the app's other languages, as i18n.ts's localizeMenus gives them: in the order of menuData.ts,
// separators left out (for the tests of the search, leveAsk.test.ts and leveAskPlaces.test.ts).
import { MENUS, PLAYBACK_SETTINGS, type MenuEntry } from '../../leve/src/menuData';
import german from '../../leve/src/ask/askData.de';
import spanish from '../../leve/src/ask/askData.es';
import french from '../../leve/src/ask/askData.fr';
import japanese from '../../leve/src/ask/askData.ja';
import chinese from '../../leve/src/ask/askData.zh';
import de from '../../leve/src/locales/de';
import es from '../../leve/src/locales/es';
import fr from '../../leve/src/locales/fr';
import ja from '../../leve/src/locales/ja';
import zh from '../../leve/src/locales/zh';

export const LOCALES = { es, fr, de, ja, zh };
/** What the search has in each of them */
export const OTHERS = { es: spanish, fr: french, de: german, ja: japanese, zh: chinese };
export function titlesIn(lang: keyof typeof LOCALES): (entry: MenuEntry) => string {
  const titles = new Map<MenuEntry, string>();
  const walk = (list: (MenuEntry | 0)[]) => {
    for (const entry of list) {
      if (!entry) continue;
      titles.set(entry, LOCALES[lang].menus[titles.size]);
      if (Array.isArray(entry.sub)) walk(entry.sub);
    }
  };
  walk(MENUS);
  walk(PLAYBACK_SETTINGS);
  return (entry) => titles.get(entry)!;
}
