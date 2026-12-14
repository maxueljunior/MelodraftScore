// Item L10q4: the keyboard shortcuts the user set (the desktop's shortcuts.xml), kept in the browser: a plugin's
// action's (Home > Plugins > Edit shortcut), and an app action's that gave a key up to one (Reassign shortcut). Item L10r
// (Preferences > Shortcuts) sets the others here too.
const STORE = 'leve.shortcuts';
/** The shortcuts the user set (the desktop's shortcuts.xml): by action code, its key sequences ("Ctrl+Alt+K", several
 *  joined by "; "), "" for none. An app action here lost its own shortcut to a plugin's (Reassign shortcut). */
export function userShortcuts(): Record<string, string> {
  try {
    const kept = JSON.parse(localStorage.getItem(STORE) ?? '{}') as unknown;
    return kept && typeof kept === 'object' && !Array.isArray(kept)
      ? Object.fromEntries(Object.entries(kept).filter((e): e is [string, string] => typeof e[1] === 'string'))
      : {};
  } catch {
    return {};
  }
}
export function setUserShortcut(code: string, sequences: string): void {
  const all = userShortcuts();
  all[code] = sequences;
  try {
    localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    // (storage full or blocked: for this visit only)
  }
}
export const sequencesOf = (text: string | undefined): string[] => (text ? text.split(/;\s*/).filter(Boolean) : []);
