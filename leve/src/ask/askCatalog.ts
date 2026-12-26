// "What do you want to do?" (item L45): the functions of the app as the search shows them, put together from the lines of
// askData.ts and the app's own menus, so a name and a place here are always the ones on the screen.
import type { MenuEntry } from '../menuData';
import { CANNOT_LINES, MENU_LINES, NAME_LINES, PLACE_LINES, TOPIC_LINES } from './askData';
import { fold } from './askFold';

/** The languages the search knows (the others have no phrases yet: the app does not offer it in them). */
export type AskLang = 'pt' | 'en';
export type Both<T = string> = Record<AskLang, T>;

/** One of the things a function covers ("Fifth above", of Intervals). */
export interface AskItem {
  name: Both;
  /** Its action, when it is an item of the menus */
  code?: string;
  /** Its place in the menus: the codes from the menu bar down */
  menu?: string[];
  /** Its place, when it is not inside its function's */
  path?: Both<string[]>;
}
export interface AskEntry {
  id: string;
  name: Both;
  what: Both;
  path: Both<string[]>;
  /** The place by touch, when it is another */
  touch?: Both<string[]>;
  /** The codes of the menus on the way, as far as the place follows them */
  menu?: string[];
  /** The place is all in the menus: its last code is the action itself */
  whole: boolean;
  items?: AskItem[];
  phrases: string[];
  /** What the app does not do: `help` is the function to show instead */
  cannot?: true;
  help?: string;
}

const noDots = (text: string): string => text.replace(/(\.\.\.|…)$/, '');
const noMark = (text: string): string => text.replace(/&(.)/g, '$1');
const rows = (text: string, mark: string): string[][] => text.trim().split('\n').map((line) => line.split(mark));
const both = <T>(pt: T, en: T): Both<T> => ({ pt, en });

/** The catalog, from the app's menus (menuData.ts's MENUS). A line whose action the menus no longer have is left out
 *  (tests/unit/leveAsk.test.ts says which). */
