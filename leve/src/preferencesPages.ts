// Edit > Preferences > Shortcuts, Folders and Advanced (item L10r): the pages' own code, downloaded when one is first
// shown (preferencesDialog.ts has the others). Shortcuts is the desktop's ShortcutsPage.qml (its top panel with
// "Define…", "Clear" and the search, the list of actions with their shortcuts, its bottom panel with "Import",
// "Export" and "Reset to default"), Folders is FoldersSection.qml and Advanced is AdvancedPreferencesPage.qml with the
// settings the app has. Each changes the dialog's copy (`draft`); OK keeps it (`keepPages` for the folder and the
// palette scale, the dialog itself for the shortcuts).
import './preferencesPages.css';
import { shownShortcut } from './browserKeys';
import { button } from './dialog';
import { setAccept } from './fileAccept';
import { PALETTE_SCALE_RANGE, PALETTE_SCALE_STORE, paletteScaling } from './paletteScale';
import { canChooseFolder, chooseFolder, keepFolder, pluginsFolderName } from './computerFolder';
import { checkbox, id, lead, n, numberField, offNote, section, tr, type Draft, type PreferencesHost } from './preferencesDialog';
import { parseShortcutsXml, sequencesOf, shortcutsXml, userShortcuts, type ShortcutRow } from './shortcutStore';

type PageName = 'shortcuts' | 'folders' | 'advanced' | 'cloud';

/** Builds a page into the dialog's panel, unless another page took the panel while this file was downloaded */
export function buildPage(name: PageName, panel: HTMLElement, draft: Draft, host: PreferencesHost): void {
  if (panel.dataset.page !== (name === 'folders' ? 'general-folders' : name) || panel.childElementCount) return;
  if (name === 'shortcuts') buildShortcuts(panel, draft, host);
  else if (name === 'folders') buildFolders(panel, draft);
  else if (name === 'cloud') buildSaveAndPublish(panel, draft);
  else buildAdvanced(panel, draft);
}

/** What OK keeps of Folders and Advanced: the Plugins folder (read again at once) and the palettes' scale */
export async function keepPages(changed: { pluginsFolder?: FileSystemDirectoryHandle | null; paletteScale?: number }): Promise<void> {
  if (changed.paletteScale !== undefined) {
    try {
      localStorage.setItem(PALETTE_SCALE_STORE, String(changed.paletteScale));
    } catch {
      // (storage full or blocked: for this visit only)
    }
  }
  if (changed.pluginsFolder !== undefined) {
    if (!(await keepFolder(changed.pluginsFolder))) return;
    const { reloadUserPlugins } = await import('./userPlugins');
    await reloadUserPlugins();
  }
}

const capital = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** A search box (the desktop's SearchField) */
function searchField(label: string, value: string, change: (text: string) => void): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'pp-search';
  input.placeholder = label;
  input.setAttribute('aria-label', label);
  input.value = value;
  input.addEventListener('input', () => change(input.value));
  return input;
}

// --- Save & publish (item L10r3)

/** SaveAndPublishPreferencesPage.qml: the Auto save section (AutoSaveSection.qml): the box and the minutes between copies
 *  (1 to 100). The desktop's Save to cloud and Publish sections need an account (item L10p) and are not drawn. */
function buildSaveAndPublish(panel: HTMLElement, draft: Draft): void {
  lead(panel, n('prefsSaveLead'));
  const auto = section(tr('asSection'));
  const row = document.createElement('div');
  row.className = 'pp-inline';
  const minutes = numberField(null, draft.app.autoSaveInterval, { min: 1, max: 100, unit: tr('asMin') }, (value) => (draft.app.autoSaveInterval = value));
  minutes.input.setAttribute('aria-label', tr('asEvery'));
  minutes.input.disabled = !draft.app.autoSaveEnabled;
  const every = checkbox(tr('asEvery'), draft.app.autoSaveEnabled, (on) => {
    draft.app.autoSaveEnabled = on;
    minutes.input.disabled = !on;
  });
  row.append(every, minutes.el);
  auto.append(row);
  panel.append(auto);
}

// --- Shortcuts

/** The list's actions as the desktop sorts them (ShortcutsModel::load: by title) */
const byTitle = (a: ShortcutRow, b: ShortcutRow): number => a.title.localeCompare(b.title) || (a.code < b.code ? -1 : 1);

