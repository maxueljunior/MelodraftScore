/**
 * Item L12: MuseScore's shortcuts a browser tab never gives the page, and their Alt alternative.
 *
 * Measured with Chrome and Edge on Windows, by the system's keys (docs/LEVE-REGISTRO.md, L12): in a tab, Ctrl+N,
 * Ctrl+Shift+N, Ctrl+T, Ctrl+Shift+T (when there is a tab to reopen), Ctrl+W, Ctrl+Shift+W, Ctrl+Tab, Ctrl+Shift+Tab,
 * Ctrl+PgUp and Ctrl+PgDown are the browser's (Chromium's IsReservedCommandOrKey, which also has Ctrl+F4); Ctrl+Q,
 * Ctrl+Shift+Q and Ctrl+1 to Ctrl+9 reach the page. In the window of an installed app, and in full screen with the
 * keys locked (item L3e), all of them reach it. By Chromium's code only: Ctrl+Shift+Q quits on Linux and ChromeOS, and
 * Cmd+Q on a Mac (Cmd is the page's Ctrl, shortcutOf in main.ts).
 *
 * Each of them also works with Alt added (Ctrl+N and Ctrl+Alt+N; decision of the user, 2026-12-08), which no MuseScore
 * shortcut uses; the menus and tooltips show it in a tab. Ctrl+Tab has none: Ctrl+Alt+Tab is Windows' own.
 */

const ua = navigator.userAgent;
// (an iPad's Safari says MacIntel too, and has touch points; Cmd+Q quits nothing there)
const MAC = /Mac/.test(navigator.platform) && (navigator.maxTouchPoints ?? 0) <= 1;
/** Item L58: a Mac's or an iPad's keyboard, whose Option is the other keyboards' Ctrl for a space inside a text */
export const APPLE_KEYBOARD = /Mac|iPhone|iPad/.test(navigator.platform);
const LINUX = /Linux|CrOS/.test(ua) && !/Android/.test(ua);

export const BROWSER_KEYS = new RegExp(`^Ctrl\\+((Shift\\+)?(N|T|W|Tab|PgUp|PgDown)|F4${MAC ? '|Q' : ''}${LINUX ? '|Shift\\+Q' : ''})$`);

/** The window gives the page every key: an installed app's own window */
export const appWindow: MediaQueryList | { matches: false } =
  typeof matchMedia === 'function'
    ? matchMedia(
  '(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui), (display-mode: fullscreen)',
      )
    : { matches: false };

/** The Alt alternative of a shortcut the browser keeps (Ctrl+N: Ctrl+Alt+N), or undefined */
export function altShortcut(shortcut: string): string | undefined {
  if (!BROWSER_KEYS.test(shortcut) || shortcut.endsWith('Tab')) return undefined;
  return shortcut.replace(/^Ctrl\+/, 'Ctrl+Alt+');
}

/** Whether the browser keeps its keys for itself here: a tab, not in full screen */
export const browserKeeps = (): boolean => !document.fullscreenElement && !appWindow.matches;

/** A shortcut as shown here (shortcuts.xml's, "; " between two): in a tab, the Alt one of a key the browser keeps */
export function shownShortcut(shortcut: string | undefined): string | undefined {
  if (!shortcut || !browserKeeps()) return shortcut;
  return shortcut
    .split(/;\s*/)
    .map((key) => altShortcut(key) ?? key)
    .join('; ');
}

/** The shortcut a key pressed is (shortcutOf's name): Ctrl+Alt+N is Ctrl+N, unless Ctrl+Alt+N is a shortcut itself */
export function viaAlt(pressed: string, isShortcut: (key: string) => boolean): string {
  if (isShortcut(pressed) || !pressed.startsWith('Ctrl+Alt+')) return pressed;
  const ctrl = pressed.replace(/^Ctrl\+Alt\+/, 'Ctrl+');
  return altShortcut(ctrl) === pressed ? ctrl : pressed;
}
