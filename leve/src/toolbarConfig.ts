// The note input toolbar's configuration (item L9r7 of docs/LEVE.md): the buttons in their order, each shown or not,
// and the separator lines between them, as MuseScore Studio keeps it (ToolConfig, "noteInput" in the UI configuration;
// NotationUiActions::defaultNoteInputBarConfig is the start) and as NoteInputBarCustomiseModel changes it. Kept in this
// browser, and read by the toolbar (NoteInputBarModel::load) and by the "Customize toolbar" popup (customizeToolbar.ts).
import { NOTE_INPUT_BAR } from './actionData';

/** One entry: a button (`action` its code), or a separator line (`action` empty, always shown). */
export interface BarItem {
  action: string;
  show: boolean;
}

export const TOOLBAR_STORE = 'leve.toolbar.noteInput';

/** The start: every button the desktop has, the hidden ones too, in its order. */
export const defaultBar = (): BarItem[] => NOTE_INPUT_BAR.map(([action, show]) => ({ action, show }));

/** The configuration as kept; the defaults when nothing is kept or what is kept is not a layout of the same buttons
 *  (a button missing, repeated or unknown). */
export function loadBar(): BarItem[] {
  const defaults = defaultBar();
  try {
    const kept = JSON.parse(localStorage.getItem(TOOLBAR_STORE) ?? 'null') as unknown;
    if (!Array.isArray(kept)) return defaults;
    const items: BarItem[] = [];
    for (const entry of kept as { action?: unknown; show?: unknown }[]) {
      if (typeof entry?.action !== 'string' || typeof entry.show !== 'boolean') return defaults;
      items.push({ action: entry.action, show: entry.action ? entry.show : true });
    }
    const buttons = (list: BarItem[]) => list.map((item) => item.action).filter((action) => action).sort().join(' ');
    return buttons(items) === buttons(defaults) ? items : defaults;
  } catch {
    return defaults;
  }
}

/** Keeps the configuration; false when the browser would not keep it. */
export function saveBar(items: BarItem[]): boolean {
  try {
    localStorage.setItem(TOOLBAR_STORE, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

/** What the toolbar draws (NoteInputBarModel::load): the buttons shown, a 0 between sections. A separator line with no
 *  button after it, before it, or beside another, draws nothing. */
export function shownButtons(items: BarItem[]): (string | 0)[] {
  const out: (string | 0)[] = [];
  let section = false;
  for (const item of items) {
    if (!item.action) {
      section = out.length > 0;
    } else if (item.show) {
      if (section) out.push(0);
      section = false;
      out.push(item.action);
    }
  }
  return out;
}

const isButton = (items: BarItem[], row: number): boolean => !!items[row]?.action;

/** SelectableItemListModel: moving up needs a selection that does not start at the top; down, one that does not end at
 *  the bottom. */
export const canMoveUp = (rows: number[]): boolean => rows.length > 0 && Math.min(...rows) > 0;
export const canMoveDown = (rows: number[], count: number): boolean => rows.length > 0 && Math.max(...rows) < count - 1;

/** NoteInputBarCustomiseModel::updateRemovingAvailability: only separator lines can be removed. */
export const canRemove = (items: BarItem[], rows: number[]): boolean => rows.length > 0 && rows.every((row) => !isButton(items, row));

/** NoteInputBarCustomiseModel::updateAddSeparatorAvailability: one button selected, and a button before it. */
export const canAddSeparator = (items: BarItem[], rows: number[]): boolean =>
  rows.length === 1 && isButton(items, rows[0]) && rows[0] > 0 && isButton(items, rows[0] - 1);

/** The selected rows, each one place up or down (each takes the place of its neighbour that is not selected); the
 *  rows then selected. */
export function moveRows(items: BarItem[], rows: number[], direction: -1 | 1): { items: BarItem[]; rows: number[] } {
  const sorted = [...rows].sort((a, b) => a - b);
  if (direction === -1 ? !canMoveUp(sorted) : !canMoveDown(sorted, items.length)) return { items, rows: sorted };
  const next = [...items];
  for (const row of direction === -1 ? sorted : [...sorted].reverse()) {
    [next[row], next[row + direction]] = [next[row + direction], next[row]];
  }
  return { items: next, rows: sorted.map((row) => row + direction) };
}

/** A separator line put before the selected button. */
export function addSeparator(items: BarItem[], row: number): BarItem[] {
  const next = [...items];
  next.splice(row, 0, { action: '', show: true });
  return next;
}

/** The selected separator lines taken away. */
export const removeRows = (items: BarItem[], rows: number[]): BarItem[] => items.filter((_, row) => !rows.includes(row));
