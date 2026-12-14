// Item L10q: Home > Plugins (the desktop's PluginsPage.qml with Muse.Extensions' ExtensionsListPanel), downloaded when
// first shown: the search, the category list, "Reload plugins", the lists "Enabled" and "Disabled", and a plugin's panel
// (EnablePanel.qml) with its description, version and shortcut, "Edit shortcut" and Enable or Disable.
import './plugins.css';
import { t } from './i18n';
import { PLUGINS, type Plugin } from './pluginCatalog';
import { PLUGIN_CATEGORIES } from './pluginsData';
import { categoryTitle, enabledPlugins, setEnabled, word } from './plugins';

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
export function showPluginsPage(root: HTMLElement): void {
  page ??= new PluginsPage(root);
  page.render();
}

class PluginsPage {
  private readonly search: HTMLInputElement;
  private readonly category: HTMLSelectElement;
  private readonly lists: { enabled: HTMLElement; disabled: HTMLElement };
  private readonly empty: HTMLParagraphElement;
  private readonly panel: HTMLElement;
  private readonly panelTitle: HTMLHeadingElement;
  private readonly panelText: HTMLParagraphElement;
  private readonly panelInfo: HTMLElement;
  private readonly toggle: HTMLButtonElement;
  private selected: Plugin | null = null;
  /** The card that opened the panel, which gets the focus back when it closes. */
  private opener: HTMLButtonElement | null = null;

  private readonly root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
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
    // ExtensionsProvider::reloadExtensions: the list read again (here: the plugins kept enabled, which another tab may
    // have changed)
    reload.addEventListener('click', () => this.render());
    head.append(searchBox, categoryBox, reload);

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

    // The plugin's panel (EnablePanel.qml): its name, description, version and shortcut, Edit shortcut, Enable/Disable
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
    // Preferences > Shortcuts, where a plugin's shortcut is set, is item L10r's
    shortcut.setAttribute('aria-disabled', 'true');
    shortcut.title = t('notYet');
    this.toggle = el('button', 'btn primary');
    this.toggle.type = 'button';
    this.toggle.addEventListener('click', () => {
      if (!this.selected) return;
      // Enable and Disable close the panel (EnablePanel's main button), the plugin moved to its list
      setEnabled(this.selected.uri, !enabledPlugins().has(this.selected.uri));
      this.render();
      this.closePanel();
    });
    buttons.append(shortcut, this.toggle);
    this.panel.append(panelHead, this.panelText, this.panelInfo, buttons);
    this.panel.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        this.closePanel();
      }
    });

    root.append(head, enabledSection, disabledSection, this.empty, this.panel);
  }

  /** The lists as the search and the category filter them (ExtensionsListView's FilterValues: the name containing the
   *  search, any case, and the category). */
  render(): void {
    const query = this.search.value.trim().toLowerCase();
    const category = this.category.value;
    const enabled = enabledPlugins();
    const shown = PLUGINS.filter((p) => p.title.toLowerCase().includes(query) && (category === ALL || p.category === category));
    for (const key of ['enabled', 'disabled'] as const) {
      const plugins = shown.filter((p) => enabled.has(p.uri) === (key === 'enabled'));
      const section = this.lists[key];
      section.hidden = plugins.length === 0;
      section.querySelector('ul')!.replaceChildren(...plugins.map((p) => this.card(p)));
    }
    this.empty.hidden = shown.length > 0;
    // (only a search leaves no plugin: each category of the list has some)
    this.empty.textContent = t('pluginsNoMatch', this.search.value.trim());
  }

  private card(plugin: Plugin): HTMLLIElement {
    const li = el('li');
    const button = el('button', 'plug');
    button.type = 'button';
    button.setAttribute('aria-controls', 'plug-panel');
    button.setAttribute('aria-expanded', String(this.selected?.uri === plugin.uri));
    const img = el('img');
    img.src = new URL(`./plugins/${plugin.picture}.webp`, import.meta.url).href;
    img.alt = '';
    img.width = 256;
    img.height = 144;
    img.decoding = 'async';
    button.append(img, el('span', 'plug-name', plugin.title));
    button.addEventListener('click', () => this.openPanel(plugin, button));
    li.append(button);
    return li;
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
      // (no plugin has a shortcut until Preferences > Shortcuts sets one, item L10r)
      [word('shortcut'), word('notDefined')],
    ];
    this.panelInfo.replaceChildren(
      ...info.map(([name, value]) => {
        const row = el('div');
        row.append(el('dt', '', name.trim()), el('dd', '', value));
        return row;
      }),
    );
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
    const again = [...this.root.querySelectorAll<HTMLButtonElement>('.plug')].find((c) => c === this.opener && c.isConnected);
    const card = again ?? [...this.root.querySelectorAll<HTMLButtonElement>('.plug')].find((c) => c.querySelector('.plug-name')?.textContent === PLUGINS.find((p) => p.uri === uri)?.title);
    this.opener = null;
    (card ?? this.search).focus({ preventScroll: false });
  }
}