function buildShortcuts(panel: HTMLElement, draft: Draft, host: PreferencesHost): void {
  lead(panel, n('prefsShortcutsLead', tr('scDefine')));
  const mine = (draft.shortcuts ??= { ...userShortcuts() });

  const top = document.createElement('div');
  top.className = 'pp-bar';
  const define = button(tr('scDefine'), 'btn');
  const clear = button(tr('scClear'), 'btn');
  const search = searchField(tr('scSearch'), draft.shortcutSearch ?? '', () => {
    draft.shortcutSearch = search.value;
    selected.clear();
    anchor = -1;
    active = -1;
    render();
  });
  top.append(define, clear, search);

  const head = document.createElement('div');
  head.className = 'pp-head';
  const headAction = document.createElement('span');
  headAction.textContent = capital(tr('scActionHead'));
  const headKeys = document.createElement('span');
  headKeys.textContent = capital(tr('scShortcutHead'));
  head.append(headAction, headKeys);
  const list = document.createElement('ul');
  list.className = 'pp-list';
  list.tabIndex = 0;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-multiselectable', 'true');
  list.setAttribute('aria-label', tr('scActionHead'));
  const empty = offNote(n('prefsShortcutsNone'));
  empty.hidden = true;
  const status = document.createElement('p');
  status.className = 'dlg-text prefs-restart';
  status.setAttribute('role', 'status');

  const bottom = document.createElement('div');
  bottom.className = 'pp-bar';
  const importButton = button(tr('scImport'), 'btn');
  const exportButton = button(tr('scExport'), 'btn');
  const reset = button(tr('scResetDefault'), 'btn');
  const picker = document.createElement('input');
  picker.type = 'file';
  setAccept(picker, ['xml', 'text/xml'], true);
  picker.hidden = true;
  picker.setAttribute('aria-label', tr('scImport'));
  bottom.append(importButton, exportButton, reset, picker);

  panel.append(top, head, list, empty, status, bottom);

  let rows: ShortcutRow[] = [];
  let byCode = new Map<string, ShortcutRow>();
  let shown: ShortcutRow[] = [];
  const selected = new Set<string>();
  let anchor = -1;
  let active = -1;

  /** The shortcut an action has: the user's, or its own */
  const effective = (code: string): string => mine[code] ?? byCode.get(code)?.sequence ?? '';
  const set = (code: string, sequences: string): void => {
    if (sequences === (byCode.get(code)?.sequence ?? '')) delete mine[code];
    else mine[code] = sequences;
  };

  const buttons = () => {
    define.disabled = selected.size !== 1;
    clear.disabled = selected.size === 0;
    reset.disabled = selected.size === 0;
  };
  function render(): void {
    const query = search.value.trim().toLowerCase();
    // (ShortcutsModel's searchKey: the code, the title and the shortcut; ShortcutsList: an action without a title is not listed)
    shown = rows.filter((row) => row.title && `${row.code}${row.title}${effective(row.code)}`.toLowerCase().includes(query));
    list.replaceChildren();
    shown.forEach((row, index) => {
      const item = document.createElement('li');
      item.id = `pp-sc-${index}`;
      item.className = 'pp-row';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(selected.has(row.code)));
      item.dataset.index = String(index);
      const title = document.createElement('span');
      title.textContent = row.title;
      const keys = document.createElement('span');
      keys.className = 'pp-keys';
      // (a long shortcut breaks after a "+", never in the middle of a key's name)
      const parts = (shownShortcut(effective(row.code)) ?? '').split('+');
      parts.forEach((part, i) => {
        if (i < parts.length - 1) keys.append(`${part}+`, document.createElement('wbr'));
        else keys.append(part);
      });
      item.append(title, keys);
      list.append(item);
    });
    empty.hidden = shown.length > 0 || !rows.length;
    if (active >= shown.length) active = shown.length - 1;
    if (active >= 0) list.setAttribute('aria-activedescendant', `pp-sc-${active}`);
    else list.removeAttribute('aria-activedescendant');
    buttons();
  }
  const mark = (): void => {
    for (const item of list.children) item.setAttribute('aria-selected', String(selected.has(shown[Number((item as HTMLElement).dataset.index)].code)));
    if (active >= 0) {
      list.setAttribute('aria-activedescendant', `pp-sc-${active}`);
      document.getElementById(`pp-sc-${active}`)?.scrollIntoView({ block: 'nearest' });
    }
    buttons();
  };
  /** A click or a key on the item `index`: alone it is the only one chosen; with Ctrl it joins or leaves; with Shift
   *  it makes the range from the first one chosen */
  const choose = (index: number, shift: boolean, ctrl: boolean): void => {
    if (index < 0 || index >= shown.length) return;
    if (shift && anchor >= 0) {
      selected.clear();
      for (let i = Math.min(anchor, index); i <= Math.max(anchor, index); i++) selected.add(shown[i].code);
    } else if (ctrl) {
      const code = shown[index].code;
      if (!selected.delete(code)) selected.add(code);
      anchor = index;
    } else {
      selected.clear();
      selected.add(shown[index].code);
      anchor = index;
    }
    active = index;
    mark();
  };
  list.addEventListener('click', (event) => {
    const item = (event.target as HTMLElement).closest<HTMLElement>('.pp-row');
    if (item) choose(Number(item.dataset.index), event.shiftKey, event.ctrlKey || event.metaKey);
  });
  list.addEventListener('dblclick', (event) => {
    if ((event.target as HTMLElement).closest('.pp-row')) void defineSelected();
  });
  list.addEventListener('keydown', (event) => {
    const ctrl = event.ctrlKey || event.metaKey;
    const move = (to: number) => {
      event.preventDefault();
      to = Math.max(0, Math.min(shown.length - 1, to));
      if (event.shiftKey) choose(to, true, false);
      else {
        selected.clear();
        selected.add(shown[to]?.code ?? '');
        anchor = to;
        active = to;
        mark();
      }
    };
    if (!shown.length) return;
    if (event.key === 'ArrowDown') move((active < 0 ? -1 : active) + 1);
    else if (event.key === 'ArrowUp') move((active < 0 ? shown.length : active) - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(shown.length - 1);
    else if (event.key === 'Enter') {
      event.preventDefault();
      void defineSelected();
    } else if (event.key === ' ') {
      event.preventDefault();
      choose(active < 0 ? 0 : active, false, ctrl);
    } else if (ctrl && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      for (const row of shown) selected.add(row.code);
      mark();
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      clearSelected();
    }
  });

  /** ShortcutsModel::applySequenceToCurrentShortcut: the shortcut set, and the action that had the key loses its
   *  shortcuts (the desktop clears them all) */
  async function defineSelected(): Promise<void> {
    if (selected.size !== 1) return;
    const row = byCode.get([...selected][0]);
    if (!row) return;
    const { editShortcut } = await import('./shortcutDialog');
    const owner = (sequence: string, except: string) => {
      const other = rows.find((r) => r.code !== except && sequencesOf(effective(r.code)).includes(sequence));
      return other ? { code: other.code, title: other.title } : null;
    };
    const change = await editShortcut([{ code: row.code, title: row.title, sequence: effective(row.code) }], owner, define);
    if (!change) return;
    if (change.from) set(change.from.code, '');
    set(change.code, change.sequence);
    render();
  }
  function clearSelected(): void {
    for (const code of selected) set(code, '');
    render();
  }
  /** ShortcutsModel::resetToDefaultSelectedShortcuts: each one's own shortcut back, and the others that have the same
   *  sequences lose them */
  function resetSelected(): void {
    for (const code of selected) {
      const row = byCode.get(code);
      if (!row) continue;
      delete mine[code];
      const own = sequencesOf(row.sequence).join('; ');
      if (!own) continue;
      for (const other of rows) {
        if (other.code !== code && !selected.has(other.code) && sequencesOf(effective(other.code)).join('; ') === own) set(other.code, '');
      }
    }
    render();
  }
  define.addEventListener('click', () => void defineSelected());
  clear.addEventListener('click', clearSelected);
  reset.addEventListener('click', resetSelected);

  // Import and Export (ShortcutsModel::importShortcutsFromFile and exportShortcutsToFile): a shortcuts file in the
  // desktop's format. The import is the user's file now: what it does not name goes back to the action's own shortcut.
  importButton.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    void file.text().then((text) => {
      const found = parseShortcutsXml(text);
      const known = Object.entries(found).filter(([code]) => byCode.has(code));
      if (!known.length) {
        status.textContent = n('prefsShortcutsBadFile');
        return;
      }
      status.textContent = '';
      for (const code of Object.keys(mine)) delete mine[code];
      for (const [code, sequences] of known) set(code, sequences.join('; '));
      render();
    });
  });
  exportButton.addEventListener('click', () => {
    const entries = rows
      .filter((row) => effective(row.code) || mine[row.code] !== undefined)
      .map((row) => ({ code: row.code, sequences: sequencesOf(effective(row.code)) }));
    void import('./saving').then(async ({ download, pickFile, writeOrDownload }) => {
      const bytes = new TextEncoder().encode(shortcutsXml(entries));
      const picked = await pickFile('shortcuts.xml', [{ description: 'XML', mime: 'text/xml', suffix: 'xml' }], 'shortcuts');
      if (picked === 'cancel') return;
      if (picked === 'download') download('shortcuts.xml', bytes, 'text/xml');
      else await writeOrDownload(picked.handle, bytes, 'text/xml', true);
    });
  });

  buttons();
  void host.shortcutRows().then((loaded) => {
    if (!panel.isConnected || panel.dataset.page !== 'shortcuts') return;
    rows = [...loaded].sort(byTitle);
    byCode = new Map(rows.map((row) => [row.code, row]));
    render();
  });
}

