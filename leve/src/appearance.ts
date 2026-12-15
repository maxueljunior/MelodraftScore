// Edit > Preferences > Appearance (item L10r2): what the page keeps and applies at the start (the choices are made in
// appearancePage.ts, downloaded only when that page opens). The desktop's UiConfiguration has the themes (light, dark,
// and the two high-contrast ones), the accent color, the typeface and the body text size, and NotationConfiguration the
// score's paper, its inversion and the background; here the themes are the app's own palette "Cobalt and tangerine"
// (appearance.css and :root in style.css), changed only in their role tokens, and the accent is the jacket's color.
import './appearance.css';

export const APPEARANCE_STORE = 'leve.appearance';

/** The accent colors offered (UiConfiguration::possibleAccentColors has seven, pastel on a light theme and strong on a
 *  dark one; these are strong inks that keep the white text on them at 6:1 or more, and the first is the app's own) */
export const ACCENTS = ['#1f3e9e', '#b3261e', '#a14a00', '#2e6b2f', '#0f6b73', '#6a3fb8', '#a2236f'] as const;

/** UiFontSection's range: 10 to 18 pt, 12 by default (UiConfiguration::defaultFontSize) */
export const SIZE_RANGE = { min: 10, max: 18, default: 12 };

export type ThemeName = 'light' | 'dark';
export type ContrastName = 'white' | 'black';

export interface Appearance {
  /** "Follow system theme": the theme is the browser's (light or dark) */
  follow: boolean;
  theme: ThemeName;
  /** "Enable high-contrast": the themes are White and Black */
  contrast: boolean;
  contrastTheme: ContrastName;
  /** The index in ACCENTS */
  accent: number;
  /** The typeface, '' for the app's own */
  font: string;
  size: number;
  /** "Invert score colors" and "Only invert colors in dark theme" */
  invert: boolean;
  invertDarkOnly: boolean;
  /** The score's paper: a color ('' for white), or a picture (a data address; '' for none) used when `sheetPicture` */
  sheetColor: string;
  sheetPicture: boolean;
  sheetImage: string;
  /** The background behind the pages: a color ('' for the theme's), or a picture */
  deskColor: string;
  deskPicture: boolean;
  deskImage: string;
}

export const APPEARANCE_DEFAULTS: Appearance = {
  follow: false,
  theme: 'light',
  contrast: false,
  contrastTheme: 'white',
  accent: 0,
  font: '',
  size: SIZE_RANGE.default,
  invert: false,
  invertDarkOnly: false,
  sheetColor: '',
  sheetPicture: false,
  sheetImage: '',
  deskColor: '',
  deskPicture: false,
  deskImage: '',
};

const sound = (value: unknown, fallback: string): string => (typeof value === 'string' ? value : fallback);

/** What is kept, each value checked (a missing or wrong one is the default) */
export function loadAppearance(): Appearance {
  let kept: Record<string, unknown> = {};
  try {
    kept = JSON.parse(localStorage.getItem(APPEARANCE_STORE) ?? '{}') ?? {};
  } catch {
    // (nothing kept, or not readable: the defaults)
  }
  const d = APPEARANCE_DEFAULTS;
  const flag = (key: keyof Appearance): boolean => (typeof kept[key] === 'boolean' ? (kept[key] as boolean) : (d[key] as boolean));
  const color = (key: 'sheetColor' | 'deskColor'): string => (/^#[0-9a-f]{6}$/i.test(sound(kept[key], '')) ? (kept[key] as string).toLowerCase() : '');
  const picture = (key: 'sheetImage' | 'deskImage'): string => (sound(kept[key], '').startsWith('data:image/') ? (kept[key] as string) : '');
  const size = Number(kept.size);
  const accent = Number(kept.accent);
  return {
    follow: flag('follow'),
    theme: kept.theme === 'dark' ? 'dark' : 'light',
    contrast: flag('contrast'),
    contrastTheme: kept.contrastTheme === 'black' ? 'black' : 'white',
    accent: Number.isInteger(accent) && accent >= 0 && accent < ACCENTS.length ? accent : 0,
    font: sound(kept.font, '').replace(/["\\;{}<>]/g, '').slice(0, 80),
    size: Number.isInteger(size) && size >= SIZE_RANGE.min && size <= SIZE_RANGE.max ? size : d.size,
    invert: flag('invert'),
    invertDarkOnly: flag('invertDarkOnly'),
    sheetColor: color('sheetColor'),
    sheetPicture: flag('sheetPicture'),
    sheetImage: picture('sheetImage'),
    deskColor: color('deskColor'),
    deskPicture: flag('deskPicture'),
    deskImage: picture('deskImage'),
  };
}

/** Keeps the choices; false when the browser would not (its storage is full or off) */
export function saveAppearance(appearance: Appearance): boolean {
  try {
    const same = JSON.stringify(appearance) === JSON.stringify(APPEARANCE_DEFAULTS);
    if (same) localStorage.removeItem(APPEARANCE_STORE);
    else localStorage.setItem(APPEARANCE_STORE, JSON.stringify(appearance));
    return true;
  } catch {
    return false;
  }
}

const darkQuery = (): MediaQueryList | null => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null);

export type ThemeCode = 'light' | 'dark' | 'hc-white' | 'hc-black';

/** The theme in use: the browser's light or dark when following it, else the one chosen (the high-contrast pair when
 *  that is on) */
export function themeCode(a: Appearance): ThemeCode {
  const dark = a.follow ? !!darkQuery()?.matches : a.contrast ? a.contrastTheme === 'black' : a.theme === 'dark';
  return a.contrast ? (dark ? 'hc-black' : 'hc-white') : dark ? 'dark' : 'light';
}

export const isDarkTheme = (code: ThemeCode): boolean => code === 'dark' || code === 'hc-black';

/** The score is drawn inverted */
export const scoreInverted = (a: Appearance): boolean => a.invert && (!a.invertDarkOnly || isDarkTheme(themeCode(a)));

/** The color that `filter: invert(1) hue-rotate(180deg)` turns into `color`, so that a paper color chosen shows as chosen
 *  while the score on it is inverted (the hue turn by 180 degrees is its own inverse) */
export function beforeInversion(color: string): string {
  const c = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16) / 255);
  const h = [
    [-0.574, 1.43, 0.144],
    [0.426, 0.43, 0.144],
    [0.426, 1.43, -0.856],
  ];
  return `#${h
    .map((row) => Math.round(Math.min(1, Math.max(0, 1 - (row[0] * c[0] + row[1] * c[1] + row[2] * c[2]))) * 255).toString(16).padStart(2, '0'))
    .join('')}`;
}

