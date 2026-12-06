// The legacy percussion panel, "Drumset tools" (item L9r23), downloaded when it first opens: MuseScore's DrumsetPanel
// (DrumsetPanel.qml, DrumsetPanelView) with its DrumsetPalette, used instead of the Percussion panel when Preferences >
// Percussion > "Use legacy percussion panel" is on (ui/useNewPercussionPanel off). It is open while the note input is
// on with a drumset (NotationPageModel::doUpdateDrumsetPanelVisibility), under the score, and cannot be closed by hand
// (the desktop's dock: closable false). The cells are the drums of the input's drumset in the order of their pitches,
// each the drum's chord drawn by the engine as the palette draws it (leve_action_drum_cell), with the drum's shortcut
// as the cell's tag. A press on a cell chooses its drum and voice for the note input (DrumsetPalette::drumNoteClicked:
// "drum-note P V") and plays it; a double click writes it (PaletteWidget's useDoubleClickForApplyingElements:
// "drum-apply", NotationInteraction::applyPaletteElement; with Shift added to the chord). The name of the drum chosen
// shows over Customize kit, which opens the dialog of the Percussion panel (customizeKit.ts).
import './drumsetPanel.css';
import { drawPage } from './draw';
import { t } from './i18n';
import type { KitHost } from './customizeKit';
import type { DrumCell } from './protocol';

export interface DrumsetHost extends KitHost {
  /** The cells of the input's drumset, `width` by `height` pixels, their fonts ready; [] without one. */
  cells(width: number, height: number): Promise<DrumCell[]>;
  /** DrumsetPalette::drumNoteClicked: setCurrentTrack to the drum's voice, setDrumNote; `pitch` -1 with no cell
   *  selected (updateDrumset's setDrumNote(selectedDrumNote())), then without a voice. */
  choose(pitch: number, voice: number | null): void;
  /** PaletteWidget::applyElementAtIndex: the drum's chord applied (with Shift: added to the chord). */
  apply(pitch: number, shift: boolean): void;
  /** DrumsetPalette::previewSound: the drum heard at the input's place (with "Hear playback when editing"). */
  play(pitch: number): void;
}

/** DrumsetPalette's grid: 28 by 60 pixels (setGridSize). Under a finger a cell is wider, to be hit. */
const CELL_WIDTH = 28;
const TOUCH_CELL_WIDTH = 44;
const CELL_HEIGHT = 60;
/** The pause after a drum heard that a press on the same cell keeps quiet (previewSound's soundPauseTimer) */
const SOUND_PAUSE_MS = 200;
/** Two taps on a cell within this time write it, as a double click */
const DOUBLE_TAP_MS = 400;

const coarse = matchMedia('(pointer: coarse)');

export class DrumsetPanel {
  readonly el: HTMLElement;
  private readonly name: HTMLElement;
  private readonly kitButton: HTMLButtonElement;
  private readonly list: HTMLElement;
  private readonly host: DrumsetHost;
  private cells: DrumCell[] = [];
  /** What the drumset shown is made of: a change is DrumsetPalette's new m_drumset. */
  private key: string | null = null;
  /** PaletteWidget's m_selectedIdx, which a new drumset keeps (clear does not reset it), and the keyboard's place */
  private selected = -1;
  private focusIndex = 0;
  private asked = 0;
  private quietUntil = 0;
  private lastTap = { index: -1, time: 0 };
  private lastPointer = '';

  constructor(host: DrumsetHost) {
    this.host = host;
    this.el = document.createElement('section');
    this.el.className = 'drumset';
    this.el.setAttribute('aria-label', t('drumsetTools'));

    // The column at the left: the drum chosen (pitchName), then Customize kit
    const side = document.createElement('div');
    side.className = 'drumset-side';
    this.name = document.createElement('p');
    this.name.className = 'drumset-name';
    this.name.setAttribute('aria-live', 'polite');
    this.kitButton = document.createElement('button');
    this.kitButton.type = 'button';
    this.kitButton.className = 'b drumset-kit';
    this.kitButton.textContent = t('drumsetCustomizeKit');
    // DrumsetPanelView::customizeKit (dispatch "customize-kit")
    this.kitButton.addEventListener('click', () => void import('./customizeKit').then(({ openCustomizeKit }) => openCustomizeKit(host, this.kitButton)));
    side.append(this.name, this.kitButton);

    this.list = document.createElement('div');
    this.list.className = 'drumset-cells';
    this.list.setAttribute('role', 'listbox');
    this.list.setAttribute('aria-orientation', 'horizontal');
    this.list.setAttribute('aria-label', t('drumsetTools'));
    this.list.addEventListener('pointerdown', (event) => this.press(event));
    this.list.addEventListener('dblclick', (event) => {
      // (a double tap is seen by its two presses)
      if (this.lastPointer === 'touch') return;
      const index = this.indexOf(event.target);
      if (index >= 0) this.apply(index, event.shiftKey);
    });
    this.list.addEventListener('keydown', (event) => this.key_(event));
    this.list.addEventListener('focusin', (event) => {
      const index = this.indexOf(event.target);
      if (index >= 0) this.focusIndex = index;
    });
    coarse.addEventListener('change', () => void this.refresh(true));

    this.el.append(side, this.list);
  }