// --- Folders

/** FoldersPreferencesModel::load's folders, in its order; the Plugins one is a folder of the computer here */
const FOLDERS = [
  { key: 'folderScores', plugins: false },
  { key: 'folderStyles', plugins: false },
  { key: 'folderInstruments', plugins: false },
  { key: 'folderTemplates', plugins: false },
  { key: 'folderPlugins', plugins: true },
  { key: 'folderSoundFonts', plugins: false },
  { key: 'folderMusicFonts', plugins: false },
] as const;

function buildFolders(panel: HTMLElement, draft: Draft): void {
  lead(panel, n('prefsFoldersLead'));
  const folders = section(tr('foldersSection'));
  for (const folder of FOLDERS) {
    const title = tr(folder.key);
    const row = document.createElement('div');
    row.className = 'prefs-combo';
    const label = document.createElement('span');
    label.textContent = title;
    label.id = id('title');
    const box = document.createElement('div');
    box.className = 'prefs-file prefs-picker';
    const path = document.createElement('input');
    path.type = 'text';
    path.readOnly = true;
    path.setAttribute('aria-labelledby', label.id);
    box.append(path);
    row.append(label, box);
    folders.append(row);
    if (!folder.plugins) {
      path.disabled = true;
      path.placeholder = n('prefsFolderOff');
      continue;
    }
    // The folder as kept, or as the dialog changed it (a handle chosen, or null for cleared)
    const name = () => (draft.pluginsFolder === undefined ? pluginsFolderName() : (draft.pluginsFolder?.name ?? ''));
    path.placeholder = canChooseFolder() ? n('prefsFolderNone') : n('prefsFolderNoPicker');
    const choose = button(n('prefsChoose'), 'btn');
    choose.title = tr('folderChoose').replace('%1', title);
    const clear = button(n('prefsClear'), 'btn');
    const hint = offNote(n('prefsFolderAsk'));
    const show = () => {
      path.value = name();
      path.title = path.value;
      clear.disabled = !name();
      hint.hidden = !name();
    };
    choose.disabled = !canChooseFolder();
    choose.addEventListener('click', () => {
      void chooseFolder().then((handle) => {
        if (!handle) return;
        draft.pluginsFolder = handle;
        show();
      });
    });
    clear.addEventListener('click', () => {
      draft.pluginsFolder = null;
      show();
      choose.focus();
    });
    box.append(choose, clear);
    show();
    folders.append(hint);
  }
  panel.append(folders);
}