/** `color` mixed with black, as the darker "jacket-deep" of an accent */
const deeper = (color: string): string =>
  `#${[1, 3, 5].map((i) => Math.round(Number.parseInt(color.slice(i, i + 2), 16) * 0.64).toString(16).padStart(2, '0')).join('')}`;

const quote = (address: string): string => `url("${address.replace(/["\\\n]/g, '')}")`;

/** Puts the choices on the page at once (the dialog does it as each is made, and again with the kept ones on Cancel) */
export function applyAppearance(a: Appearance): void {
  const root = document.documentElement;
  const code = themeCode(a);
  const set = (name: string, value: string | null) => {
    if (value === null) root.style.removeProperty(name);
    else root.style.setProperty(name, value);
  };
  root.dataset.theme = code;
  // (the high-contrast themes have their own accent, as the desktop's: the choice waits behind them)
  const accent = ACCENTS[a.accent];
  const own = !a.contrast && a.accent > 0;
  set('--accent', own ? accent : null);
  set('--jacket-deep', own ? deeper(accent) : null);
  set('--ui-font', a.font ? `"${a.font}"` : null);
  set('--ui-scale', a.size === SIZE_RANGE.default ? null : String(a.size / SIZE_RANGE.default));
  const inverted = scoreInverted(a);
  if (inverted) root.dataset.invert = '';
  else delete root.dataset.invert;
  // (no color chosen: the white paper, which the inversion turns black; one chosen shows as chosen, the score inverted on it)
  const sheet = a.sheetColor ? (inverted ? beforeInversion(a.sheetColor) : a.sheetColor) : '#ffffff';
  set('--sheet-color', a.sheetColor ? sheet : null);
  const before = fill;
  fill = a.sheetPicture && a.sheetImage ? null : sheet;
  if (fill !== before) {
    for (const ref of watchers) {
      const view = ref.deref();
      if (view) view.paperChanged();
      else watchers.delete(ref);
    }
  }
  set('--sheet-image', a.sheetPicture && a.sheetImage ? quote(a.sheetImage) : null);
  set('--desk-color', a.deskColor || null);
  set('--desk-image', a.deskPicture && a.deskImage ? quote(a.deskImage) : null);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = code === 'dark' ? '#10142a' : code === 'hc-black' ? '#000000' : code === 'hc-white' ? '#ffffff' : own ? accent : '#1f3e9e';
}

/** What the score's page canvases are filled with before the score is drawn on them: the paper's color as the page has it
 *  (before the inversion, as the page's own background), or null for a picture, which shows through */
let fill: string | null = '#ffffff';
export const sheetFill = (): string | null => fill;

/** The score views, told when the paper changes so that their pages are drawn again (held weakly: a view closed is gone) */
const watchers = new Set<WeakRef<{ paperChanged(): void }>>();
export const watchPaper = (view: { paperChanged(): void }): void => void watchers.add(new WeakRef(view));

let listening = false;

/** At the start of the page: the kept choices, and the browser's theme followed while that is chosen */
export function startAppearance(): void {
  applyAppearance(loadAppearance());
  if (listening) return;
  listening = true;
  darkQuery()?.addEventListener('change', () => {
    const kept = loadAppearance();
    if (kept.follow) applyAppearance(kept);
  });
}
