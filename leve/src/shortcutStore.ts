// Item L10q4: the keyboard shortcuts the user set (the desktop's shortcuts.xml), kept in the browser: a plugin's
// action's (Home > Plugins > Edit shortcut), and an app action's that gave a key up to one (Reassign shortcut). Item L10r
// (Preferences > Shortcuts) sets the others here too, and "Reset preferences" removes them all.
export const SHORTCUTS_STORE = 'leve.shortcuts';
const STORE = SHORTCUTS_STORE;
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
/** Item L10r: Preferences > Shortcuts' OK keeps the whole list (ShortcutsRegister::setShortcuts); false when the browser
 *  would not keep it */
export function replaceUserShortcuts(all: Record<string, string>): boolean {
  try {
    localStorage.setItem(STORE, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}
/** An action in Preferences > Shortcuts' list: its code, its title and the shortcut it has by default ("; " between two) */
export interface ShortcutRow {
  code: string;
  title: string;
  sequence: string;
}
export const sequencesOf = (text: string | undefined): string[] => (text ? text.split(/;\s*/).filter(Boolean) : []);

const xmlEscape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const xmlUnescape = (text: string): string =>
  text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** The shortcuts file as the desktop writes it (ShortcutsRegister::writeToFile: <Shortcuts>, an <SC> for each action
 *  with its <key> and a <seq> for each key sequence), item L10r */
export function shortcutsXml(entries: { code: string; sequences: string[] }[]): string {
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<Shortcuts>'];
  for (const { code, sequences } of entries) {
    lines.push('  <SC>', `    <key>${xmlEscape(code)}</key>`);
    for (const sequence of sequences) lines.push(`    <seq>${xmlEscape(sequence)}</seq>`);
    lines.push('  </SC>');
  }
  lines.push('</Shortcuts>', '');
  return lines.join('\n');
}

/** A shortcuts file's actions and their key sequences (ShortcutsRegister::readShortcut: the <key>, each <seq>; the
 *  other tags are skipped); the actions given twice keep the last */
export function parseShortcutsXml(text: string): Record<string, string[]> {
  const found: Record<string, string[]> = {};
  for (const block of text.matchAll(/<SC>([\s\S]*?)<\/SC>/g)) {
    const key = /<key>([\s\S]*?)<\/key>/.exec(block[1])?.[1];
    if (!key?.trim()) continue;
    found[xmlUnescape(key.trim())] = [...block[1].matchAll(/<seq>([\s\S]*?)<\/seq>/g)].map((m) => xmlUnescape(m[1].trim())).filter(Boolean);
  }
  return found;
}
