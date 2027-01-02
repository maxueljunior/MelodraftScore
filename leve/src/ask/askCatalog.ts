// "What do you want to do?" (item L48): the functions of the app as the search shows them, put together from the lines of
// askData.ts and the app's own menus, so a name and a place here are always the ones on the screen.
import type { MenuEntry } from '../menuData';
import { CANNOT_LINES, MENU_LINES, NAME_LINES, PLACE_LINES, TOPIC_LINES } from './askData';
import { fold } from './askFold';
import type { AskText } from './askTexts';
import type { WordRules } from './askWords';

/** Portuguese and English are always in the catalog (its places are known by them); `own` is the app's language when it is
 *  another one the search knows, from a file of its own (askData.es.ts, .fr.ts, .de.ts). */
export type AskLang = 'pt' | 'en' | 'own';
export type Both<T = string> = { pt: T; en: T; own?: T };
/** The search in another language */
export interface AskOther {
  /** id@what it does@phrases, one line a function */
  says: string;
  /** English = its own, for the names and the steps that are not in the menus; "Palettes>Layout" for a step that has another
   *  name there */
  names: string;
  words: WordRules;
  texts: AskText;
}
/** What is shown of a text in the languages: the catalog has `own` whenever it was made with another language */
export const inLang = <T>(text: Both<T>, lang: AskLang): T => (lang === 'own' ? text.own! : text[lang]);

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
const both = <T>(pt: T, en: T, own?: T): Both<T> => (own === undefined ? { pt, en } : { pt, en, own });
/** A menu's title in another language: without the key's letter, also when it stands apart, "Guardar(&S)" */
const titleOf = (text: string): string => noMark(text.replace(/\s*\(&.\)/, '')).replace(/\s+/g, ' ').trim();

/** The name of what a place leads to: its last step */
const lastOf = (path: Both<string[]>): Both => both(noDots(path.pt.at(-1)!), noDots(path.en.at(-1)!), path.own && noDots(path.own.at(-1)!));

/** The items the page itself puts in a menu, by their function (main.ts, topItems) */
const ADDED: Record<string, string> = { 'b-movimentos': 'number-by-movement', 'a-nuvem-abrir': 'file-open-from-cloud', 'a-nuvem-como': 'file-open-from-cloud' };

/** The catalog, from the app's menus (menuData.ts's MENUS). A line whose action the menus no longer have is left out
 *  (tests/unit/leveAsk.test.ts says which). With another language, `other` has its texts and `title` its menus': the
 *  phrases are then only that language's. */
export function buildCatalog(menus: MenuEntry[], missing?: (id: string) => void, other?: AskOther, title?: (entry: MenuEntry) => string): AskEntry[] {
  const says = new Map((other ? rows(other.says, '@') : []).map(([id, what, phrases]) => [id, { what, phrases: phrases.split(';') }]));
  const owns = new Map((other ? rows(other.names, '=') : []).map(([en, own]) => [en, own]));
  const own = (en: string): string | undefined => {
    if (other && !owns.has(en)) missing?.(en);
    return other && (owns.get(en) ?? en);
  };
  const said = (id: string) => {
    if (other && !says.has(id)) missing?.(id);
    return says.get(id);
  };
  /** A name or a place written in askData.ts */
  const name = (pt: string, en: string): Both => both(pt, en, own(en));
  const place = (pt: string, en: string): Both<string[]> => both(pt.split('>'), en.split('>'), other && en.split('>').map((step, i, way) => owns.get(`${way[i - 1]}>${step}`) ?? own(step)!));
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
    const titles = both(way.map((entry) => noMark(entry.pt)), way.map((entry) => noMark(entry.en)), title && way.map((entry) => titleOf(title(entry))));
    return { code, menu: way.map((entry) => entry.c), path: titles, name: lastOf(titles) };
  };
  const words = (id: string, pt: string, en: string): string[] => (other ? (said(id)?.phrases ?? []) : [...pt.split(';'), ...en.split(';')]);
  const whatOf = (id: string, pt: string, en: string): Both => both(pt, en, other && (said(id)?.what ?? en));
  /** The names the dictionary knows it by */
  const called = (text: Both): string[] => (other ? [text.own!] : [text.pt, text.en]);
  const list: AskEntry[] = [];
  for (const [id, pt, en, saysPt, saysEn] of rows(MENU_LINES, '@')) {
    const item = itemOf(id);
    if (item) list.push({ id, name: item.name, what: whatOf(id, pt, en), path: item.path, menu: item.menu, whole: true, phrases: [...called(item.name), ...words(id, saysPt, saysEn)] });
  }
  for (const [id, placePt, placeEn, pt, en, saysPt, saysEn] of rows(PLACE_LINES, '@')) {
    const path = place(placePt, placeEn);
    list.push({ id, name: both(path.pt.at(-1)!, path.en.at(-1)!, path.own?.at(-1)), what: whatOf(id, pt, en), path, whole: false, phrases: words(id, saysPt, saysEn) });
  }
  const names = new Map(rows(NAME_LINES, '|').map(([id, pt, en]) => [id, name(pt, en)]));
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
    const menuItem = placePt === '=' ? itemOf(id) : null;
    if (placePt === '=' && !menuItem) continue;
    const path = menuItem?.path ?? place(placePt, placeEn);
    const items = (itemText || '')
      .split(';')
      .filter(Boolean)
      .map((text): AskItem | null => {
        if (text[0] === '@') return itemOf(text.slice(1));
        const [namePt, nameEn, inPt, inEn] = text.split('=');
        return { name: name(namePt, nameEn), path: inPt ? place(`${inPt}>${namePt}`, `${inEn}>${nameEn}`) : undefined };
      })
      .filter((item) => item !== null);
    const menu = menuItem?.menu ?? [...follow(path.pt), ...(ADDED[id] ? [ADDED[id]] : [])];
    const named = names.get(id);
    // (a palette's name is not its sign's: "Text" is not Pizzicato, "Keyboard" is not the pedal; nor is "Load… or Save…" a name)
    const last = named && (path.pt[0] === 'Paletas' || path.pt.at(-1)!.includes(' ou ')) ? [] : called(lastOf(path));
    const phrases = new Set([...last, ...words(id, saysPt, saysEn), ...(named ? called(named) : [])]);
    // (an item's name finds its function, unless another function goes by it)
    for (const item of items) for (const text of called(item.name)) if (!known.has(fold(text))) phrases.add(text);
    list.push({
      id,
      name: named ?? lastOf(path),
      what: whatOf(id, pt, en),
      path,
      touch: touchPt ? place(touchPt, touchEn) : undefined,
      menu: menu.length ? menu : undefined,
      whole: !!menuItem || (menu.length === path.pt.length && !named),
      items: items.length ? items : undefined,
      phrases: [...phrases],
    });
    for (const phrase of phrases) known.add(fold(phrase));
  }
  for (const [id, pt, en, help, saysPt, saysEn] of rows(CANNOT_LINES, '@')) {
    list.push({ id, name: both('', '', other && ''), what: whatOf(id, pt, en), path: both([], [], other && []), whole: false, cannot: true, help, phrases: words(id, saysPt, saysEn) });
  }
  const measures = list.find((entry) => entry.id === 'append-measures');
  const some = ['append-measure', 'append-measures'].map(itemOf).filter((item) => item !== null);
  if (measures && some.length) measures.items = some;
  return list;
}

/** (the button of the views has the name of its first item) */
const inside = (place: Both<string[]>, { name }: AskItem) => (place.pt.at(-1) === name.pt ? place : both([...place.pt, name.pt], [...place.en, name.en], place.own && [...place.own, name.own!]));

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
