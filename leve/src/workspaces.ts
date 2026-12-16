// Workspaces (item L10s of docs/LEVE.md): View > Workspaces, the status bar's workspace button and the Workspaces dialog
// (src/framework/workspace). A workspace keeps the layout of the window: the panels, the toolbars and the user's palettes
// (the desktop keeps them in a .mws file: the docks' state, the toolbars' configuration and the palette tree); here each
// is a snapshot kept in this browser. The one in use is saved when the window is left for another (or the page is), and
// "Default", which comes with the app, is its factory layout until it is changed (Workspace::isEdited), when Reset
// brings it back. This file is the model, with no page in it: main.ts gives it the layout of the window and applies one.

/** The workspace that comes with the app (the builtin one of workspaces.cfg, whose name is the default workspace's). */
export const DEFAULT_WORKSPACE = 'Default';
/** NewWorkspaceDialog's and the list's name field: maximumLength 40. */
export const MAX_NAME = 40;
/** The toolbars the View > Toolbars items hide, as classes of the window (style.css's .no-tp, .no-note, .no-stat). */
export const BARS = ['no-tp', 'no-note', 'no-stat'] as const;
/** What the page keeps elsewhere that a workspace keeps with it: the palettes open, shown and the user's tree (palettes.ts)
 *  and the note input toolbar's buttons (toolbarConfig.ts). */
export const WORKSPACE_STORES = ['leve.palettesOpen', 'leve.palettesShown', 'leve.paletteTree', 'leve.toolbar.noteInput'] as const;
const STORE = 'leve.workspaces';

/** The window's panels and bands: the panel open (its name, as main.ts's PANELS), the piano keyboard, the Timeline and the
 *  Navigator, and the toolbars hidden. */
export interface Layout {
  panel: string | null;
  piano: boolean;
  timeline: boolean;
  navigator: boolean;
  hidden: string[];
}
export interface Snapshot {
  layout: Layout;
  /** The text kept under each of WORKSPACE_STORES that has one. */
  stores: Record<string, string>;
}
interface Kept {
  /** The name of the workspace in use. */
  current: string;
  /** The workspaces with something kept: every one the user made, and Default once it is edited. */
  saved: Record<string, Snapshot>;
}

/** MuseScore opens the palettes at first; on a tablet or phone the panel would cover the score, so none is open. */
export const factory = (narrow: boolean): Snapshot => ({
  layout: { panel: narrow ? null : 'palettes', piano: false, timeline: false, navigator: false, hidden: [] },
  stores: {},
});

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Whether two snapshots are the same layout. Where the panel would cover the score (`narrow`), the one open is not part
 *  of it: a workspace made on a computer is not "edited" on a phone for it. */
export function sameSnapshot(a: Snapshot, b: Snapshot, narrow: boolean): boolean {
  const layout = (s: Snapshot) => ({ ...s.layout, panel: narrow ? null : s.layout.panel, hidden: [...s.layout.hidden].sort() });
  const stores = (s: Snapshot) => WORKSPACE_STORES.map((key) => s.stores[key] ?? null);
  return JSON.stringify([layout(a), stores(a)]) === JSON.stringify([layout(b), stores(b)]);
}

export function validSnapshot(value: unknown): value is Snapshot {
  const s = value as Snapshot | null;
  const l = s?.layout;
  return (
    !!l &&
    (l.panel === null || typeof l.panel === 'string') &&
    typeof l.piano === 'boolean' &&
    typeof l.timeline === 'boolean' &&
    typeof l.navigator === 'boolean' &&
    Array.isArray(l.hidden) &&
    l.hidden.every((bar) => typeof bar === 'string') &&
    !!s?.stores &&
    typeof s.stores === 'object' &&
    Object.values(s.stores).every((text) => typeof text === 'string')
  );
}

