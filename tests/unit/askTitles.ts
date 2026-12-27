// The menus' titles in one of the app's other languages, as i18n.ts's localizeMenus gives them: in the order of menuData.ts,
// separators left out (for the tests of the search, leveAsk.test.ts and leveAskPlaces.test.ts).
import { MENUS, PLAYBACK_SETTINGS, type MenuEntry } from '../../leve/src/menuData';
import es from '../../leve/src/locales/es';

export const LOCALES = { es };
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
