// Item L10q: the plugins (Home > Plugins itself is pluginsPage.ts, downloaded when first shown). Home > Plugins (the desktop's PluginsPage.qml with Muse.Extensions' ExtensionsListPanel: the
// search, the category list, "Reload plugins", the lists "Enabled" and "Disabled", and a plugin's panel with its
// version, shortcut, "Edit shortcut" and Enable or Disable), and the Plugins menu's items (AppMenuModel::makePluginsItems:
// the enabled plugins by category). Which plugins are enabled is kept in the browser (the desktop's
// extensions/config.json); none is at first, as on the desktop. The plugins are the seven the app installs
// (pluginCatalog.ts) and, item L10q4, the user's (userPlugins.ts: installed from a file or a folder, kept in the
// browser; their list is kept here too, for the menu); a plugin's action runs in the engine's worker (pluginRuntime.ts)
// as the action "plugin-run". Item L10q4: each plugin action's keyboard shortcut (the desktop's shortcuts.xml) and the
// app's actions whose shortcut a plugin took, kept in the browser.
import { lang, t } from './i18n';
import type { MenuItem, MenuNode } from './menus';
import { PLUGINS, type Plugin as AppPlugin, type PluginAction } from './pluginCatalog';
import { PLUGIN_CATEGORIES, PLUGIN_TEXTS } from './pluginsData';
import { sequencesOf, setUserShortcut, userShortcuts } from './shortcutStore';

/** A plugin: one of the app's, or one the user installed (`removable`, ExtensionsLoader's isRemovable). */
export interface Plugin extends AppPlugin {
  /** Installed by the user (in the browser): Remove takes it away */
  removable?: true;
  /** A QML plugin (ExtPluginsLoader), not an extension with a manifest.json */
  legacy?: boolean;
  /** The file of each action (by its code), in the browser's plugin files (userPlugins.ts) */
  paths?: Record<string, string>;
  /** Its picture, in the browser's plugin files; none: the desktop's placeholder */
  thumb?: string;
  /** An extension's manifest.json, in the browser's plugin files (its folder is the extension's) */
  path?: string;
  /** Item L10r: found in the computer's folder of Preferences > Folders > Plugins (computerFolder.ts): read only, Remove
   *  does not take it away */
  computer?: true;
}
/** Item L10r: the setting of Preferences > Folders > Plugins: the name of the computer's folder, empty for none */
export const PLUGINS_FOLDER_STORE = 'leve.pluginsFolder';
export type { PluginAction };

export const word = (key: keyof typeof PLUGIN_TEXTS): string => PLUGIN_TEXTS[key][lang];
/** A category's title (ExtensionsProvider::knownCategories; another one is its code, as TranslatableString leaves it). */
export const categoryTitle = (code: string): string => PLUGIN_CATEGORIES[code]?.[lang] ?? code;

const USER = 'leve.userPlugins';
/** The user's plugins, as userPlugins.ts last read them from the browser's plugin files */
export function userPlugins(): Plugin[] {
  try {
    const kept = JSON.parse(localStorage.getItem(USER) ?? '[]') as unknown;
    return Array.isArray(kept) ? (kept as Plugin[]).filter((p) => p && typeof p.uri === 'string' && Array.isArray(p.actions)) : [];
  } catch {
    return [];
  }
}
export function keepUserPlugins(list: Plugin[]): void {
  try {
    localStorage.setItem(USER, JSON.stringify(list));
  } catch {
    // (storage full or blocked: listed for this visit only)
  }
}
/** Every plugin (ExtensionsProvider::manifestList): the app's, then the user's */
export const allPlugins = (): Plugin[] => [...PLUGINS, ...userPlugins()];

const STORE = 'leve.plugins';
/** The addresses of the enabled plugins (ExtensionsConfiguration's manifest configs: an action's exec point "manually"). */
export function enabledPlugins(): Set<string> {
  try {
    const kept = JSON.parse(localStorage.getItem(STORE) ?? '[]') as unknown;
    return new Set(Array.isArray(kept) ? kept.filter((uri): uri is string => typeof uri === 'string') : []);
  } catch {
    return new Set();
  }
}
export function setEnabled(uri: string, enabled: boolean): void {
  const all = enabledPlugins();
  if (enabled) all.add(uri);
  else all.delete(uri);
  try {
    // (in the plugins' order; one no longer installed keeps its place at the end, as config.json keeps its config)
    const known = allPlugins().map((p) => p.uri);
    localStorage.setItem(STORE, JSON.stringify([...known.filter((u) => all.has(u)), ...[...all].filter((u) => !known.includes(u))]));
  } catch {
    // (storage full or blocked: enabled for this visit only)
  }
}

