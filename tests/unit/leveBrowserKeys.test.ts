// Item L12 of docs/LEVE.md: MuseScore's shortcuts a browser tab keeps (Ctrl+N, Ctrl+T, Ctrl+W...) and their Alt
// alternative (leve/src/browserKeys.ts), checked against every shortcut of the app's menus and actions: no alternative
// is a MuseScore shortcut already.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ACTIONS } from '../../leve/src/actionData';
import { MENUS, NOTE_INPUT_MENUS, PLAYBACK_SETTINGS, type MenuEntry } from '../../leve/src/menuData';

let keys: typeof import('../../leve/src/browserKeys');
const display = { matches: false };
const doc = { fullscreenElement: null as object | null };

beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => display);
  vi.stubGlobal('document', doc);
  keys = await import('../../leve/src/browserKeys');
});

/** Every shortcut of the menus and the actions */
function allShortcuts(): Set<string> {
  const found = new Set<string>();
  const add = (k?: string) => k?.split(/;\s*/).forEach((key) => found.add(key));
  const walk = (list: (MenuEntry | 0)[]) => {
    for (const entry of list) {
      if (!entry) continue;
      if (Array.isArray(entry.sub)) walk(entry.sub);
      add(entry.k);
    }
  };
  walk(MENUS);
  walk(NOTE_INPUT_MENUS);
  walk(PLAYBACK_SETTINGS);
  for (const action of Object.values(ACTIONS)) add(action.k);
  return found;
}

describe('the shortcuts a browser tab keeps', () => {
  it('are the ones measured in Chrome and Edge: not Ctrl+Q, Ctrl+Shift+Q (Windows) nor Ctrl and a digit', () => {
    for (const k of ['Ctrl+N', 'Ctrl+Shift+N', 'Ctrl+T', 'Ctrl+Shift+T', 'Ctrl+W', 'Ctrl+Shift+W', 'Ctrl+Tab', 'Ctrl+Shift+Tab', 'Ctrl+PgUp', 'Ctrl+PgDown']) {
      expect(keys.BROWSER_KEYS.test(k), k).toBe(true);
    }
    for (const k of ['Ctrl+Q', 'Ctrl+Shift+Q', 'Ctrl+2', 'Ctrl+9', 'Ctrl+O', 'Ctrl+Alt+N', 'N']) expect(keys.BROWSER_KEYS.test(k), k).toBe(false);
  });

  it('have Alt added, which is no MuseScore shortcut; Ctrl+Tab has none (Windows keeps Ctrl+Alt+Tab)', () => {
    const shortcuts = allShortcuts();
    const kept = [...shortcuts].filter((k) => keys.BROWSER_KEYS.test(k));
    // the menus' and the actions' today: New, Close, Staff and System text, Paste double duration; the tabs and pages
    expect(kept).toEqual(expect.arrayContaining(['Ctrl+N', 'Ctrl+W', 'Ctrl+T', 'Ctrl+Shift+T', 'Ctrl+Shift+W']));
    for (const k of kept) {
      const alt = keys.altShortcut(k);
      if (k.endsWith('Tab')) {
        expect(alt).toBeUndefined();
        continue;
      }
      expect(alt).toBe(k.replace('Ctrl+', 'Ctrl+Alt+'));
      expect(shortcuts.has(alt!), alt).toBe(false);
    }
    expect(keys.altShortcut('Ctrl+O')).toBeUndefined();
  });

  it('show the Alt one in a tab, and MuseScore\'s in full screen and in an installed app', () => {
    expect(keys.shownShortcut('Ctrl+N')).toBe('Ctrl+Alt+N');
    expect(keys.shownShortcut('Ctrl+Shift+T')).toBe('Ctrl+Alt+Shift+T');
    expect(keys.shownShortcut('Ctrl+O')).toBe('Ctrl+O');
    expect(keys.shownShortcut('Ctrl+Tab')).toBe('Ctrl+Tab');
    expect(keys.shownShortcut(undefined)).toBeUndefined();
    doc.fullscreenElement = {};
    expect(keys.shownShortcut('Ctrl+N')).toBe('Ctrl+N');
    doc.fullscreenElement = null;
    display.matches = true;
    expect(keys.shownShortcut('Ctrl+N')).toBe('Ctrl+N');
    display.matches = false;
  });

  it('take the Alt key pressed as the Ctrl one, everywhere', () => {
    const none = () => false;
    expect(keys.viaAlt('Ctrl+Alt+N', none)).toBe('Ctrl+N');
    expect(keys.viaAlt('Ctrl+Alt+Shift+W', none)).toBe('Ctrl+Shift+W');
    expect(keys.viaAlt('Ctrl+N', none)).toBe('Ctrl+N');
    // not a key the browser keeps, or a shortcut itself
    expect(keys.viaAlt('Ctrl+Alt+L', none)).toBe('Ctrl+Alt+L');
    expect(keys.viaAlt('Ctrl+Alt+Tab', none)).toBe('Ctrl+Alt+Tab');
    expect(keys.viaAlt('Ctrl+Alt+N', (k) => k === 'Ctrl+Alt+N')).toBe('Ctrl+Alt+N');
  });
});
