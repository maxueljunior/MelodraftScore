// Item L10r2 of docs/LEVE.md: what Preferences > Appearance keeps (leve/src/appearance.ts): each value is checked on
// reading, the theme follows the browser only when asked to, and a paper color shows as chosen under the inversion.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCENTS, APPEARANCE_DEFAULTS, APPEARANCE_STORE, UI_DEFAULTS, UI_KEYS, beforeInversion, loadAppearance, saveAppearance, scoreInverted, themeCode, uiField } from '../../leve/src/appearance';

const store = (initial: Record<string, string> = {}) => {
  const kept = new Map(Object.entries(initial));
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  return kept;
};
afterEach(() => vi.unstubAllGlobals());

describe('appearance', () => {
  it('has the defaults when nothing is kept, and keeps nothing for the defaults', () => {
    const kept = store();
    expect(loadAppearance()).toEqual(APPEARANCE_DEFAULTS);
    expect(saveAppearance({ ...APPEARANCE_DEFAULTS, theme: 'dark' })).toBe(true);
    expect(JSON.parse(kept.get(APPEARANCE_STORE)!).theme).toBe('dark');
    saveAppearance(APPEARANCE_DEFAULTS);
    expect(kept.has(APPEARANCE_STORE)).toBe(false);
  });

  it('checks each value it reads', () => {
    store({ [APPEARANCE_STORE]: JSON.stringify({ theme: 'neon', accent: 99, size: 40, font: 'A"B;{x}', sheetColor: 'red', deskColor: '#ABCDEF', sheetImage: 'http://x/y.png', deskImage: 'data:image/jpeg;base64,AA', contrast: 'yes' }) });
    const a = loadAppearance();
    expect(a.theme).toBe('light');
    expect(a.accent).toBe(0);
    expect(a.size).toBe(12);
    expect(a.font).toBe('ABx');
    expect(a.sheetColor).toBe('');
    expect(a.deskColor).toBe('#abcdef');
    expect(a.sheetImage).toBe('');
    expect(a.deskImage).toBe('data:image/jpeg;base64,AA');
    expect(a.contrast).toBe(false);
    store({ [APPEARANCE_STORE]: '{not json' });
    expect(loadAppearance()).toEqual(APPEARANCE_DEFAULTS);
  });

  it('keeps the high-contrast UI colors for each theme, each one checked (L10r5)', () => {
    expect(uiField('white', 'accent')).toBe('whiteAccent');
    expect(uiField('black', 'disabled')).toBe('blackDisabled');
    store({ [APPEARANCE_STORE]: JSON.stringify({ blackText: '#FFFF00', whiteBorder: 'red', blackAccent: '#00ffff', whiteDisabled: 12 }) });
    const a = loadAppearance();
    expect(a.blackText).toBe('#ffff00');
    expect(a.blackAccent).toBe('#00ffff');
    expect(a.whiteBorder).toBe('');
    expect(a.whiteDisabled).toBe('');
    for (const theme of ['white', 'black'] as const) for (const key of UI_KEYS) expect(UI_DEFAULTS[theme][key]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('picks the theme: the one chosen, the high-contrast pair when that is on, the browser\'s when following', () => {
    const base = APPEARANCE_DEFAULTS;
    expect(themeCode(base)).toBe('light');
    expect(themeCode({ ...base, theme: 'dark' })).toBe('dark');
    expect(themeCode({ ...base, contrast: true })).toBe('hc-white');
    expect(themeCode({ ...base, contrast: true, contrastTheme: 'black' })).toBe('hc-black');
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(themeCode({ ...base, follow: true })).toBe('dark');
    expect(themeCode({ ...base, follow: true, contrast: true })).toBe('hc-black');
    expect(themeCode(base)).toBe('light');
    expect(scoreInverted({ ...base, invert: true, invertDarkOnly: true })).toBe(false);
    expect(scoreInverted({ ...base, invert: true, invertDarkOnly: true, follow: true })).toBe(true);
    expect(scoreInverted({ ...base, invert: true })).toBe(true);
    expect(scoreInverted(base)).toBe(false);
  });

  it('gives the color that the inversion filter turns into the one chosen', () => {
    // (invert(1) then hue-rotate(180deg), as appearance.css's filter does)
    const filtered = (color: string): number[] => {
      const c = [1, 3, 5].map((i) => 1 - Number.parseInt(color.slice(i, i + 2), 16) / 255);
      const h = [[0.213 + -1 * 0.787, 0.715 + 0.715, 0.072 + 0.072], [0.213 + 0.213, 0.715 - 0.285, 0.072 + 0.072], [0.213 + 0.213, 0.715 + 0.715, 0.072 - 0.928]];
      return h.map((row) => Math.round(Math.min(1, Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2])) * 255));
    };
    for (const color of ['#ffffff', '#000000', '#808080', '#d8c8a8', '#202838']) {
      const target = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
      const got = filtered(beforeInversion(color));
      for (let i = 0; i < 3; i++) expect(Math.abs(got[i] - target[i])).toBeLessThan(4);
    }
    expect(ACCENTS[0]).toBe('#1f3e9e');
  });
});