export function buildCatalog(menus: MenuEntry[], missing?: (id: string) => void): AskEntry[] {
  const places = new Map<string, MenuEntry[]>();
  const walk = (list: (MenuEntry | 0)[], way: MenuEntry[]) => {
    for (const entry of list) {
      if (!entry) continue;
      const here = [...way, entry];
      // (View > Workspaces is filled as it opens)
      if (Array.isArray(entry.sub) && entry.sub.length) walk(entry.sub, here);
      else if (!places.has(entry.c)) places.set(entry.c, here);
    }
  };
  walk(menus, []);
  const itemOf = (code: string): Required<AskItem> | null => {
    const way = places.get(code);
    if (!way) {
      missing?.(code);
      return null;
    }
    const titles = both(way.map((entry) => noMark(entry.pt)), way.map((entry) => noMark(entry.en)));
    return { code, menu: way.map((entry) => entry.c), path: titles, name: both(noDots(titles.pt.at(-1)!), noDots(titles.en.at(-1)!)) };
  };
  const words = (pt: string, en: string): string[] => [...pt.split(';'), ...en.split(';')];
  const list: AskEntry[] = [];
  for (const [id, pt, en, saysPt, saysEn] of rows(MENU_LINES, '@')) {
    const item = itemOf(id);
    if (item) list.push({ id, name: item.name, what: both(pt, en), path: item.path, menu: item.menu, whole: true, phrases: [item.name.pt, item.name.en, ...words(saysPt, saysEn)] });
  }
  for (const [id, placePt, placeEn, pt, en, saysPt, saysEn] of rows(PLACE_LINES, '@')) {
    const path = both(placePt.split('>'), placeEn.split('>'));
    list.push({ id, name: both(path.pt.at(-1)!, path.en.at(-1)!), what: both(pt, en), path, whole: false, phrases: words(saysPt, saysEn) });
  }
  const names = new Map(rows(NAME_LINES, '|').map(([id, pt, en]) => [id, both(pt, en)]));
  /** How far a written place follows the menus (Format > Style > …) */
  const follow = (path: string[]): string[] => {
    const codes: string[] = [];
    let level: MenuEntry['sub'] = menus;
    for (const title of path) {
      const next: MenuEntry | 0 | undefined = Array.isArray(level) ? level.find((entry) => entry !== 0 && noDots(noMark(entry.pt)) === noDots(title)) : undefined;
      if (!next) break;
      codes.push(next.c);
      level = next.sub;
    }
    return codes;
  };
  const known = new Set(list.flatMap((entry) => entry.phrases.map(fold)));
  for (const [id, placePt, placeEn, pt, en, saysPt, saysEn, itemText, touchPt, touchEn] of rows(TOPIC_LINES, '|')) {
    const own = placePt === '=' ? itemOf(id) : null;
    if (placePt === '=' && !own) continue;
    const path = own?.path ?? both(placePt.split('>'), placeEn.split('>'));
    const items = (itemText || '')
      .split(';')
      .filter(Boolean)
      .map((text): AskItem | null => {
        if (text[0] === '@') return itemOf(text.slice(1));
        const [namePt, nameEn, inPt, inEn] = text.split('=');
        return { name: both(namePt, nameEn), path: inPt ? both([...inPt.split('>'), namePt], [...inEn.split('>'), nameEn]) : undefined };
      })
      .filter((item) => item !== null);
    const menu = own?.menu ?? follow(path.pt);
    const name = names.get(id);
    // (a palette's name is not its sign's: "Text" is not Pizzicato, "Keyboard" is not the pedal; nor is "Load… or Save…" a name)
    const last = name && (path.pt[0] === 'Paletas' || path.pt.at(-1)!.includes(' ou ')) ? [] : [noDots(path.pt.at(-1)!), noDots(path.en.at(-1)!)];
    const phrases = new Set([...last, ...words(saysPt, saysEn), ...(name ? [name.pt, name.en] : [])]);
    // (an item's name finds its function, unless another function goes by it)
    for (const item of items) for (const text of [item.name.pt, item.name.en]) if (!known.has(fold(text))) phrases.add(text);
    list.push({
      id,
      name: name ?? both(noDots(path.pt.at(-1)!), noDots(path.en.at(-1)!)),
      what: both(pt, en),
      path,
      touch: touchPt ? both(touchPt.split('>'), touchEn.split('>')) : undefined,
      menu: menu.length ? menu : undefined,
      whole: !!own || (menu.length === path.pt.length && !name),
      items: items.length ? items : undefined,
      phrases: [...phrases],
    });
    for (const phrase of phrases) known.add(fold(phrase));
  }
  for (const [id, pt, en, help, saysPt, saysEn] of rows(CANNOT_LINES, '@')) {
    list.push({ id, name: both('', ''), what: both(pt, en), path: both([], []), whole: false, cannot: true, help, phrases: words(saysPt, saysEn) });
  }
  const measures = list.find((entry) => entry.id === 'append-measures');
  const some = ['append-measure', 'append-measures'].map(itemOf).filter((item) => item !== null);
  if (measures && some.length) measures.items = some;
  return list;
}

/** (the button of the views has the name of its first item) */
const inside = (place: Both<string[]>, { name }: AskItem) => (place.pt.at(-1) === name.pt ? place : both([...place.pt, name.pt], [...place.en, name.en]));

/** An item as a function of its own: what the page shows once it is chosen. */
export const entryOfItem = (entry: AskEntry, item: AskItem): AskEntry => ({
  ...entry,
  id: item.code ?? `${entry.id}:${item.name.en}`,
  name: item.name,
  path: item.path ?? inside(entry.path, item),
  touch: item.path || !entry.touch ? undefined : inside(entry.touch, item),
  menu: item.menu ?? entry.menu,
  whole: !!item.menu,
  items: undefined,
});
