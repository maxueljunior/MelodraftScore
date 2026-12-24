// Item L29 of docs/LEVE.md: the page's own first script. leve/vite.config.ts puts it inside index.html, where the
// Content-Security-Policy allows it by its hash (leve/public/_headers), so it is there whatever else is not. While a new
// version is being published, Cloudflare Pages answers 404 to some of its files (two of them 27 s after the publishing of
// L27b had ended; all were there some two minutes later), and a page loaded then stayed blank until someone loaded it
// again. This says so, in the app's language and with none of the app's files, asks for them again with a longer wait
// each time, and loads the page again once they are all there: a browser does not ask again for a script that failed in a
// page (Safari never does, Chrome and Firefox only since version 156 and 155). It ends with the app running, when nothing
// here acts any more: the page is never loaded again with something open in it.
import { TEXTS } from './guardTexts';
import { CODES, languageOf, PREFS_STORE } from './languages';
import { APPEARANCE_STORE, themeCode, type ThemeCode } from './theme';

export interface Guard {
  /** Something the app starts with did not come, and the page will load again: the app must not start. */
  readonly trying: boolean;
  /** The app runs. */
  readonly running: boolean;
  /** main.ts and bring.ts say so, before anything can be open. */
  started(): void;
  /** boot.ts says that a script did not come, with its files when they are known: they are waited for besides the ones
   *  index.html names. `came`: it did come, and did not run. */
  missing(files?: string[], came?: boolean): void;
  /** Ends when the page is not being left: at once, nearly always. */
  staying(): Promise<void>;
}
declare global {
  interface Window {
    leveGuard?: Guard;
  }
}

/** The waits before each new try, in seconds: three minutes in all. The place in them is kept through the page's loads
 *  (KEPT_AT), so they end however the server answers, and so do the loads. */
const WAITS = [1, 1, 2, 3, 5, 8, 10, 15, 15, 20, 20, 20, 30, 30];
const KEPT_AT = 'leve.again';
/** A place left longer ago is another day's. */
const KEPT_FOR_MS = 300_000;
/** A script that came and did not run (a browser too old for it, or short of memory) is loaded again only twice, soon. */
const CAME_AT = WAITS.length - 2;
const CAME_WAIT = 2;

/** The words come when a file is still not here this long after it was missed: most are there at the first new try, and an
 *  iPhone's Safari does not say that a page is being left (staying, below). */
const SAY_AFTER_MS = 1500;
/** How long the next page may take to answer, after this one began to be left; one still here was not left after all. */
const LEAVING_MS = 10_000;

/** The ground, the slip, the ink, the softer ink and the shadow of each theme (style.css and appearance.css). */
const LOOKS: Record<ThemeCode, [string, string, string, string, string]> = {
  light: ['#eeeae0', '#f7f5ee', '#0d1120', '#3c4256', '0 14px 28px rgb(13 17 32/18%)'],
  dark: ['#10142a', '#1a2040', '#ece8dc', '#b4b9cc', '0 14px 28px rgb(0 0 0/50%)'],
  'hc-white': ['#fff', '#fff', '#000', '#1a1a1a', 'none'],
  'hc-black': ['#000', '#000', '#fff', '#f0f0f0', 'none'],
};

const kept = (store: string): Record<string, unknown> => {
  try {
    return JSON.parse(localStorage.getItem(store) ?? '{}') ?? {};
  } catch {
    return {};
  }
};

/** Where in WAITS the page before this one was. With nothing kept (the browser keeps nothing here), a page that was loaded
 *  again does not load itself once more. */
function place(): number {
  try {
    const [at, when] = JSON.parse(sessionStorage.getItem(KEPT_AT) ?? '[0,0]') as [number, number];
    return Date.now() - when < KEPT_FOR_MS ? at : 0;
  } catch {
    const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    return entry?.type === 'reload' ? WAITS.length : 0;
  }
}
function keepPlace(at: number): void {
  try {
    if (at) sessionStorage.setItem(KEPT_AT, JSON.stringify([at, Date.now()]));
    else sessionStorage.removeItem(KEPT_AT);
  } catch {
    // (nothing is kept here: place() above)
  }
}

/** Downloads a file whole, so that the page finds it in the browser's cache; an answer that is not the file is an error. */
async function take(url: string, options?: RequestInit): Promise<string> {
  const response = await fetch(url, { signal: AbortSignal.timeout?.(60_000), ...options });
  if (!response.ok) throw new Error(`${response.status}`);
  return response.text();
}

/** Whether the page can load now: the page as the site has it at this moment (another version of it, maybe), every file it
 *  names, and `files` when it is still this one. */
async function allHere(files: string[]): Promise<boolean> {
  try {
    const page = await take(location.href, { cache: 'no-cache' });
    const named = [...page.matchAll(/ (?:src|href)="\.\/(assets\/[^"]+)"/g)].map(([, file]) => new URL(file, document.baseURI).href);
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!named.length) return false;
    const all = new Set([...named, ...(entry && named.includes(entry.src) ? files : [])]);
    await Promise.all([...all].map((file) => take(file)));
    return true;
  } catch {
    return false;
  }
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** When the page last began to be left (loaded again, or for another address). Firefox and Safari then give up at once what
 *  was on its way, with this page still on the screen until the next one answers, and Chrome as it goes: no file is missing,
 *  and to load this page again would take the place of where someone is going. */