/** What is kept in this browser; nothing kept, or what cannot be read, is Default with nothing changed. */
export function readKept(): Kept {
  try {
    const kept = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Kept | null;
    if (kept && typeof kept.current === 'string' && kept.saved && typeof kept.saved === 'object') {
      const saved = Object.fromEntries(Object.entries(kept.saved).filter(([name, s]) => name && validSnapshot(s)));
      return { current: kept.current in saved || kept.current === DEFAULT_WORKSPACE ? kept.current : DEFAULT_WORKSPACE, saved };
    }
  } catch {
    // (nothing kept)
  }
  return { current: DEFAULT_WORKSPACE, saved: {} };
}

/** Keeps them; false when the browser would not (the workspaces last for this visit only). */
export function writeKept(kept: Kept): boolean {
  try {
    if (kept.current === DEFAULT_WORKSPACE && !Object.keys(kept.saved).length) localStorage.removeItem(STORE);
    else localStorage.setItem(STORE, JSON.stringify(kept));
    return true;
  } catch {
    return false;
  }
}

/** The palettes' and the toolbar's stores as they are now. */
export function readStores(): Record<string, string> {
  const stores: Record<string, string> = {};
  for (const key of WORKSPACE_STORES) {
    try {
      const text = localStorage.getItem(key);
      if (text !== null) stores[key] = text;
    } catch {
      // (nothing kept)
    }
  }
  return stores;
}

/** Puts a workspace's stores back, and removes the ones it has none of (the app's defaults come then). */
export function writeStores(stores: Record<string, string>): void {
  for (const key of WORKSPACE_STORES) {
    try {
      if (key in stores) localStorage.setItem(key, stores[key]);
      else localStorage.removeItem(key);
    } catch {
      // (kept for this visit only)
    }
  }
}