// --- Item L10q4: the shortcuts

/** A plugin action's code (extensions' makeActionCode: the address with the scheme "action", and ?action=<code>) */
export const pluginActionCode = (uri: string, code: string): string => `${uri.replace(/^[a-z]+:/, 'action:')}?action=${code}`;

export { sequencesOf, setUserShortcut, userShortcuts };
/** The shortcut of a plugin's action ("" for none) */
export const pluginShortcut = (uri: string, code: string): string => sequencesOf(userShortcuts()[pluginActionCode(uri, code)]).join('; ');
/** The plugin action a key sequence runs, if any */
export function pluginForShortcut(sequence: string): { plugin: Plugin; action: PluginAction } | null {
  const shortcuts = userShortcuts();
  for (const plugin of allPlugins()) {
    for (const action of plugin.actions) {
      if (sequencesOf(shortcuts[pluginActionCode(plugin.uri, action.code)]).includes(sequence)) return { plugin, action };
    }
  }
  return null;
}
/** A plugin action's title in the shortcuts (ExtensionsUiActions: "Run plugin %1", "Run plugin %1: %2") */
export const runTitle = (plugin: Plugin, action: PluginAction): string =>
  action.title ? word('runPluginAction').replace('%1', plugin.title).replace('%2', action.title) : word('runPlugin').replace('%1', plugin.title);

/** What the plugins need from the app. */
export interface PluginsHost {
  /** Runs a plugin's action (the action "plugin-run" on the score shown). */
  run(plugin: Plugin, action: PluginAction): void;
  /** Whether an action can run now (a score is shown), and why not. */
  canRun(): boolean;
  why(): string;
}

/** Whether the app runs this action yet (a script it has, pluginScripts.ts; item L10q3: a "form" one with its window,
 *  pluginWindows.ts; item L10q4: a user's plugin without a window). */
export const runnable = (action: PluginAction): boolean => !!action.runs;

function actionItem(host: PluginsHost, plugin: Plugin, action: PluginAction, title: string): MenuItem {
  const ready = runnable(action);
  const enabled = ready && host.canRun();
  return {
    // (the plugins' own titles are plain texts: an "&" in one is not a keyboard letter)
    label: title.replace(/&/g, '&&'),
    shortcut: pluginShortcut(plugin.uri, action.code) || undefined,
    disabled: !enabled,
    hint: ready ? host.why() : t('notYet'),
    run: () => host.run(plugin, action),
  };
}

/** The order the desktop loads the plugins in (ExtensionsProvider::reloadExtensions: the extensions, the app's then the
 *  user's, then the QML plugins, the app's then the user's, each by folder) */
const loadOrder = (p: Plugin): number => (p.uri.includes('://extensions/v1/') ? 2 : 0) + (p.removable ? 1 : 0);

/** The Plugins menu's items after "Manage plugins…" (AppMenuModel::makePluginsMenuSubitems and makePluginsItems): a
 *  separator, then a submenu for each category of the enabled plugins, sorted by title, then the plugins without one. A
 *  category keeps its plugins in the order the desktop loads them (item L10q5: Retrograde before Note Names). A plugin
 *  with more than one action is a submenu of its actions. None when no plugin is enabled. */
export function pluginMenuItems(host: PluginsHost): MenuNode[] {
  const enabled = enabledPlugins();
  const byCategory = new Map<string, MenuItem[]>();
  const without: MenuItem[] = [];
  for (const plugin of allPlugins().sort((a, b) => loadOrder(a) - loadOrder(b) || a.loaded - b.loaded)) {
    if (!enabled.has(plugin.uri)) continue;
    const item: MenuItem =
      plugin.actions.length === 1
        ? actionItem(host, plugin, plugin.actions[0], plugin.actions[0].title || plugin.title)
        : { label: plugin.title.replace(/&/g, '&&'), sub: () => plugin.actions.map((a) => actionItem(host, plugin, a, a.title)) };
    if (plugin.category) {
      if (!byCategory.has(plugin.category)) byCategory.set(plugin.category, []);
      byCategory.get(plugin.category)!.push(item);
    } else without.push(item);
  }
  const byTitle = (a: MenuItem, b: MenuItem): number => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0);
  const categories = [...byCategory].map(([code, items]): MenuItem => ({ label: categoryTitle(code).replace(/&/g, '&&'), sub: () => items }));
  const items: MenuNode[] = [...categories.sort(byTitle), ...without.sort(byTitle)];
  return items.length ? ['sep', ...items] : [];
}
