// Item L10q: Home > Plugins (the desktop's PluginsPage.qml with Muse.Extensions' ExtensionsListPanel), downloaded when
// first shown: the search, the category list, "Reload plugins", the lists "Enabled" and "Disabled", and a plugin's panel
// (EnablePanel.qml) with its description, version and shortcut, "Edit shortcut" and Enable or Disable. Item L10q4: the
// user's plugins (userPlugins.ts) in the same lists, installed from a file or a folder (the page's own buttons: a page
// has no Plugins folder to copy them into), with Remove in their panel; "Edit shortcut" opens the shortcut's dialog
// (shortcutDialog.ts) for the plugin's action.
import './plugins.css';
import { ask } from './dialog';
import { t } from './i18n';
import { PLUGIN_CATEGORIES } from './pluginsData';
import {
  allPlugins,
  categoryTitle,
  enabledPlugins,
  pluginActionCode,
  pluginShortcut,
  runTitle,
  sequencesOf,
  setEnabled,
  setUserShortcut,
  userShortcuts,
  word,
  type Plugin,
} from './plugins';
import type { GivenFile, InstallUi } from './userPlugins';

/** What the page needs from the app: who has a key sequence among the app's actions (the shortcuts' conflicts), and
 *  the app's action that gives it up (Reassign shortcut) */
export interface PluginsPageHost {
  appShortcutOwner(sequence: string): { code: string; title: string } | null;
  releaseAppShortcut(code: string, sequence: string): void;
}

const SVG = 'http://www.w3.org/2000/svg';
function icon(name: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}

const ALL = '';
let page: PluginsPage | null = null;

/** Shows Home > Plugins in `root` (its first time builds it). */
export function showPluginsPage(root: HTMLElement, host: PluginsPageHost): void {
  page ??= new PluginsPage(root, host);
  page.render();
  // (the user's plugins as their files are now: ExtensionsProvider reads them at the start)
  void page.reload();
}

/** The installer's texts and questions (the desktop's IInteractive) */
const installUi = (): InstallUi => ({
  error: async (title, text) => void (await ask(title, text, [{ label: t('ok'), value: 'ok', primary: true }])),
  info: async (title) => void (await ask(title, '', [{ label: t('ok'), value: 'ok', primary: true }])),
  question: async (title, text) =>
    (await ask(title, text, [
      { label: t('cancel'), value: 'cancel' },
      { label: t('ok'), value: 'ok', primary: true },
    ])) === 'ok',
  texts: {
    installFailed: word('installFailed'),
    noManifest: word('noManifest'),
    alreadyInstalled: word('alreadyInstalled'),
    cannotUpdate: word('cannotUpdate'),
    cannotUninstall: word('cannotUninstall'),
    updateExtension: word('updateExtension'),
    anotherVersion: word('anotherVersion'),
  },
});

/** Installs files (from the page's buttons, or a .mext or .qml dropped on the window), and says what was installed */
export async function installGiven(given: GivenFile[]): Promise<string[]> {
  if (!given.length) return [];
  const { installPlugins } = await import('./userPlugins');
  const titles = await installPlugins(given, installUi());
  page?.render();
  page?.say(titles.length ? t('pluginsInstalled', titles.join(', ')) : t('pluginsNoneFound'));
  return titles;
}

class PluginsPage {
  private readonly search: HTMLInputElement;
  private readonly category: HTMLSelectElement;
  private readonly lists: { enabled: HTMLElement; disabled: HTMLElement };
  private readonly empty: HTMLParagraphElement;
  private readonly note: HTMLParagraphElement;
  private readonly panel: HTMLElement;
  private readonly panelTitle: HTMLHeadingElement;
  private readonly panelText: HTMLParagraphElement;
  private readonly panelInfo: HTMLElement;
  private readonly toggle: HTMLButtonElement;
  private readonly remove: HTMLButtonElement;
  private selected: Plugin | null = null;
  /** The card that opened the panel, which gets the focus back when it closes. */
  private opener: HTMLButtonElement | null = null;

  private readonly root: HTMLElement;
  private readonly host: PluginsPageHost;