let leftAt = -LEAVING_MS;
for (const leaving of ['beforeunload', 'pagehide']) addEventListener(leaving, () => (leftAt = performance.now()));
async function staying(): Promise<void> {
  while (performance.now() - leftAt < LEAVING_MS) await wait(500);
}

/** The screen, over everything: made here, each style on its element, as the style sheet may be what is missing (and the
 *  policy of _headers lets no style in the page's text). Bare at first; gives what says that it tries, or that it gave up. */
function show(came: boolean): (gaveUp: boolean) => void {
  const lang = languageOf(kept(PREFS_STORE).language);
  const [trying, tryingText, failed, failedText, again, notRun] = TEXTS[lang];
  const [ground, card, ink, soft, shadow] = LOOKS[themeCode(kept(APPEARANCE_STORE))];
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text = ''): HTMLElementTagNameMap[K] => {
    const element = document.createElement(tag);
    element.style.cssText = css;
    element.textContent = text;
    return element;
  };
  const screen = make('dialog', `position:fixed;inset:0;box-sizing:border-box;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:16px;border:0;outline:0;overflow:auto;display:grid;place-items:center;color:${ink};background:${ground};font:15px/1.5 'Archivo Variable',system-ui,sans-serif`);
  const slip = make('div', `box-sizing:border-box;width:100%;max-width:440px;padding:20px;border:1px solid ${ink};background:${card};box-shadow:${shadow};visibility:hidden`);
  const words = make('div', '');
  const heading = make('h1', 'margin:0;font-size:17px;font-weight:800;line-height:1.3');
  const text = make('p', `margin:6px 0 0;color:${soft};text-wrap:pretty`);
  const band = make('div', `height:10px;margin-top:16px;box-sizing:border-box;border:1px solid ${ink};overflow:hidden`);
  const fill = make('div', `width:30%;height:100%;background:${ink}`);
  screen.lang = CODES[lang][1];
  heading.id = 'leve-guard';
  screen.setAttribute('aria-labelledby', heading.id);
  // (Escape closes a dialog: this one stays)
  screen.setAttribute('closedby', 'none');
  screen.addEventListener('cancel', (event) => event.preventDefault());
  screen.addEventListener('close', () => screen.showModal());
  words.setAttribute('role', 'alert');
  band.setAttribute('aria-hidden', 'true');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) fill.style.cssText += ';width:100%;opacity:.35';
  else fill.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(334%)' }], { duration: 1400, iterations: Infinity });
  words.append(heading, text);
  band.append(fill);
  slip.append(words, band);
  screen.append(slip);
  document.documentElement.style.overflow = 'hidden';
  (document.body ?? document.documentElement).append(screen);
  screen.showModal();
  return (gaveUp) => {
    // (once each: a screen reader says what changes)
    if (!gaveUp && heading.textContent) return;
    slip.style.visibility = '';
    heading.textContent = gaveUp ? failed : trying;
    text.textContent = gaveUp ? (came ? notRun : failedText) : tryingText;
    if (!gaveUp) return;
    const button = make('button', `min-height:44px;margin-top:16px;padding:0 18px;border:1px solid ${ink};border-radius:0;outline-width:3px;outline-color:${ink};outline-offset:2px;background:#ff7a33;color:#0d1120;font:inherit;font-weight:700;cursor:pointer`, again);
    button.type = 'button';
    button.addEventListener('click', () => location.reload());
    band.replaceWith(button);
    button.focus();
  };
}

let trying = false;
let running = false;
async function missing(files: string[] = [], came = false): Promise<void> {
  if (trying || running) return;
  trying = true;
  await staying();
  const say = show(came);
  let at = Math.max(place(), came ? CAME_AT : 0);
  // (a page that was loaded again says so at once)
  setTimeout(() => say(false), at ? 0 : SAY_AFTER_MS);
  for (; at < WAITS.length; at += 1) {
    await wait((came ? CAME_WAIT : WAITS[at]) * 1000);
    if (!(await allHere(files))) continue;
    await staying();
    keepPlace(at + 1);
    location.reload();
    return;
  }
  // (the next load, by the button or by hand, starts over)
  keepPlace(0);
  say(true);
}

window.leveGuard = {
  get trying() {
    return trying;
  },
  get running() {
    return running;
  },
  started() {
    running = true;
    keepPlace(0);
  },
  missing: (files, came) => void missing(files, came),
  staying,
};
// The script the page starts with (or one it imports) and the style sheet: only they, as a modulepreload that fails does
// no harm by itself
addEventListener(
  'error',
  ({ target }) => {
    if (target instanceof HTMLScriptElement || (target instanceof HTMLLinkElement && target.rel === 'stylesheet')) void missing();
  },
  true,
);
