// Item L10r3 of docs/LEVE.md: the settings of Preferences > Save & publish > Auto save (leve/src/appPrefs.ts): on and every 5
// minutes by default (ProjectConfiguration), the minutes 1 to 100 in whole numbers, and each value checked on reading.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP_DEFAULTS, loadAppPrefs } from '../../leve/src/appPrefs';

const kept = (value: unknown) => {
  const store = new Map<string, string>([['leve.prefs.app', JSON.stringify(value)]]);
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
};
afterEach(() => vi.unstubAllGlobals());

describe('auto save settings', () => {
  it('are on every 5 minutes by default', () => {
    kept({});
    expect(loadAppPrefs()).toMatchObject({ autoSaveEnabled: true, autoSaveInterval: 5 });
    expect(APP_DEFAULTS).toMatchObject({ autoSaveEnabled: true, autoSaveInterval: 5 });
  });

  it('keep what is valid and rounds the minutes', () => {
    kept({ autoSaveEnabled: false, autoSaveInterval: 7.4 });
    expect(loadAppPrefs()).toMatchObject({ autoSaveEnabled: false, autoSaveInterval: 7 });
    kept({ autoSaveInterval: 100 });
    expect(loadAppPrefs().autoSaveInterval).toBe(100);
  });

  it('drop what is out of range or of another kind', () => {
    for (const bad of [0, 101, -3, '9', null, Number.NaN]) {
      kept({ autoSaveInterval: bad, autoSaveEnabled: 'yes' });
      expect(loadAppPrefs()).toMatchObject({ autoSaveEnabled: true, autoSaveInterval: 5 });
    }
  });
});
