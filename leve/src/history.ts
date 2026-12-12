// The History panel (View > History, Edit > History; item L10i3), downloaded when the panel first opens. It is
// MuseScore's UndoHistoryPanel: a list of the states of the score's undo stack, "File opened" first and then the
// change that led to each (UndoHistoryModel, the engine's leve_undo_history), the state the score is in marked with a
// tick and in bold, the changes that can be redone in italics and lighter; a row clicked undoes or redoes until the
// score is in its state (undoRedoToIndex). The list is one tab stop: the arrows, Home and End move in it (the
// desktop's StyledListView navigation), Enter and Space choose.
import './history.css';
import type { UndoHistory } from './protocol';

export interface HistoryHost {
  /** The undo stack of the notation shown, once the engine has its score open; null when no score is shown. */
  load(): Promise<UndoHistory | null>;
  /** The first row's name ("File opened") and a change's name, as the app's language says them. */
  fileOpened(): string;
  nameOf(change: string): string;
  /** A row chosen: the score undone or redone to its state. */
  goTo(index: number): void;
}

export class History {
  readonly el: HTMLElement;
  private readonly list: HTMLOListElement;
  private readonly host: HistoryHost;
  private asked = 0;
  /** What the list shows now: its names and the state the score is in. */
  private shownNames: string[] = [];
  private shownIndex = -1;

  constructor(host: HistoryHost) {
    this.host = host;
    this.el = document.createElement('div');
    this.el.className = 'hi';
    this.list = document.createElement('ol');
    this.list.className = 'hi-list';
    this.el.append(this.list);
    this.list.addEventListener('click', (event) => {
      const row = (event.target as Element).closest<HTMLButtonElement>('.hi-row');
      if (row) this.choose(row);
    });
    this.list.addEventListener('keydown', (event) => this.key(event));
  }

  /** The list asked for again (after each change of the undo stack, and when the panel opens). */
  async refresh(): Promise<void> {
    const ask = ++this.asked;
    const history = await this.host.load().catch(() => null);
    if (ask !== this.asked) return;
    this.show(history ? [this.host.fileOpened(), ...history.names.map((name) => this.host.nameOf(name))] : [], history?.index ?? -1);
  }

  private rows(): HTMLButtonElement[] {
    return [...this.list.querySelectorAll<HTMLButtonElement>('.hi-row')];
  }

  private show(names: string[], index: number): void {
    if (index === this.shownIndex && names.length === this.shownNames.length && names.every((name, i) => name === this.shownNames[i])) return;
    const focused = this.rows().indexOf(document.activeElement as HTMLButtonElement);
    // The rows are kept and changed in place, so the one with the keyboard keeps it (after a row chosen, a change made)
    while (this.list.children.length > names.length) this.list.lastElementChild!.remove();
    while (this.list.children.length < names.length) {
      const item = document.createElement('li');
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'hi-row';
      row.tabIndex = -1;
      row.innerHTML = '<svg class="i hi-tick" aria-hidden="true"><use href="#i-check"/></svg><span class="hi-name"></span>';
      item.append(row);
      this.list.append(item);
    }
    const rows = this.rows();
    rows.forEach((row, i) => {
      row.querySelector('.hi-name')!.textContent = names[i];
      row.classList.toggle('redo', i > index);
      if (i === index) row.setAttribute('aria-current', 'step');
      else row.removeAttribute('aria-current');
    });
    this.shownNames = names;
    this.shownIndex = index;
    const current = rows[index] ?? rows[0];
    const keyed = focused >= 0 && focused < rows.length ? rows[focused] : current;
    for (const row of rows) row.tabIndex = row === keyed ? 0 : -1;
    // (the desktop's ListView keeps its current item in view)
    current?.scrollIntoView({ block: 'nearest' });
    if (focused >= rows.length && current) current.focus();
  }

  private choose(row: HTMLButtonElement): void {
    const index = this.rows().indexOf(row);
    for (const other of this.rows()) other.tabIndex = other === row ? 0 : -1;
    if (index >= 0 && index !== this.shownIndex) this.host.goTo(index);
  }

  private key(event: KeyboardEvent): void {
    const rows = this.rows();
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    const to =
      event.key === 'ArrowDown' ? Math.min(at + 1, rows.length - 1)
      : event.key === 'ArrowUp' ? Math.max(at - 1, 0)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? rows.length - 1
      : -1;
    if (to < 0) return;
    event.preventDefault();
    event.stopPropagation();
    for (const row of rows) row.tabIndex = row === rows[to] ? 0 : -1;
    rows[to].focus();
  }
}
