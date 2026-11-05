/**
 * List search used by the score library and shortcuts list: SortFilterProxyModel's
 * CompareType::Contains, a case-insensitive substring test on one field
 * (MuseScore Studio v4.7.6, src/framework/uicomponents/.../sortfilterproxymodel.cpp).
 */
export function matchesContains(value: string, query: string): boolean {
  return value.toLowerCase().includes(query.toLowerCase());
}

export function filterContains<T>(items: readonly T[], query: string, key: (item: T) => string): T[] {
  return items.filter((item) => matchesContains(key(item), query));
}

export interface ShortcutEntry {
  code: string;
  title: string;
  description: string;
  sequence: string;
}

/** ShortcutsModel's RoleSearchKey: action code + title + description + key sequence. */
export function shortcutSearchKey(shortcut: ShortcutEntry): string {
  return shortcut.code + shortcut.title + shortcut.description + shortcut.sequence;
}
