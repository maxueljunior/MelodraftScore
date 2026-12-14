// Item L10q: the plugins (Home > Plugins itself is pluginsPage.ts, downloaded when first shown). Home > Plugins (the desktop's PluginsPage.qml with Muse.Extensions' ExtensionsListPanel: the
// search, the category list, "Reload plugins", the lists "Enabled" and "Disabled", and a plugin's panel with its
// version, shortcut, "Edit shortcut" and Enable or Disable), and the Plugins menu's items (AppMenuModel::makePluginsItems:
// the enabled plugins by category). Which plugins are enabled is kept in the browser (the desktop's
// extensions/config.json); none is at first, as on the desktop. The plugins are the seven the app installs
// (pluginCatalog.ts); a plugin's action runs in the engine's worker (pluginRuntime.ts) as the action "plugin-run".
import { lang, t } from './i18n';
import type { MenuItem, MenuNode } from './menus';
import { PLUGINS, type Plugin, type PluginAction } from './pluginCatalog';
import { PLUGIN_CATEGORIES, PLUGIN_TEXTS } from './pluginsData';

export type { Plugin, PluginAction };

export const word = (key: keyof typeof PLUGIN_TEXTS): string => PLUGIN_TEXTS[key][lang];
/** A category's title (ExtensionsProvider::knownCategories; another one is its code, as TranslatableString leaves it). */
export const categoryTitle = (code: string): string => PLUGIN_CATEGORIES[code]?.[lang] ?? code;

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
    localStorage.setItem(STORE, JSON.stringify(PLUGINS.map((p) => p.uri).filter((u) => all.has(u))));
  } catch {
    // (storage full or blocked: enabled for this visit only)
  }
}

/** What the plugins need from the app. */
export interface PluginsHost {
  /** Runs a plugin's action (the action "plugin-run" on the score shown). */
  run(plugin: Plugin, action: PluginAction): void;
  /** Whether an action can run now (a score is shown), and why not. */
  canRun(): boolean;
  why(): string;
}

/** Whether the app runs this action yet (a script it has, pluginScripts.ts; item L10q3: a "form" one with its window,
 *  pluginWindows.ts; item L10q6: Lilypond Lyrics, whose window stays open; Tuning and temperaments waits for item L10q7). */
export const runnable = (action: PluginAction): boolean => !!action.runs;

function actionItem(host: PluginsHost, plugin: Plugin, action: PluginAction, title: string): MenuItem {
  const ready = runnable(action);
  const enabled = ready && host.canRun();
  return {
    // (the plugins' own titles are plain texts: an "&" in one is not a keyboard letter)
    label: title.replace(/&/g, '&&'),
    disabled: !enabled,
    hint: ready ? host.why() : t('notYet'),
    run: () => host.run(plugin, action),
  };
}

/** The Plugins menu's items after "Manage plugins…" (AppMenuModel::makePluginsMenuSubitems and makePluginsItems): a
 *  separator, then a submenu for each category of the enabled plugins, sorted by title, then the plugins without one. A
 *  category keeps its plugins in the order the desktop loads them (item L10q5: Retrograde before Note Names). A plugin
 *  with more than one action is a submenu of its actions. None when no plugin is enabled. */
export function pluginMenuItems(host: PluginsHost): MenuNode[] {
  const enabled = enabledPlugins();
  const byCategory = new Map<string, MenuItem[]>();
  const without: MenuItem[] = [];
  for (const plugin of [...PLUGINS].sort((a, b) => a.loaded - b.loaded)) {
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