// --- Advanced

/** The advanced settings the app has: what the desktop lists (every setting that can be edited by hand) is mostly the
 *  desktop's own (colors of its score view, its audio engine); here it is the palettes' scale. */
const SETTINGS = [{ key: 'paletteScale', title: 'paletteScale', ...PALETTE_SCALE_RANGE, step: 0.1, default: 1 }] as const;

function buildAdvanced(panel: HTMLElement, draft: Draft): void {
  lead(panel, n('prefsAdvancedLead'));
  const top = document.createElement('div');
  top.className = 'pp-bar';
  const reset = button(tr('advResetDefault'), 'btn');
  const search = searchField(tr('advSearch'), '', () => render());
  top.append(reset, search);
  const table = document.createElement('div');
  table.className = 'pp-table';
  const empty = offNote(n('prefsAdvancedNone'));
  panel.append(top, table, empty);

  const value = (): number => draft.paletteScale ?? paletteScaling();
  function render(): void {
    const query = search.value.trim().toLowerCase();
    const shown = SETTINGS.filter((setting) => tr(setting.title).toLowerCase().includes(query));
    table.replaceChildren();
    empty.hidden = shown.length > 0;
    const header = document.createElement('div');
    header.className = 'pp-head';
    header.setAttribute('aria-hidden', 'true');
    for (const text of [tr('advPreference'), tr('advValue')]) {
      const cell = document.createElement('span');
      cell.textContent = text;
      header.append(cell);
    }
    table.append(header);
    for (const setting of shown) {
      const row = document.createElement('label');
      row.className = 'pp-setting';
      const title = document.createElement('span');
      title.textContent = tr(setting.title);
      const input = document.createElement('input');
      input.type = 'number';
      input.inputMode = 'decimal';
      input.min = String(setting.min);
      input.max = String(setting.max);
      input.step = String(setting.step);
      input.value = String(value());
      // (a value out of range goes back to the nearest end when the field is left, as the desktop's control does)
      input.addEventListener('change', () => {
        const typed = Number(input.value);
        const kept = input.value !== '' && Number.isFinite(typed) ? Math.min(setting.max, Math.max(setting.min, Math.round(typed * 100) / 100)) : value();
        input.value = String(kept);
        draft.paletteScale = kept;
      });
      row.append(title, input);
      table.append(row);
    }
  }
  reset.addEventListener('click', () => {
    draft.paletteScale = SETTINGS[0].default;
    render();
  });
  render();
}
