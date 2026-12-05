// The note input toolbar's configuration (leve/src/toolbarConfig.ts, item L9r7 of docs/LEVE.md): the default is
// NotationUiActions::defaultNoteInputBarConfig, and the operations are NoteInputBarCustomiseModel's.
import { beforeEach, describe, expect, it } from 'vitest';
import {
  TOOLBAR_STORE,
  addSeparator,
  canAddSeparator,
  canMoveDown,
  canMoveUp,
  canRemove,
  defaultBar,
  loadBar,
  moveRows,
  removeRows,
  saveBar,
  shownButtons,
} from '../../leve/src/toolbarConfig';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  } as unknown as Storage;
});

const codes = (items: { action: string }[]) => items.map((item) => item.action || '-').join(' ');

describe('the default toolbar', () => {
  it('has the 51 entries of the desktop, the hidden buttons too', () => {
    const items = defaultBar();
    expect(items).toHaveLength(51);
    expect(items.filter((item) => item.action).length).toBe(44);
    expect(items.find((item) => item.action === 'note-input-rhythm')?.show).toBe(false);
    expect(items.find((item) => item.action === 'pad-note-1024')?.show).toBe(false);
    expect(items.find((item) => item.action === 'lv')?.show).toBe(false);
    expect(items.find((item) => item.action === 'cross-staff-beaming')?.show).toBe(false);
    expect(items.find((item) => item.action === 'voice-3')?.show).toBe(false);
    expect(items.find((item) => item.action === 'pad-note-4')?.show).toBe(true);
  });

  it('draws the shown buttons, a 0 between the sections', () => {
    const bar = shownButtons(defaultBar());
    expect(bar.slice(0, 5)).toEqual(['note-input-by-note-name', 'note-input-by-duration', 0, 'pad-note-64', 'pad-note-32']);
    expect(bar.at(-1)).toBe('voice-2');
    expect(bar.filter((entry) => entry === 0)).toHaveLength(7);
    expect(bar).not.toContain('note-input-rhythm');
  });
});

describe('what is kept', () => {
  it('is the default when nothing is kept, and keeps what is saved', () => {
    expect(loadBar()).toEqual(defaultBar());
    const items = defaultBar();
    items.find((item) => item.action === 'lv')!.show = true;
    expect(saveBar(items)).toBe(true);
    expect(loadBar().find((item) => item.action === 'lv')?.show).toBe(true);
  });

  it('is the default when what is kept is not the same buttons', () => {
    store.set(TOOLBAR_STORE, JSON.stringify([{ action: 'pad-note-4', show: true }]));
    expect(loadBar()).toEqual(defaultBar());
    store.set(TOOLBAR_STORE, 'nonsense');
    expect(loadBar()).toEqual(defaultBar());
  });
});

describe('the sections', () => {
  const items = [
    { action: 'a', show: true },
    { action: '', show: true },
    { action: 'b', show: false },
    { action: '', show: true },
    { action: '', show: true },
    { action: 'c', show: true },
    { action: '', show: true },
  ];
  it('draw no separator at the ends, beside another, or after a hidden section', () => {
    expect(shownButtons(items)).toEqual(['a', 0, 'c']);
    expect(shownButtons([{ action: '', show: true }, { action: 'a', show: true }])).toEqual(['a']);
  });
});

describe('Customize toolbar', () => {
  it('moves the selected rows up and down, together, until an end', () => {
    const items = defaultBar();
    const before = codes(items);
    const up = moveRows(items, [1, 2], -1);
    expect(up.rows).toEqual([0, 1]);
    expect(codes(up.items).split(' ').slice(0, 3)).toEqual(['note-input-by-duration', 'note-input-rhythm', 'note-input-by-note-name']);
    expect(canMoveUp([0, 1])).toBe(false);
    expect(moveRows(up.items, [0, 1], -1).items).toBe(up.items);
    const down = moveRows(up.items, up.rows, 1);
    expect(codes(down.items)).toBe(before);
    expect(canMoveDown([items.length - 1], items.length)).toBe(false);
    // rows apart: each takes its neighbour's place
    expect(codes(moveRows(items, [0, 3], 1).items).split(' ').slice(0, 5)).toEqual([
      'note-input-by-duration',
      'note-input-by-note-name',
      'note-input-rhythm',
      'note-input-realtime-auto',
      'note-input-repitch',
    ]);
  });

  it('adds a separator line before a button that has a button before it, and removes only separator lines', () => {
    const items = defaultBar();
    expect(canAddSeparator(items, [0])).toBe(false);
    expect(canAddSeparator(items, [1])).toBe(true);
    expect(canAddSeparator(items, [1, 2])).toBe(false);
    // (row 8 is a separator line; row 9 a button after it)
    expect(items[7].action).toBe('');
    expect(canAddSeparator(items, [8])).toBe(false);
    const added = addSeparator(items, 1);
    expect(added).toHaveLength(52);
    expect(added[1]).toEqual({ action: '', show: true });
    expect(canRemove(added, [1])).toBe(true);
    expect(canRemove(added, [1, 2])).toBe(false);
    expect(removeRows(added, [1])).toEqual(items);
  });
});
