// The theme in use (Preferences > Appearance, item L10r2), for the app (appearance.ts) and for the page's own first script
// (guard.ts, item L29), which is there before any file of the app.

/** Where the browser keeps the choices of Preferences > Appearance. */
export const APPEARANCE_STORE = 'leve.appearance';

export type ThemeCode = 'light' | 'dark' | 'hc-white' | 'hc-black';

/** Told when the browser goes dark or light. */
export const darkQuery = (): MediaQueryList | null => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null);

/** The theme in use: the browser's light or dark when following it, else the one chosen (the high-contrast pair when
 *  that is on) */
export function themeCode(a: { follow?: unknown; theme?: unknown; contrast?: unknown; contrastTheme?: unknown }): ThemeCode {
  const dark = a.follow ? !!darkQuery()?.matches : a.contrast ? a.contrastTheme === 'black' : a.theme === 'dark';
  return a.contrast ? (dark ? 'hc-black' : 'hc-white') : dark ? 'dark' : 'light';
}