  constructor(root: HTMLElement, host: PluginsPageHost) {
    this.root = root;
    this.host = host;
    const head = el('div', 'hd plug-hd');
    const title = root.querySelector('h1');
    if (title) head.append(title);

    const searchBox = el('label', 'search');
    this.search = el('input');
    this.search.type = 'search';
    this.search.placeholder = t('search');
    this.search.setAttribute('aria-label', word('search'));
    searchBox.append(icon('search'), this.search);
    // PluginsPage.qml: a search shows every category again
    this.search.addEventListener('input', () => {
      this.category.value = ALL;
      this.render();
    });

    const categoryBox = el('label', 'plug-cat');
    const categoryName = el('span', 'plug-cat-l', word('category').replace(/\s*[:：]$/, ''));
    this.category = el('select');
    // The category list (initModel): "All", then the known categories in their order
    for (const [value, text] of [[ALL, word('all')], ...Object.keys(PLUGIN_CATEGORIES).map((code) => [code, categoryTitle(code)])]) {
      const option = el('option', '', text);
      option.value = value;
      this.category.append(option);
    }
    this.category.addEventListener('change', () => this.render());
    categoryBox.append(categoryName, this.category);

    const reload = el('button', 'btn');
    reload.type = 'button';
    reload.append(icon('reload'), el('span', '', word('reload')));
    // ExtensionsProvider::reloadExtensions: the user's plugins read again from their files, and the plugins kept
    // enabled (which another tab may have changed)
    reload.addEventListener('click', () => void this.reload());

    // Item L10q4: install from a file (a .qml, a .mext, or the files of a plugin together) or from a folder
    const fileInput = el('input');
    fileInput.type = 'file';
    fileInput.multiple = true;
    fileInput.hidden = true;
    fileInput.accept = '.qml,.mext,.js,.json,.png,.jpg,.jpeg,.svg';
    const folderInput = el('input');
    folderInput.type = 'file';
    folderInput.hidden = true;
    folderInput.setAttribute('webkitdirectory', '');
    const take = (input: HTMLInputElement) => {
      const given = [...(input.files ?? [])].map((file) => ({ path: file.webkitRelativePath || file.name, file }));
      input.value = '';
      void installGiven(given);
    };
    fileInput.addEventListener('change', () => take(fileInput));
    folderInput.addEventListener('change', () => take(folderInput));
    const installFile = el('button', 'btn');
    installFile.type = 'button';
    installFile.append(icon('plus'), el('span', '', t('pluginsInstallFile')));
    installFile.addEventListener('click', () => fileInput.click());
    const installFolder = el('button', 'btn');
    installFolder.type = 'button';
    installFolder.append(el('span', '', t('pluginsInstallFolder')));
    installFolder.addEventListener('click', () => folderInput.click());
    // (a browser without a folder picker, as on the iPhone: files only)
    installFolder.hidden = !('webkitdirectory' in folderInput) || /iPhone|iPad|iPod/.test(navigator.userAgent);
    head.append(searchBox, categoryBox, reload, installFile, installFolder, fileInput, folderInput);

    this.note = el('p', 'plug-note');
    this.note.setAttribute('role', 'status');

    const section = (key: 'enabled' | 'disabled'): HTMLElement => {
      const s = el('section', 'plug-sec');
      const h = el('h2', 'plug-h', word(key));
      h.id = `plug-${key}`;
      s.setAttribute('aria-labelledby', h.id);
      const list = el('ul', 'plug-grid');
      s.append(h, list);
      return s;
    };
    const enabledSection = section('enabled');
    const disabledSection = section('disabled');
    this.lists = { enabled: enabledSection, disabled: disabledSection };
    this.empty = el('p', 'none');
    this.empty.hidden = true;

    // The plugin's panel (EnablePanel.qml): its name, description, version and shortcut, Edit shortcut, Remove (a user's
    // plugin), Enable/Disable
    this.panel = el('section', 'plug-panel');
    this.panel.id = 'plug-panel';
    this.panel.hidden = true;
    this.panel.setAttribute('aria-labelledby', 'plug-panel-title');
    const panelHead = el('div', 'plug-panel-hd');
    this.panelTitle = el('h2');
    this.panelTitle.id = 'plug-panel-title';
    const close = el('button', 'b ic');
    close.type = 'button';
    close.setAttribute('aria-label', t('close'));
    close.title = t('close');
    close.append(icon('close'));
    close.addEventListener('click', () => this.closePanel());
    panelHead.append(this.panelTitle, close);
    this.panelText = el('p', 'plug-desc');
    this.panelInfo = el('dl', 'plug-info');
    const buttons = el('div', 'plug-btns');
    const shortcut = el('button', 'btn', word('editShortcut'));
    shortcut.type = 'button';
    // ExtensionsListModel::editShortcut, after the panel closes (on the desktop, Preferences > Shortcuts with the plugin
    // searched, item L10r)
    shortcut.addEventListener('click', () => {
      const plugin = this.selected;
      const card = this.opener;
      if (!plugin) return;
      this.closePanel();
      void this.editShortcut(plugin, card);
    });
    this.remove = el('button', 'btn', word('remove'));
    this.remove.type = 'button';
    // ExtensionsListModel::removeExtension: at once, the panel closed
    this.remove.addEventListener('click', () => {
      const plugin = this.selected;
      if (!plugin) return;
      this.selected = null;
      this.panel.hidden = true;
      void import('./userPlugins').then(async ({ removeUserPlugin }) => {
        await removeUserPlugin(plugin);
        this.render();
        this.search.focus();
      });
    });
    this.toggle = el('button', 'btn primary');
    this.toggle.type = 'button';
    this.toggle.addEventListener('click', () => {
      if (!this.selected) return;
      // Enable and Disable close the panel (EnablePanel's main button), the plugin moved to its list
      setEnabled(this.selected.uri, !enabledPlugins().has(this.selected.uri));
      this.render();
      this.closePanel();
    });
    const right = el('div', 'plug-btns-r');
    right.append(this.remove, this.toggle);
    buttons.append(shortcut, right);
    this.panel.append(panelHead, this.panelText, this.panelInfo, buttons);
    this.panel.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        this.closePanel();
      }
    });

    root.append(head, this.note, enabledSection, disabledSection, this.empty, this.panel);
  }

  /** Says what an install did, under the head */
  say(text: string): void {
    this.note.textContent = text;
  }

  async reload(): Promise<void> {
    const { reloadUserPlugins } = await import('./userPlugins');
    await reloadUserPlugins();
    this.render();
  }

  /** The lists as the search and the category filter them (ExtensionsListView's FilterValues: the name containing the
   *  search, any case, and the category); sorted by title, as ExtensionsListModel::load. */
  render(): void {
    const query = this.search.value.trim().toLowerCase();
    const category = this.category.value;
    const enabled = enabledPlugins();
    const all = allPlugins().sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
    const shown = all.filter((p) => p.title.toLowerCase().includes(query) && (category === ALL || p.category === category));
    for (const key of ['enabled', 'disabled'] as const) {
      const plugins = shown.filter((p) => enabled.has(p.uri) === (key === 'enabled'));
      const section = this.lists[key];
      section.hidden = plugins.length === 0;
      section.querySelector('ul')!.replaceChildren(...plugins.map((p) => this.card(p)));
    }
    this.empty.hidden = shown.length > 0;
    this.empty.textContent = query ? t('pluginsNoMatch', this.search.value.trim()) : '';
  }

  private card(plugin: Plugin): HTMLLIElement {
    const li = el('li');
    const button = el('button', 'plug');
    button.type = 'button';
    button.setAttribute('aria-controls', 'plug-panel');
    button.setAttribute('aria-expanded', String(this.selected?.uri === plugin.uri));
    const img = el('img');
    // (a user's plugin: its own picture, or the desktop's placeholder)
    const placeholder = new URL('./plugins/placeholder.webp', import.meta.url).href;
    img.src = plugin.removable ? placeholder : new URL(`./plugins/${plugin.picture}.webp`, import.meta.url).href;
    if (plugin.thumb) {
      void import('./userPlugins').then(({ userPicture }) => userPicture(plugin)).then((url) => {
        if (url) img.src = url;
      });
    }
    img.alt = '';
    img.width = 256;
    img.height = 144;
    img.decoding = 'async';
    button.append(img, el('span', 'plug-name', plugin.title));
    button.addEventListener('click', () => this.openPanel(plugin, button));
    li.append(button);
    return li;
  }

  /** The shortcuts of a plugin's actions, as the panel shows them ("Not defined" without one) */
  private shortcutsOf(plugin: Plugin): string {
    return plugin.actions.map((a) => pluginShortcut(plugin.uri, a.code)).filter(Boolean).join('; ') || word('notDefined');
  }

  private openPanel(plugin: Plugin, opener: HTMLButtonElement): void {
    this.selected = plugin;
    this.opener = opener;
    for (const card of this.root.querySelectorAll('.plug')) card.setAttribute('aria-expanded', String(card === opener));
    this.panelTitle.textContent = plugin.title;
    this.panelText.textContent = plugin.description;
    this.panelText.hidden = !plugin.description;
    const info: [string, string][] = [
      [word('version'), plugin.version || word('notSpecified')],
      [word('shortcut'), this.shortcutsOf(plugin)],
    ];
    this.panelInfo.replaceChildren(
      ...info.map(([name, value]) => {
        const row = el('div');
        row.append(el('dt', '', name.trim()), el('dd', '', value));
        return row;
      }),
    );
    this.remove.hidden = !plugin.removable;
    this.toggle.textContent = word(enabledPlugins().has(plugin.uri) ? 'disable' : 'enable');
    this.panel.hidden = false;
    this.toggle.focus({ preventScroll: true });
    this.panel.scrollIntoView({ block: 'nearest' });
  }

  private closePanel(): void {
    if (this.panel.hidden) return;
    this.panel.hidden = true;
    const uri = this.selected?.uri;
    this.selected = null;
    for (const card of this.root.querySelectorAll('.plug')) card.setAttribute('aria-expanded', 'false');
    // The focus goes back to the plugin's card (in its new list after Enable or Disable)
    (this.cardOf(uri) ?? this.search).focus({ preventScroll: false });
    this.opener = null;
  }

  private cardOf(uri: string | undefined): HTMLButtonElement | null {
    const cards = [...this.root.querySelectorAll<HTMLButtonElement>('.plug')];
    const title = allPlugins().find((p) => p.uri === uri)?.title;
    return cards.find((c) => c === this.opener && c.isConnected) ?? cards.find((c) => c.querySelector('.plug-name')?.textContent === title) ?? null;
  }

  /** Item L10q4: the shortcut's dialog for the plugin's action (or one of its actions); a key another action has is
   *  given up by it when the user says OK to "Reassign shortcut" */
  private async editShortcut(plugin: Plugin, card: HTMLButtonElement | null): Promise<void> {
    const { editShortcut } = await import('./shortcutDialog');
    const targets = plugin.actions.map((a) => ({ code: pluginActionCode(plugin.uri, a.code), title: runTitle(plugin, a), sequence: pluginShortcut(plugin.uri, a.code) }));
    const owner = (sequence: string, except: string) => {
      const shortcuts = userShortcuts();
      for (const other of allPlugins()) {
        for (const a of other.actions) {
          const code = pluginActionCode(other.uri, a.code);
          if (code !== except && sequencesOf(shortcuts[code]).includes(sequence)) return { code, title: runTitle(other, a) };
        }
      }
      return this.host.appShortcutOwner(sequence);
    };
    const change = await editShortcut(targets, owner, card?.isConnected ? card : this.search);
    if (!change) return;
    if (change.from) {
      if (change.from.code.startsWith('action://extensions/')) {
        setUserShortcut(change.from.code, sequencesOf(userShortcuts()[change.from.code]).filter((s) => s !== change.sequence).join('; '));
      } else this.host.releaseAppShortcut(change.from.code, change.sequence);
    }
    setUserShortcut(change.code, change.sequence);
    this.render();
    // (the card again, as the dialog leaves it)
    this.cardOf(plugin.uri)?.focus();
  }
}
