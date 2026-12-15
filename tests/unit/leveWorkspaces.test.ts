// Item L10s of docs/LEVE.md: the model of View > Workspaces (leve/src/workspaces.ts): Default comes with the app and is
// "edited" once its layout changes, a workspace made keeps the layout it was made with, the one in use is saved when it is
// left, a workspace's name is checked as the desktop's dialogs check it, and the list is kept in this browser.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WORKSPACE,
  Workspaces,
  allowedName,
  byOrder,
  factory,
  newNameError,
  readKept,
  renameError,
  sameSnapshot,
  type Layout,
  type WorkspaceHost,
} from '../../leve/src/workspaces';

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

/** A window with a layout, which a workspace put on it replaces. */
function window_(narrow = false) {
  const state = { layout: factory(narrow).layout as Layout, stores: 0, changed: 0, started: [] as boolean[] };
  const host: WorkspaceHost = {
    layout: () => state.layout,
    apply: (layout, start) => {
      state.layout = layout;
      state.started.push(start);
    },
    stores: () => void (state.stores += 1),
    changed: () => void (state.changed += 1),
  };
  return { state, workspaces: new Workspaces(host, () => narrow) };
}

describe('the workspaces', () => {
  it('start with Default, as the app has it, not edited', () => {
    const { workspaces } = window_();
    expect(workspaces.current).toBe(DEFAULT_WORKSPACE);
    expect(workspaces.entries()).toEqual([{ name: 'Default', builtin: true, edited: false }]);
  });

  it('call Default edited once the layout changes, and Reset brings the factory layout back', () => {
    const { state, workspaces } = window_();
    state.layout = { ...state.layout, panel: 'mixer', hidden: ['no-tp'] };
    expect(workspaces.entries()[0].edited).toBe(true);
    workspaces.save();
    expect(readKept().saved.Default.layout.panel).toBe('mixer');
    workspaces.reset('Default');
    expect(state.layout).toEqual(factory(false).layout);
    expect(workspaces.entries()[0].edited).toBe(false);
    expect(readKept().saved).toEqual({});
  });

  it('keep nothing while Default is the factory layout, and the open panel does not count where it covers the score', () => {
    const phone = window_(true);
    phone.state.layout = { ...phone.state.layout, panel: 'palettes' };
    expect(phone.workspaces.entries()[0].edited).toBe(false);
    phone.workspaces.save();
    expect(store.has('leve.workspaces')).toBe(false);
    expect(sameSnapshot(factory(false), { ...factory(false), layout: { ...factory(false).layout, panel: null } }, false)).toBe(false);
  });

  it('make a workspace with the layout in use, which then is the one in use', () => {
    const { state, workspaces } = window_();
    state.layout = { ...state.layout, piano: true };
    store.set('leve.palettesOpen', '[1,2]');
    workspaces.create('Mine');
    expect(workspaces.current).toBe('Mine');
    expect(workspaces.names()).toEqual(['Default', 'Mine']);
    expect(readKept().saved.Mine).toEqual({ layout: { ...factory(false).layout, piano: true }, stores: { 'leve.palettesOpen': '[1,2]' } });
  });

  it('put another workspace on the window, after saving the one left', () => {
    const { state, workspaces } = window_();
    workspaces.create('Mine');
    state.layout = { ...state.layout, panel: null, hidden: ['no-stat'] };
    store.set('leve.palettesShown', '[0]');
    workspaces.change(DEFAULT_WORKSPACE);
    // (Default was the factory layout: it comes back, its stores gone)
    expect(state.layout).toEqual(factory(false).layout);
    expect(store.has('leve.palettesShown')).toBe(false);
    expect(readKept().saved.Mine.layout.hidden).toEqual(['no-stat']);
    workspaces.change('Mine');
    expect(state.layout.hidden).toEqual(['no-stat']);
    expect(store.get('leve.palettesShown')).toBe('[0]');
    expect(state.started.every((start) => !start)).toBe(true);
  });

  it('start with the layout the last visit left in', () => {
    const first = window_();
    first.workspaces.create('Mine');
    first.state.layout = { ...first.state.layout, timeline: true };
    first.workspaces.save();
    const second = window_();
    second.workspaces.start();
    expect(second.workspaces.current).toBe('Mine');
    expect(second.state.layout.timeline).toBe(true);
    expect(second.state.started).toEqual([true]);
  });

  it('take a list from the dialog: the new ones with the layout they were cloned with, the others gone', () => {
    const { state, workspaces } = window_();
    workspaces.create('Old');
    workspaces.create('Gone');
    const clone = { layout: { ...factory(false).layout, navigator: true }, stores: {} };
    workspaces.apply([{ name: 'Default' }, { name: 'Old' }, { name: 'New', snapshot: clone }], 'New');
    expect(workspaces.names()).toEqual(['Default', 'New', 'Old']);
    expect(workspaces.current).toBe('New');
    expect(state.layout.navigator).toBe(true);
    // (the one in use removed, Default is the one chosen)
    workspaces.apply([{ name: 'Default' }, { name: 'Old' }], DEFAULT_WORKSPACE);
    expect(workspaces.current).toBe(DEFAULT_WORKSPACE);
    expect(workspaces.names()).toEqual(['Default', 'Old']);
  });

  it('rename one at once, with the one in use following its name', () => {
    const { workspaces } = window_();
    workspaces.create('Mine');
    workspaces.rename('Mine', 'Mine too');
    expect(workspaces.current).toBe('Mine too');
    expect(workspaces.names()).toEqual(['Default', 'Mine too']);
    workspaces.rename(DEFAULT_WORKSPACE, 'Other');
    expect(workspaces.names()).toContain('Default');
  });

  it('read what is not a list of workspaces as none', () => {
    store.set('leve.workspaces', '{"current":"X","saved":{"X":{"layout":1}}}');
    expect(readKept()).toEqual({ current: DEFAULT_WORKSPACE, saved: {} });
    store.set('leve.workspaces', 'not json');
    expect(readKept().current).toBe(DEFAULT_WORKSPACE);
  });
});

describe('a workspace name', () => {
  it('is checked as the new workspace dialog checks it', () => {
    expect(newNameError('New', ['Default'])).toBeNull();
    expect(newNameError('Default', ['Default'])).toBe('exists');
    expect(newNameError('a?b', ['Default'])).toBe('invalid');
    expect(newNameError('', ['Default'])).toBeNull();
    expect(allowedName('CON')).toBe(false);
    expect(allowedName('con.txt')).toBe(false);
    expect(allowedName('Bandas de rock')).toBe(true);
    expect(allowedName('x '.repeat(60))).toBe(false);
  });

  it('is checked as the list checks a rename: not empty, and no other with it in either case', () => {
    expect(renameError('', ['Default', 'Mine'], 'Mine')).toBe('empty');
    expect(renameError('DEFAULT', ['Default', 'Mine'], 'Mine')).toBe('exists');
    expect(renameError('MINE', ['Default', 'Mine'], 'Mine')).toBeNull();
  });

  it('goes after Default in the list, the others by name', () => {
    expect(['b', 'Default', 'a', 'C'].sort(byOrder)).toEqual(['Default', 'C', 'a', 'b']);
  });
});