/** muse::io::isAllowedFileName, on the name a workspace's file would have (a name that is not one is refused). */
export function allowedName(name: string): boolean {
  const base = name.replace(/^.*[\\/]/, '').split('.')[0];
  if (!base) return false;
  const upper = base.toUpperCase();
  // eslint-disable-next-line no-control-regex
  if (/[<>:"|?*\u0001-\u001f]/.test(upper)) return false;
  if (/^(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])$/.test(upper)) return false;
  return !upper.endsWith(' ') && upper.length <= 96;
}

/** NewWorkspaceModel::validateWorkspaceName: why a name cannot be the new workspace's, or null (an empty one is not
 *  allowed but has no message). */
export function newNameError(name: string, names: string[]): 'exists' | 'invalid' | null {
  if (names.includes(name)) return 'exists';
  if (name && !allowedName(name)) return 'invalid';
  return null;
}

/** WorkspaceListModel::validateWorkspaceName: why a workspace of the list cannot take a name, or null; the case does not
 *  count, and `except` is the workspace itself. */
export function renameError(name: string, names: string[], except: string): 'empty' | 'exists' | null {
  if (!name) return 'empty';
  const lower = name.toLowerCase();
  return names.some((other) => other !== except && other.toLowerCase() === lower) ? 'exists' : null;
}

/** WorkspaceUtils::workspaceLessThan: the builtin one first, then the user's by name. */
export const byOrder = (a: string, b: string): number =>
  a === b ? 0 : a === DEFAULT_WORKSPACE ? -1 : b === DEFAULT_WORKSPACE ? 1 : a < b ? -1 : 1;

/** What the window gives the workspaces: its layout as it is, and the layout put on it (`start`: as the page starts). */
export interface WorkspaceHost {
  layout(): Layout;
  apply(layout: Layout, start: boolean): void;
  /** The palettes and the toolbar read their stores again. */
  stores(): void;
  /** The list of workspaces or the one in use changed (the status bar's button). */
  changed(): void;
}

/** One entry of the list: a workspace, as the dialog and the menus show it. */
export interface Entry {
  name: string;
  builtin: boolean;
  edited: boolean;
}

export class Workspaces {
  private kept = readKept();
  private readonly host: WorkspaceHost;
  private readonly narrow: () => boolean;

  constructor(host: WorkspaceHost, narrow: () => boolean) {
    this.host = host;
    this.narrow = narrow;
  }

  get current(): string {
    return this.kept.current;
  }

  /** The window as it is, as a snapshot. */
  private capture(): Snapshot {
    return { layout: clone(this.host.layout()), stores: readStores() };
  }

  /** What a workspace keeps: its snapshot, the factory one for Default until it is edited. */
  snapshot(name: string): Snapshot {
    if (name === this.kept.current) return this.capture();
    return clone(this.kept.saved[name] ?? factory(this.narrow()));
  }

  names(): string[] {
    return [...new Set([DEFAULT_WORKSPACE, ...Object.keys(this.kept.saved)])].sort(byOrder);
  }

  entries(): Entry[] {
    return this.names().map((name) => ({
      name,
      builtin: name === DEFAULT_WORKSPACE,
      edited: name === DEFAULT_WORKSPACE && !sameSnapshot(this.snapshot(name), factory(this.narrow()), this.narrow()),
    }));
  }

  /** The workspace in use keeps the window as it is (what the desktop does on every change; here when it is left, and
   *  when the page is). Default goes back to nothing kept while it is the factory layout. */
  save(): void {
    const { current } = this.kept;
    const snapshot = this.capture();
    if (current === DEFAULT_WORKSPACE && sameSnapshot(snapshot, factory(this.narrow()), this.narrow())) delete this.kept.saved[current];
    else this.kept.saved[current] = snapshot;
    writeKept(this.kept);
  }

  /** The page starts with the workspace it left (a change made in it is the one it left in). */
  start(): void {
    const snapshot = this.kept.saved[this.kept.current];
    if (!snapshot) return;
    writeStores(snapshot.stores);
    this.host.stores();
    this.host.apply(snapshot.layout, true);
  }

  /** What is kept changed under the page (keptData.ts added to it): read again, with the window as the one in use has it. */
  reread(): void {
    this.kept = readKept();
    this.start();
    this.host.changed();
  }

  private put(snapshot: Snapshot): void {
    writeStores(snapshot.stores);
    this.host.stores();
    this.host.apply(snapshot.layout, false);
  }

  /** The workspace in use becomes `name`, with what it keeps put on the window. */
  private switchTo(name: string): void {
    const snapshot = clone(this.kept.saved[name] ?? factory(this.narrow()));
    this.kept.current = name;
    writeKept(this.kept);
    this.put(snapshot);
  }

  /** WorkspaceManager::changeCurrentWorkspace: the one in use is saved, the other one is put on the window. */
  change(name: string): void {
    if (name === this.kept.current || !this.names().includes(name)) return;
    this.save();
    this.switchTo(name);
    this.host.changed();
  }

  /** WorkspaceManager::createAndAppendNewWorkspace: a workspace with the layout in use, which then is the one in use. */
  create(name: string): void {
    this.save();
    this.kept.saved[name] = this.capture();
    this.kept.current = name;
    writeKept(this.kept);
    this.host.changed();
  }

  /** The dialog's Select (WorkspaceManager::setWorkspaces, then the one chosen put on the window): the workspaces it lists,
   *  the new ones with the snapshot they were cloned with; the others are gone. */
  apply(list: { name: string; snapshot?: Snapshot }[], chosen: string): void {
    this.save();
    const saved: Record<string, Snapshot> = {};
    for (const { name, snapshot } of list) {
      const own = snapshot ?? this.kept.saved[name];
      if (own) saved[name] = own;
    }
    this.kept.saved = saved;
    if (chosen !== this.kept.current) this.switchTo(chosen);
    else writeKept(this.kept);
    this.host.changed();
  }

  /** Workspace::assignNewName: at once, with the one in use following its name. */
  rename(from: string, to: string): void {
    if (from === to || from === DEFAULT_WORKSPACE) return;
    this.save();
    const snapshot = this.kept.saved[from];
    if (!snapshot) return;
    delete this.kept.saved[from];
    this.kept.saved[to] = snapshot;
    if (this.kept.current === from) this.kept.current = to;
    writeKept(this.kept);
    this.host.changed();
  }

  /** Workspace::reset: Default's factory layout back (and on the window when it is the one in use). */
  reset(name: string): void {
    if (name !== DEFAULT_WORKSPACE) return;
    this.save();
    delete this.kept.saved[name];
    writeKept(this.kept);
    if (this.kept.current === name) this.put(factory(this.narrow()));
    this.host.changed();
  }
}