  /** The cells of the drumset of the input's state now (DrumsetPanelView: on each change of the note input's state). A
   *  new drumset is drawn, and the drum of the cell selected (or none) becomes the input's (updateDrumset). */
  async refresh(redraw = false): Promise<void> {
    const asked = ++this.asked;
    const width = coarse.matches ? TOUCH_CELL_WIDTH : CELL_WIDTH;
    let cells: DrumCell[];
    try {
      cells = await this.host.cells(width, CELL_HEIGHT);
    } catch (error) {
      console.error('drumset cells:', error);
      return;
    }
    if (asked !== this.asked) return;
    const key = JSON.stringify(cells.map((cell) => [cell.pitch, cell.name, cell.shortcut, cell.voice, cell.look]));
    if (key === this.key && !redraw) return;
    const changed = key !== this.key;
    this.key = key;
    this.cells = cells;
    this.render();
    if (!changed) return;
    // updateDrumset: noteInput->setDrumNote(selectedDrumNote()), and the name of the cell selected shown
    const cell = this.cells[this.selected];
    if (cell) {
      this.name.textContent = cell.name;
      this.host.choose(cell.pitch, null);
    } else {
      this.host.choose(-1, null);
    }
  }

  /** A score closed or another shown without a drumset: DrumsetPalette::clear. */
  clear(): void {
    this.asked++;
    this.key = null;
    this.cells = [];
    this.render();
  }

  private render(): void {
    if (this.focusIndex >= this.cells.length) this.focusIndex = Math.max(0, this.cells.length - 1);
    const ratio = devicePixelRatio;
    const items = this.cells.map((cell, index) => {
      const item = document.createElement('div');
      item.className = 'drumset-cell';
      item.setAttribute('role', 'option');
      item.id = `drumset-cell-${index}`;
      item.dataset.index = String(index);
      item.dataset.pitch = String(cell.pitch);
      item.tabIndex = index === this.focusIndex ? 0 : -1;
      item.setAttribute('aria-selected', String(index === this.selected));
      // the cell's tooltip (PaletteWidget::event's ToolTip: translatedName), and its shortcut read with it
      item.title = cell.name;
      item.setAttribute('aria-label', cell.shortcut ? `${cell.name} (${cell.shortcut})` : cell.name);
      const [w, h] = cell.size;
      item.style.width = `${w}px`;
      item.style.height = `${h}px`;
      const canvas = document.createElement('canvas');
      canvas.className = 'drumset-chord';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      drawPage(canvas.getContext('2d')!, cell.page, ratio, 0, 0);
      item.append(canvas);
      // the cell's tag: the drum's shortcut, at its top left (PaletteWidget::paintEvent)
      if (cell.shortcut) {
        const tag = document.createElement('span');
        tag.className = 'drumset-tag';
        tag.setAttribute('aria-hidden', 'true');
        tag.textContent = cell.shortcut;
        item.append(tag);
      }
      return item;
    });
    this.list.replaceChildren(...items);
  }

  private indexOf(target: EventTarget | null): number {
    const item = (target as HTMLElement | null)?.closest?.<HTMLElement>('.drumset-cell');
    return item && this.list.contains(item) ? Number(item.dataset.index) : -1;
  }

  /** PaletteWidget::mousePressEvent: the cell pressed is selected (boxClicked) */
  private press(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.lastPointer = event.pointerType;
    const index = this.indexOf(event.target);
    if (index < 0) return;
    // (the palette takes no focus, setFocusPolicy(Qt::NoFocus): the keys keep writing in the score)
    if (event.pointerType !== 'touch') event.preventDefault();
    this.select(index);
    if (event.pointerType === 'touch') {
      const now = performance.now();
      if (this.lastTap.index === index && now - this.lastTap.time < DOUBLE_TAP_MS) {
        this.lastTap = { index: -1, time: 0 };
        this.apply(index, false);
      } else {
        this.lastTap = { index, time: now };
      }
    }
  }

  /** DrumsetPalette::drumNoteClicked: a cell other than the one selected chooses its drum and voice and shows its name;
   *  the drum is heard unless it was heard less than 200 ms ago on the same cell. */
  private select(index: number): void {
    const cell = this.cells[index];
    if (!cell) return;
    const changed = index !== this.selected;
    if (changed) {
      this.host.choose(cell.pitch, cell.voice);
      this.name.textContent = cell.name;
    }
    const now = performance.now();
    if (changed || now >= this.quietUntil) {
      this.host.play(cell.pitch);
      this.quietUntil = now + SOUND_PAUSE_MS;
    }
    this.selected = index;
    this.focusIndex = index;
    for (const item of this.list.querySelectorAll<HTMLElement>('.drumset-cell')) {
      const i = Number(item.dataset.index);
      item.setAttribute('aria-selected', String(i === index));
      item.tabIndex = i === index ? 0 : -1;
    }
  }

  private apply(index: number, shift: boolean): void {
    const cell = this.cells[index];
    if (cell) this.host.apply(cell.pitch, shift);
  }

  /** The keyboard, which the desktop's palette has not: the arrows, Home and End choose a drum as a press does, Enter
   *  or Space writes it as a double click (Shift adds it to the chord). */
  private key_(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || !this.cells.length) return;
    const last = this.cells.length - 1;
    let to = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') to = Math.min(last, this.focusIndex + 1);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') to = Math.max(0, this.focusIndex - 1);
    else if (event.key === 'Home') to = 0;
    else if (event.key === 'End') to = last;
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      this.apply(this.focusIndex, event.shiftKey);
      return;
    } else return;
    event.preventDefault();
    event.stopPropagation();
    this.select(to);
    const item = this.list.querySelector<HTMLElement>(`#drumset-cell-${to}`);
    item?.focus();
    item?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}
