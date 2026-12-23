// Item L29 of docs/LEVE.md: how the page takes a piece of the app that is downloaded only when it is used (a dialog, a
// panel, a language). The build puts __vitePreload around every import() of the page: this one, in place of Vite's
// (leve/vite.config.ts, pieces). While a new version is being published, some of its files are not there for some
// seconds, and the ones of the version before are gone at any moment after it. A browser does not ask again for a script
// that failed in a page (Safari never, Chrome and Firefox only since version 156 and 155), so the piece's files are taken
// first, a few times if they do not come (fetchAgain.ts), and imported only when they are all there: from the
// browser's own cache, where they stay for a year.
import { fetchFirst, staying } from './fetchAgain';

/** A piece did not come at the first try and is asked for again, came after that, or did not come at all. */
export type PieceNews = 'waiting' | 'here' | 'missing';
/** Told by main.ts once the app runs. Until then nothing is open, and boot.ts hands a piece that fails to guard.ts. */
let listener: ((news: PieceNews) => void) | null = null;
/** ahead() is asking: nobody waits for the piece, and nothing is said of it. */
let quiet = false;
/** The files that came, and the ones on their way: whether one is late, and whom to tell when it is. */
const here = new Set<string>();
const coming = new Map<string, { taken: Promise<unknown>; late: boolean; told: (() => void)[] }>();

export function piecesTold(told: (news: PieceNews) => void): void {
  listener = told;
  // (what the page itself names is here already)
  for (const { href } of document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"], link[rel="stylesheet"]')) here.add(href);
  for (const { src } of document.querySelectorAll<HTMLScriptElement>('script[src]')) here.add(src);
}
/** For what is taken in another way (a worker's script), when it did not come. */
export const pieceMissing = (): void => listener?.('missing');

const styleSheet = (href: string) =>
  new Promise<void>((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.crossOrigin = '';
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => {
      link.remove();
      reject(new Error(`the style sheet ${href} did not load`));
    };
    document.head.append(link);
  });

async function take(file: string, waiting: () => void): Promise<void> {
  if (here.has(file)) return;
  let one = coming.get(file);
  if (!one) {
    const late = () => {
      asked.late = true;
      for (const tell of asked.told) tell();
    };
    // (until the app runs, the import alone: nothing is downloaded twice, and the page loads again if it fails)
    const came = (listener ? fetchFirst([file], late) : Promise.resolve()).then(() => (file.endsWith('.css') ? styleSheet(file) : undefined));
    // (one that did not come is asked for again the next time it is needed)
    const asked = { taken: came.then(() => here.add(file)).finally(() => coming.delete(file)), late: false, told: [] as (() => void)[] };
    coming.set(file, (one = asked));
  }
  // (someone may need now what was being taken in silence)
  if (one.late) waiting();
  else one.told.push(waiting);
  await one.taken;
}

/** `files`: the piece's script, what it imports and its style sheets (leve/vite.config.ts), from the script at `from`. */
export async function __vitePreload<T>(load: () => Promise<T>, files: string[] = [], from?: string): Promise<T> {
  const tell = quiet ? null : listener;
  const addresses = files.map((file) => new URL(file, from).href);
  let late = false;
  const waiting = () => {
    if (!late) tell?.('waiting');
    late = true;
  };
  try {
    await Promise.all(addresses.map((file) => take(file, waiting)));
    const piece = await load();
    if (late) tell?.('here');
    return piece;
  } catch (error) {
    // (nothing is said, nor fails, in a page being left)
    await staying();
    tell?.('missing');
    throw Object.assign(error instanceof Error ? error : new Error(String(error)), { files: addresses });
  }
}

/** The files of the piece whose import gave `error`. */
export const filesOf = (error: unknown): string[] => (error as { files?: string[] } | null)?.files ?? [];

/** The version of the app the site has when it is not this page's, by the script its page starts with. */
export async function appChanged(): Promise<string | null> {
  try {
    const page = await fetch(new URL('.', document.baseURI), { cache: 'no-cache' });
    const entry = page.ok ? / src="\.\/(assets\/index-[^"]+\.js)"/.exec(await page.text())?.[1] : undefined;
    return entry && !document.querySelector(`script[src$="${entry}"]`) ? entry : null;
  } catch {
    return null;
  }
}

/** The waits between the tries of what is taken before anyone needs it, in seconds: longer than a publishing takes. */
const AHEAD_S = [5, 10, 20, 40, 60, 60];
/** `get`, an import() of what will be needed soon (the menus' items, what saving needs), with nothing said of it. */
export async function ahead<T>(get: () => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries += 1) {
    // (nor asked for in a page being left, where Safari refuses it and says so in its console)
    await staying();
    try {
      quiet = true;
      const taken = get();
      quiet = false;
      return await taken;
    } catch (error) {
      if (tries >= AHEAD_S.length) throw error;
    } finally {
      quiet = false;
    }
    await new Promise((resolve) => setTimeout(resolve, AHEAD_S[tries] * 1000));
  }
}

const firsts = new Map<string, Promise<unknown>>();
/** `get`, the first use of a panel (its piece taken and the panel made): one at a time for each `name`, the same promise for
 *  whoever asks meanwhile, and done again the next time when it failed. */
export function first<T>(name: string, get: () => Promise<T>): Promise<T> {
  let made = firsts.get(name) as Promise<T> | undefined;
  if (!made) {
    made = get().finally(() => firsts.delete(name));
    firsts.set(name, made);
  }
  return made;
}
