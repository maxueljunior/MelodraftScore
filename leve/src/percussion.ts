// The Percussion panel (View > Percussion, O; item L9r10), downloaded when the panel first opens. It is MuseScore's
// PercussionPanel: the pads of the drumset of the note input's state (the selected staff's, or the input's), in the
// drumset's rows and columns (PercussionPanelPadListModel, leve_action_percussion in the engine), each with the drum's
// name, its keyboard shortcut and its MIDI note. In Write mode a pad writes its drum as the drum's shortcut does
// (PercussionPanelModel::writePitch: "note-action" with the pitch, the note input started): alone the next chord, with
// Shift added to the chord, with Ctrl+Shift inserted (PercussionPanelPadModel::triggerPad). Item L9r17: in Preview mode
// a pad plays its drum (playPitch); the Layout menu (layoutMenuItems: the columns, Edit layout, Reset layout); Edit
// layout, where the pads are swapped by dragging or by the keyboard, rows added and deleted (PercussionPanel.qml), until
// Finish editing (finishEditing); and each pad's menu (contextMenuItems: Define keyboard shortcut…, Delete pad). What
// changes the drumset is the engine's "percussion-drumset" (NotationParts::replaceDrumset, undoable). Item L9r18:
// Customize kit opens its dialog (customizeKit.ts, downloaded then). Item L9r20: Layout > Notation preview (each pad
// shows its drum's note on a staff, PaintedEngravingItem with getDrumNoteForPreview, drawn by the engine) and the
// title of the instrument's sound above the pads (soundTitle).
import './percussion.css';
import { ask, button as dialogButton, makeDialog } from './dialog';
import { drawPage } from './draw';
import type { EngineClient } from './engineClient';
import { ACTIONS } from './actionData';
import { actionTitle, plain, t } from './i18n';
import { closeMenus, menuButton, openMenu, type MenuNode } from './menus';
import type { DrumPreview, PageFont, PercussionPads } from './protocol';

export interface PercussionHost {
  engine: EngineClient;
  /** Waits until the engine has the score of the tab shown open; false when no score is shown. */
  ready(): Promise<boolean>;
  /** Writes the drum of `pitch` (mode 0 the next chord, 1 added to the chord, 2 inserted); false when the note input
   *  cannot write now (the score has no parts). */
  write(pitch: number, mode: 0 | 1 | 2): boolean;
  /** Item L9r17: plays the drum of `pitch` (PercussionPanelModel::playPitch). */
  play(pitch: number): void;
  /** Item L9r17: changes the drumset ("percussion-drumset" with `args`), and resolves once done. */
  change(args: string): Promise<void>;
  /** Item L9r20: Layout's "Notation preview" (PercussionPanelModel::useNotationPreview, a setting of the app). */
  notationPreview(): boolean;
  setNotationPreview(on: boolean): void;
  /** Item L9r20: the notation previews of the drums `pitches`, in pads of `width` by `height` pixels with `lines` staff
   *  lines, their fonts ready. */
  previews(pitches: number[], width: number, height: number, lines: number): Promise<DrumPreview[]>;
  /** Item L9r21: the fonts of a drawing made ready on the page (Customize kit's icons and picture). */
  fontsReady(fonts: PageFont[]): Promise<void>;
  tell(text: string): void;
}

/** The size of the pad's preview, in pixels (PercussionPanelPad: a 100-pixel pad less its two borders of 4 pixels, and
 *  the 24-pixel foot under its 1-pixel line). The pad here has its own size; the preview keeps the desktop's, cut to it
 *  and centred, so the notes, the stems and the ledger lines are where the desktop draws them. */
const PREVIEW_WIDTH = 92;
const PREVIEW_HEIGHT = 67;

type Pad = PercussionPads['pads'][number];
/** PanelMode::Mode */
type Mode = 'write' | 'preview' | 'edit';

const NS = 'http://www.w3.org/2000/svg';
function icon(id: string): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(NS, 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
}

function button(text: string, iconId?: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'b perc-tool';
  if (iconId) b.append(icon(iconId));
  const label = document.createElement('span');
  label.textContent = text;
  b.append(label);
  return b;
}

/** muse::pitchToString(pitch): the note name with sharps and its octave, as the pad shows its MIDI note
 *  (PercussionPanelPadModel::midiNote; the names in English, as the app's translations of global/pitchName give them) */
const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const pitchName = (pitch: number): string => (pitch < 0 || pitch > 127 ? '' : `${NOTE_NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`);

/** The Layout menu's column counts (PercussionPanelModel::layoutMenuItems) */
const COLUMN_CHOICES = [4, 6, 8, 12, 16, 20, 24];

/** The keyboard shortcut of a key pressed in the shortcut's dialog (EditPercussionShortcutModel::inputKey: the key
 *  alone, as QKeySequence::toString writes it), or '' for a key it ignores (needIgnoreKey: Enter, Delete, Backspace,
 *  the arrows, Insert, Home, End, Page Up and Down, the digits, and the modifiers). */
export function shortcutOfKey(event: Pick<KeyboardEvent, 'key' | 'code'>): string {
  const letter = /^Key([A-Z])$/.exec(event.code);
  if (letter) return letter[1];
  if (/^(Digit|Numpad)\d$/.test(event.code)) return '';
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(event.key)) return event.key;
  if (event.key === ' ') return 'Space';
  if (event.key.length === 1 && !/\d/.test(event.key)) return event.key.toUpperCase();
  return '';
}

export class Percussion {
  readonly el: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly area: HTMLElement;
  private readonly rowDeletes: HTMLElement;
  private readonly addRow: HTMLButtonElement;
  private readonly empty: HTMLElement;
  private readonly scroller: HTMLElement;
  private readonly modes: HTMLElement;
  private readonly writeButton: HTMLButtonElement;
  private readonly previewButton: HTMLButtonElement;
  private readonly finishButton: HTMLButtonElement;
  private readonly layoutButton: HTMLButtonElement;
  private readonly kitButton: HTMLButtonElement;
  private shown: PercussionPads | null = null;
  private asked = 0;
  /** The pad that keeps the grid's tab stop (its place). */
  private focusIndex = 0;
  /** The pointer of the last press: a mouse press writes at once (the desktop's onPressed), a touch at its click. */
  private pressedBy = '';
  private mode: Mode = 'write';
  /** The mode Finish editing goes back to (PercussionPanelModel's m_panelModeToRestore). */
  private restoreMode: Mode = 'write';
  /** Edit layout's pads (the panel's list model while editing: swapped, rows added and deleted), in the columns. */
  private editPads: Pad[] = [];
  /** A swap under way (startPadSwap): its first place, whether by the keyboard, and the place it would go to now. */
  private swapFrom = -1;
  private swapByKeyboard = false;
  private swapTo = -1;
  /** Item L9r20: the sound title (soundTitleLabel, with its AUDIO icon) */
  private readonly sound: HTMLElement;
  private readonly soundText: HTMLElement;
  /** Item L9r20: the previews drawn for the drumset shown (`previewsFor`: its pads and staff lines), by pitch */
  private previewList = new Map<number, DrumPreview>();
  private previewsFor = '';
  private previewsAsked = '';

  private readonly host: PercussionHost;

  constructor(host: PercussionHost) {
    this.host = host;
    this.el = document.createElement('div');
    this.el.className = 'perc';

    const bar = document.createElement('div');
    bar.className = 'perc-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', t('percussion'));
    this.modes = document.createElement('div');
    this.modes.className = 'perc-modes';
    this.writeButton = button(t('percWrite'), 'i-pencil');
    this.previewButton = button(t('percPreview'), 'i-play');
    this.writeButton.addEventListener('click', () => this.setMode('write'));
    this.previewButton.addEventListener('click', () => this.setMode('preview'));
    this.modes.append(this.writeButton, this.previewButton);
    // (in Edit layout the two modes give their place to Finish editing, PercussionPanelToolBar's finishEditingButton)
    this.finishButton = button(t('percFinishEditing'));
    this.finishButton.classList.add('perc-finish');
    this.finishButton.addEventListener('click', () => void this.finishEditing());
    this.layoutButton = button(t('percLayout'), 'i-panel');
    this.layoutButton.setAttribute('aria-haspopup', 'menu');
    this.layoutButton.setAttribute('aria-expanded', 'false');
    menuButton(this.layoutButton, () => t('percLayout'), () => this.layoutMenu());
    this.kitButton = button(t('percCustomizeKit'));
    this.kitButton.setAttribute('aria-haspopup', 'dialog');
    // customizeKit (dispatch "customize-kit": the dialog on the input's drumset)
    this.kitButton.addEventListener('click', () => void import('./customizeKit').then(({ openCustomizeKit }) => openCustomizeKit(host, this.kitButton)));
    const side = document.createElement('div');
    side.className = 'perc-side';
    side.append(this.layoutButton, this.kitButton);
    bar.append(this.modes, this.finishButton, side);
    this.rove(bar);

    this.empty = document.createElement('p');
    this.empty.className = 'empty perc-empty';
    this.empty.textContent = t('percNoDrumset');

    // The instrument's sound, at the right above the pads (PercussionPanel.qml's soundTitleIcon and soundTitleLabel)
    this.sound = document.createElement('p');
    this.sound.className = 'perc-sound';
    const speaker = document.createElementNS(NS, 'svg');
    speaker.setAttribute('class', 'i');
    speaker.setAttribute('viewBox', '0 0 20 20');
    speaker.setAttribute('aria-hidden', 'true');
    const cone = document.createElementNS(NS, 'path');
    cone.setAttribute('d', 'M3 7.5h3l4.5-3.5v12L6 12.5H3zM13.5 7.5a3.5 3.5 0 0 1 0 5M15.5 5a7 7 0 0 1 0 10');
    speaker.append(cone);
    this.soundText = document.createElement('span');
    this.sound.append(speaker, this.soundText);

    this.scroller = document.createElement('div');
    this.scroller.className = 'perc-scroll';
    this.area = document.createElement('div');
    this.area.className = 'perc-area';
    // Edit layout's side columns: a delete button for each row on the left, Add row on the right (PercussionPanel.qml)
    this.rowDeletes = document.createElement('div');
    this.rowDeletes.className = 'perc-rows';
    this.grid = document.createElement('div');
    this.grid.className = 'perc-grid';
    this.grid.setAttribute('role', 'group');
    this.grid.setAttribute('aria-label', t('percussion'));
    this.grid.addEventListener('keydown', (event) => this.onGridKey(event));
    this.addRow = button(t('percAddRow'), 'i-plus');
    this.addRow.classList.add('perc-add-row');
    this.addRow.addEventListener('click', () => this.addEmptyRow());
    this.area.append(this.rowDeletes, this.grid, this.addRow);
    this.scroller.append(this.area);

    this.el.append(bar, this.empty, this.sound, this.scroller);
    // Esc ends Edit layout (PercussionPanelModel::eventFilter), and cancels a keyboard swap first
    this.el.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || this.mode !== 'edit') return;
      event.preventDefault();
      event.stopPropagation();
      if (this.swapFrom >= 0) this.endSwap(-1);
      else void this.finishEditing();
    });
    this.render();
  }

  /** The toolbar's buttons as one tab stop, Left and Right between those shown (the desktop's NavigationPanel). */
  private rove(bar: HTMLElement): void {
    bar.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const buttons = [...bar.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.closest('[hidden]'));
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (at < 0) return;
      event.preventDefault();
      const next = buttons[(at + (event.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length];
      for (const b of bar.querySelectorAll<HTMLButtonElement>('button')) b.tabIndex = b === next ? 0 : -1;
      next.focus();
    });
  }

  /** Puts the toolbar's tab stop on its first button shown. */
  private resetToolbarStop(): void {
    const first = this.mode === 'edit' ? this.finishButton : this.writeButton;
    for (const b of [this.writeButton, this.previewButton, this.finishButton, this.layoutButton, this.kitButton]) b.tabIndex = b === first ? 0 : -1;
  }

  /** Asks the engine for the pads again: the panel opened, another notation shown, or the selection or the score
   *  changed (the desktop's PercussionPanelModel follows the note input's state). */
  async refresh(): Promise<void> {
    const asked = ++this.asked;
    let pads: PercussionPads | null = null;
    if (await this.host.ready()) {
      try {
        pads = await this.host.engine.request('percussion', {});
      } catch (error) {
        console.error('percussion:', error);
      }
    }
    if (asked !== this.asked) return;
    if (JSON.stringify(pads) === JSON.stringify(this.shown)) return;
    this.shown = pads;
    // Another drumset while editing: the edit is dropped (onCurrentNotationChanged: finishEditing(discardChanges))
    if (this.mode === 'edit') this.leaveEdit();
    this.render();
  }

  /** PercussionPanelModel::setCurrentPanelMode: after editing, the last mode other than Edit layout comes back. */
  private setMode(mode: Mode): void {
    if (mode === this.mode) return;
    if (mode !== 'edit') this.restoreMode = mode;
    this.mode = mode;
    // (onCurrentPanelModeChanged: a keyboard swap under way is cancelled)
    this.swapFrom = this.swapTo = -1;
    this.render();
  }

  private leaveEdit(): void {
    this.swapFrom = this.swapTo = -1;
    this.mode = this.restoreMode;
  }

  /** PercussionPanelModel::layoutMenuItems */
  private layoutMenu(): MenuNode[] {
    const pads = this.shown;
    const columns = pads?.columns ?? 8;
    const preview = this.host.notationPreview();
    return [
      { label: t('percPadNames'), checked: !preview, run: () => this.setNotationPreview(false) },
      { label: t('percNotationPreview'), checked: preview, run: () => this.setNotationPreview(true) },
      'sep',
      {
        label: t('percColumns', columns),
        sub: () => COLUMN_CHOICES.map((n) => ({ label: String(n), checked: n === columns, run: () => void this.setColumns(n) })),
      },
      { label: this.mode === 'edit' ? t('percFinishEditing') : t('percEditLayout'), run: () => (this.mode === 'edit' ? void this.finishEditing() : this.startEditing()) },
      { label: t('percResetLayout'), run: () => void this.resetLayout() },
    ];
  }

  /** PercussionPanelModel::setUseNotationPreview */
  private setNotationPreview(on: boolean): void {
    if (on === this.host.notationPreview()) return;
    this.host.setNotationPreview(on);
    this.render();
  }

  /** The previews drawn now (for the tools). */
  drawnPreviews(): DrumPreview[] {
    return this.host.notationPreview() ? [...this.previewList.values()] : [];
  }

  /** The setting changed elsewhere (Preferences' reset): the pads drawn as it says now. */
  preferencesChanged(): void {
    this.render();
  }

  /** Item L9r20: each pad's preview drawn in its canvas, asked from the engine for the drumset shown once (again when
   *  its pads or its staff lines change). */
  private showPreviews(): void {
    const pads = this.shown;
    if (!pads || !this.host.notationPreview()) return;
    const pitches = [...new Set(pads.pads.filter((pad): pad is NonNullable<Pad> => !!pad).map((pad) => pad.pitch))];
    const key = JSON.stringify([pads.lines, pads.pads.map((pad) => pad && [pad.pitch, pad.look])]);
    if (key === this.previewsFor) {
      this.drawPreviews();
      return;
    }
    if (key === this.previewsAsked) return;
    this.previewsAsked = key;
    this.host.previews(pitches, PREVIEW_WIDTH, PREVIEW_HEIGHT, pads.lines).then(
      (list) => {
        if (this.previewsAsked !== key) return;
        this.previewsAsked = '';
        this.previewsFor = key;
        this.previewList = new Map(list.map((preview) => [preview.pitch, preview]));
        this.drawPreviews();
      },
      (error: unknown) => {
        if (this.previewsAsked === key) this.previewsAsked = '';
        console.error('percussion previews:', error);
      },
    );
  }

  /** PaintedEngravingItem: the preview in the pad's canvas, the desktop's 92 by 67 pixels centred in it */
  private drawPreviews(): void {
    const ratio = devicePixelRatio;
    for (const canvas of this.grid.querySelectorAll<HTMLCanvasElement>('canvas.perc-preview')) {
      const preview = this.previewList.get(Number(canvas.dataset.pitch));
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!preview || !width || !height) continue;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const [w, h] = preview.size;
      drawPage(ctx, preview.page, ratio, Math.round(((w - width) / 2) * ratio), Math.round(((h - height) / 2) * ratio));
    }
  }

  /** PercussionPanelModel::setColumns (an edit under way is dropped first) */
  private async setColumns(columns: number): Promise<void> {
    if (!this.shown || columns === this.shown.columns) return;
    if (this.mode === 'edit') {
      this.leaveEdit();
      this.render();
    }
    await this.host.change(`columns ${columns}`);
  }

  /** PercussionPanelModel::resetLayout */
  private async resetLayout(): Promise<void> {
    if (!this.shown) return;
    if (this.mode === 'edit') {
      this.leaveEdit();
      this.render();
    }
    await this.host.change('reset');
  }

  /** Edit layout: the pads as they are, the first place in focus (handleMenuItem: padFocusRequested(0)) */
  private startEditing(): void {
    if (!this.shown) return;
    this.editPads = [...this.shown.pads];
    this.focusIndex = 0;
    this.setMode('edit');
    this.slotAt(0)?.focus();
  }

  /** PercussionPanelModel::finishEditing: each pad's place to the drumset (the engine removes the empty rows and does
   *  nothing when nothing moved); the focus to the last pad (focusLastActivePad). */
  private async finishEditing(): Promise<void> {
    if (this.mode !== 'edit') return;
    const pitches = this.editPads.map((pad) => (pad ? pad.pitch : -1));
    const hadFocus = this.el.contains(document.activeElement);
    this.leaveEdit();
    this.render();
    if (pitches.length) await this.host.change(`layout ${pitches.join(' ')}`);
    if (hadFocus && this.shown) {
      const last = this.shown.pads.length - 1 - [...this.shown.pads].reverse().findIndex(Boolean);
      if (last < this.shown.pads.length) {
        this.focusIndex = last;
        this.render();
        this.slotAt(last)?.focus();
      }
    }
  }

  /** PercussionPanelPadListModel::addEmptyRow(focusFirstInNewRow) */
  private addEmptyRow(): void {
    if (!this.shown || this.swapFrom >= 0) return;
    const columns = this.shown.columns;
    for (let i = 0; i < columns; i += 1) this.editPads.push(null);
    this.focusIndex = this.editPads.length - columns;
    this.render();
    this.slotAt(this.focusIndex)?.focus();
    this.scroller.scrollTop = this.scroller.scrollHeight;
  }

  /** PercussionPanelPadListModel::deleteRow: its drums leave the drumset at Finish editing */
  private deleteRow(row: number): void {
    if (!this.shown || this.swapFrom >= 0) return;
    const columns = this.shown.columns;
    this.editPads.splice(row * columns, columns);
    this.focusIndex = Math.min(this.focusIndex, this.editPads.length - 1);
    this.render();
  }

  /** startPadSwap */
  private startSwap(index: number, byKeyboard: boolean): void {
    this.swapFrom = index;
    this.swapTo = index;
    this.swapByKeyboard = byKeyboard;
    this.render();
    if (byKeyboard) this.slotAt(index)?.focus();
  }

  /** endPadSwap(endIndex): the two places swapped (movePad), or nothing for -1, the same place or one out of the grid */
  private endSwap(index: number): void {
    const from = this.swapFrom;
    this.swapFrom = this.swapTo = -1;
    if (from >= 0 && index >= 0 && index !== from && index < this.editPads.length) {
      [this.editPads[from], this.editPads[index]] = [this.editPads[index], this.editPads[from]];
    }
    if (index >= 0) this.focusIndex = index;
    this.render();
    if (index >= 0) this.slotAt(index)?.focus();
  }

  /** The pads drawn: Edit layout's own list, with the swap under way shown done (the SWAP_TARGET state) */
  private padsShown(): Pad[] {
    if (this.mode !== 'edit') return this.shown?.pads ?? [];
    const pads = [...this.editPads];
    if (this.swapFrom >= 0 && this.swapTo >= 0 && this.swapTo !== this.swapFrom && this.swapTo < pads.length) {
      [pads[this.swapFrom], pads[this.swapTo]] = [pads[this.swapTo], pads[this.swapFrom]];
    }
    return pads;
  }

  private render(): void {
    const pads = this.shown;
    const enabled = !!pads;
    const editing = this.mode === 'edit';
    this.el.classList.toggle('off', !enabled);
    this.el.classList.toggle('editing', editing);
    this.el.classList.toggle('swapping', this.swapFrom >= 0);
    const notation = this.host.notationPreview();
    this.el.classList.toggle('notation', notation);
    this.empty.hidden = enabled;
    this.scroller.hidden = !enabled;
    // (soundTitleLabel: shown with a drumset and a title)
    this.sound.hidden = !pads?.sound;
    this.soundText.textContent = pads?.sound ?? '';
    // (the desktop's buttons are enabled with a drumset: PercussionPanelModel::enabled; Customize kit not in Edit layout)
    for (const control of [this.writeButton, this.previewButton, this.finishButton, this.layoutButton]) control.disabled = !enabled;
    this.kitButton.disabled = !enabled || editing;
    this.modes.hidden = editing;
    this.finishButton.hidden = !editing;
    this.writeButton.setAttribute('aria-pressed', String(this.mode === 'write'));
    this.previewButton.setAttribute('aria-pressed', String(this.mode === 'preview'));
    if (![this.writeButton, this.previewButton, this.finishButton, this.layoutButton, this.kitButton].some((b) => b.tabIndex === 0 && !b.hidden && !b.parentElement?.hidden)) {
      this.resetToolbarStop();
    }
    const hadFocus = this.grid.contains(document.activeElement);
    this.grid.replaceChildren();
    this.rowDeletes.replaceChildren();
    this.rowDeletes.hidden = !editing;
    this.addRow.hidden = !editing;
    this.addRow.disabled = this.swapFrom >= 0;
    if (!pads) return;
    const columns = pads.columns;
    const list = this.padsShown();
    this.grid.style.setProperty('--perc-columns', String(columns));
    this.area.style.setProperty('--perc-rows', String(Math.max(1, list.length / columns)));
    // (outside Edit layout only the pads take the focus; in it the empty places too: padNavCtrl's enabled)
    const focusable = (pad: Pad) => editing || !!pad;
    if (this.focusIndex >= list.length || !focusable(list[this.focusIndex])) this.focusIndex = Math.max(0, list.findIndex(focusable));
    list.forEach((pad, index) => this.grid.append(this.slot(pad, index, columns)));
    if (editing) {
      const rows = list.length / columns;
      for (let row = 0; row < rows; row += 1) {
        const cell = document.createElement('div');
        cell.className = 'perc-row-cell';
        // (visible when there is more than one row)
        if (rows > 1) {
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'b ic perc-row-delete';
          del.append(icon('i-del'));
          // (the desktop's button has only its icon; its name here says which row it deletes)
          del.setAttribute('aria-label', `${plain(t('delete'))}: ${t('percRow', row + 1)}`);
          del.title = del.getAttribute('aria-label')!;
          del.disabled = this.swapFrom >= 0;
          del.addEventListener('click', () => this.deleteRow(row));
          cell.append(del);
        }
        this.rowDeletes.append(cell);
      }
    }
    if (hadFocus) this.slotAt(this.focusIndex)?.focus();
    if (notation) this.showPreviews();
  }

  /** One place of the grid: a pad, or an empty place (a button only in Edit layout) */
  private slot(pad: Pad, index: number, columns: number): HTMLElement {
    const editing = this.mode === 'edit';
    const row = Math.floor(index / columns);
    const column = index % columns;
    const where = `${t('percRow', row + 1)} ${t('percColumn', column + 1)}`;
    const swapOrigin = this.swapFrom >= 0 && index === this.swapFrom;
    const swapTarget = this.swapFrom >= 0 && index === this.swapTo && index !== this.swapFrom;
    if (!pad) {
      if (!editing) {
        const slot = document.createElement('div');
        slot.className = 'perc-pad perc-empty-pad';
        slot.setAttribute('aria-hidden', 'true');
        return slot;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'perc-pad perc-empty-pad perc-slot';
      b.classList.toggle('swap-origin', swapOrigin);
      b.classList.toggle('swap-target', swapTarget);
      b.dataset.index = String(index);
      b.tabIndex = index === this.focusIndex ? 0 : -1;
      b.setAttribute('aria-label', t('percEmptyPad'));
      b.setAttribute('aria-description', where);
      this.listenEdit(b, index, false);
      return b;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'perc-pad';
    b.classList.toggle('swap-origin', swapOrigin);
    b.classList.toggle('swap-target', swapTarget);
    b.dataset.pitch = String(pad.pitch);
    b.dataset.index = String(index);
    b.tabIndex = index === this.focusIndex ? 0 : -1;
    // (PercussionPanelPad's accessible name and description: the name, then "Shortcut %1, MIDI %1", and in Edit layout
    // the row and column)
    const details = [pad.shortcut ? t('percShortcut', pad.shortcut) : '', t('percMidi', pitchName(pad.pitch))].filter(Boolean).join(', ');
    b.setAttribute('aria-description', editing ? `${details}, ${where}` : details);
    b.setAttribute('aria-keyshortcuts', 'Shift+F10');
    let name: HTMLElement;
    if (this.host.notationPreview()) {
      // Item L9r20: the drum's note on a staff instead of its name (PercussionPanelPadContent: notationPreview), and the
      // name as the pad's tooltip (ui.tooltip.show with padName) and accessible name
      const canvas = document.createElement('canvas');
      canvas.className = 'perc-preview';
      canvas.dataset.pitch = String(pad.pitch);
      canvas.setAttribute('aria-hidden', 'true');
      name =document.createElement('span');
      name.className = 'perc-name perc-name-preview';
      name.append(canvas);
      b.setAttribute('aria-label', pad.name);
      b.title = pad.name;
    } else {
      name = document.createElement('span');
      name.className = 'perc-name';
      name.textContent = pad.name;
    }
    // The pad's foot, as the desktop's: its shortcut and its MIDI note; a press on it opens the pad's menu
    const foot = document.createElement('span');
    foot.className = 'perc-foot';
    foot.setAttribute('aria-hidden', 'true');
    const key = document.createElement('span');
    key.className = 'perc-key';
    key.textContent = pad.shortcut;
    const midi = document.createElement('span');
    midi.className = 'perc-midi';
    midi.append(icon('i-n4'), document.createTextNode(pitchName(pad.pitch)));
    foot.append(key, midi);
    b.append(name, foot);
    b.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      if (this.swapFrom < 0) this.padMenu(pad, b);
    });
    if (editing) {
      this.listenEdit(b, index, true);
      return b;
    }
    b.addEventListener('pointerdown', (event) => {
      this.pressedBy = event.pointerType;
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      // (the desktop writes on the press, and keeps the focus where it was: focusNotation false)
      event.preventDefault();
      if ((event.target as Element).closest('.perc-foot')) {
        this.padMenu(pad, b);
        return;
      }
      this.trigger(pad.pitch, index, event);
    });
    b.addEventListener('click', (event) => {
      // A mouse wrote at its press; the keyboard (Enter, Space) and a touch write here
      const byMouse = this.pressedBy === 'mouse';
      this.pressedBy = '';
      if (byMouse && event.detail > 0) return;
      if (event.detail > 0 && (event.target as Element).closest('.perc-foot')) {
        this.padMenu(pad, b);
        return;
      }
      this.trigger(pad.pitch, index, event);
    });
    return b;
  }

  /** Edit layout: a pad dragged onto another place swaps with it (DragHandler and DropArea), and Enter or Space starts
   *  and ends a swap by the keyboard (padNavCtrl's onTriggered) */
  private listenEdit(b: HTMLButtonElement, index: number, hasPad: boolean): void {
    b.addEventListener('click', (event) => {
      if (event.detail > 0) return;
      if (this.swapFrom >= 0 && this.swapByKeyboard) this.endSwap(index);
      else if (this.swapFrom < 0) this.startSwap(index, true);
    });
    if (!hasPad) return;
    b.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || this.swapFrom >= 0) return;
      event.preventDefault();
      b.focus();
      const pointer = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;
      let dragging = false;
      // (on the window: the grid is drawn again as the pad moves, and this button goes)
      const move = (e: PointerEvent) => {
        if (e.pointerId !== pointer) return;
        if (!dragging) {
          if (Math.hypot(e.clientX - startX, e.clientY - startY) < 4) return;
          dragging = true;
          this.focusIndex = index;
          this.startSwap(index, false);
        }
        const over = this.placeAt(e.clientX, e.clientY);
        if (over !== this.swapTo) {
          this.swapTo = over < 0 ? this.swapFrom : over;
          this.render();
        }
      };
      const up = (e: PointerEvent) => {
        if (e.pointerId !== pointer) return;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (!dragging) {
          this.focusIndex = index;
          return;
        }
        this.endSwap(e.type === 'pointerup' ? this.placeAt(e.clientX, e.clientY) : -1);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
  }

  /** The grid's place under a point of the window, or -1 */
  private placeAt(x: number, y: number): number {
    for (const el of this.grid.children) {
      const r = (el as HTMLElement).getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return [...this.grid.children].indexOf(el);
    }
    return -1;
  }

  private slotAt(index: number): HTMLButtonElement | null {
    return this.grid.querySelector<HTMLButtonElement>(`button[data-index="${index}"]`);
  }

  /** PercussionPanelPadModel::triggerPad: Shift with Ctrl (or Cmd) inserts, Shift adds to the chord. In Preview mode
   *  the drum is heard (onPadTriggered: playPitch). */
  private trigger(pitch: number, index: number, event: MouseEvent): void {
    this.focusIndex = index;
    for (const pad of this.grid.querySelectorAll<HTMLButtonElement>('button.perc-pad')) pad.tabIndex = pad.dataset.index === String(index) ? 0 : -1;
    if (this.mode === 'preview') {
      this.host.play(pitch);
      return;
    }
    const mode = event.shiftKey ? (event.ctrlKey || event.metaKey ? 2 : 1) : 0;
    this.host.write(pitch, mode);
  }

  /** PercussionPanelPadModel::contextMenuItems (Duplicate is off in the desktop too) */
  private padMenu(pad: NonNullable<Pad>, anchor: HTMLElement): void {
    closeMenus();
    openMenu(
      [
        { label: t('percDefineShortcut'), run: () => void this.defineShortcut(pad, anchor) },
        { label: t('percDeletePad'), run: () => void this.host.change(`delete ${pad.pitch}`) },
      ],
      anchor,
      { label: `${pad.name} ${t('percOptions')}` },
    );
  }

  /** PercussionUtilities::editPercussionShortcut: the "Enter shortcut" dialog (EditPercussionShortcutDialog), then the
   *  drumset with the new shortcut (and the drum that had it without it) */
  private async defineShortcut(pad: NonNullable<Pad>, opener: HTMLElement): Promise<void> {
    const drums = (this.shown?.pads ?? []).filter((p): p is NonNullable<Pad> => !!p && p.pitch !== pad.pitch && !!p.shortcut);
    const chosen = await shortcutDialog(pad, drums, opener);
    if (chosen === null) return;
    await this.host.change(`shortcut ${pad.pitch} ${chosen}`.trimEnd());
  }

  /** The arrows move between the pads by the grid's rows and columns (in Edit layout between all its places, moving the
   *  swap under way), Home and End to the first and the last; Shift+F10 and the menu key open the pad's menu. */
  private onGridKey(event: KeyboardEvent): void {
    const pads = this.shown;
    if (!pads) return;
    const columns = pads.columns;
    const list = this.padsShown();
    const editing = this.mode === 'edit';
    const focusable = (at: number) => editing || !!list[at];
    // (from the pad in focus, which a click or the mouse may have moved)
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.index;
    if (focused !== undefined && this.grid.contains(document.activeElement)) this.focusIndex = Number(focused);
    if ((event.key === 'F10' && event.shiftKey) || event.key === 'ContextMenu') {
      const pad = this.mode === 'edit' ? this.editPads[this.focusIndex] : list[this.focusIndex];
      const el = this.slotAt(this.focusIndex);
      event.preventDefault();
      event.stopPropagation();
      if (pad && el && this.swapFrom < 0) this.padMenu(pad, el);
      return;
    }
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
    let target = -1;
    if (event.key in steps) {
      const step = steps[event.key];
      for (let at = this.focusIndex + step; at >= 0 && at < list.length; at += step) {
        if (focusable(at)) {
          target = at;
          break;
        }
      }
    } else if (event.key === 'Home') target = list.findIndex((_, at) => focusable(at));
    else if (event.key === 'End') target = list.length - 1 - [...list].reverse().findIndex((_, at) => focusable(list.length - 1 - at));
    else return;
    event.preventDefault();
    event.stopPropagation();
    if (target < 0) return;
    this.focusIndex = target;
    if (this.swapFrom >= 0 && this.swapByKeyboard) {
      this.swapTo = target;
      this.render();
    }
    for (const pad of this.grid.querySelectorAll<HTMLButtonElement>('button.perc-pad')) pad.tabIndex = pad.dataset.index === String(target) ? 0 : -1;
    const pad = this.slotAt(target);
    pad?.focus();
    pad?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

/** The application's shortcuts, by their key (the desktop's applicationShortcuts: every action with a shortcut) */
function applicationShortcuts(): { shortcut: string; title: string }[] {
  const list: { shortcut: string; title: string }[] = [];
  for (const [code, action] of Object.entries(ACTIONS)) {
    if (!action.k) continue;
    for (const shortcut of action.k.split(/,\s*/)) list.push({ shortcut, title: plain(actionTitle(code)) });
  }
  return list;
}

/** EditPercussionShortcutDialog with EditShortcutDialogContent and EditPercussionShortcutModel: the old shortcut, the
 *  key pressed as the new one, what else has it, Clear, Cancel and Save. Gives the shortcut to save ('' when cleared),
 *  or null when nothing is to change (Cancel, Esc, the same shortcut, or a conflict's warning cancelled). */
type Drum = Pick<NonNullable<Pad>, 'pitch' | 'name' | 'shortcut'>;
export function shortcutDialog(pad: Drum, drums: Drum[], opener: HTMLElement): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog = makeDialog('perc-shortcut-dlg', t('scEnterShortcut'));
    dialog.el.classList.add('perc-shortcut');
    const head = document.createElement('p');
    head.className = 'perc-sc-head';
    head.textContent = t('scDefinePercussion');
    const info = document.createElement('p');
    info.className = 'perc-sc-info';
    info.setAttribute('role', 'status');
    const fields = document.createElement('div');
    fields.className = 'perc-sc-fields';
    const oldLabel = document.createElement('label');
    oldLabel.textContent = t('scOld');
    oldLabel.htmlFor = 'perc-sc-old';
    const oldField = document.createElement('input');
    oldField.id = 'perc-sc-old';
    oldField.className = 'inp';
    oldField.disabled = true;
    oldField.value = pad.shortcut;
    const newLabel = document.createElement('label');
    newLabel.textContent = t('scNew');
    newLabel.htmlFor = 'perc-sc-new';
    const newField = document.createElement('input');
    newField.id = 'perc-sc-new';
    newField.className = 'inp perc-sc-new';
    newField.readOnly = true;
    newField.placeholder = t('scTypeToSet');
    fields.append(oldLabel, oldField, newLabel, newField);
    dialog.body.append(head, info, fields);

    let newShortcut = '';
    let cleared = false;
    /** The conflict found for the new shortcut: a drum's (conflictDrumPitch) or the application's */
    let conflict: { title: string; shortcut: string; pitch?: number } | null = null;
    const apps = applicationShortcuts();
    const showInfo = () => {
      info.replaceChildren();
      if (!conflict) return;
      // ("This shortcut is already assigned to: <b>%1</b>")
      const [before, after] = t('scAssignedTo', '\u0000').replace(/<\/?b>/g, '').split('\u0000');
      const b = document.createElement('b');
      b.textContent = conflict.title;
      info.append(before, b, after ?? '');
    };
    newField.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' || event.key === 'Tab') return;
      event.preventDefault();
      event.stopPropagation();
      const shortcut = shortcutOfKey(event);
      if (!shortcut || shortcut === newShortcut) return;
      newShortcut = shortcut;
      const drum = drums.find((d) => d.shortcut === shortcut);
      const app = drum ? undefined : apps.find((a) => a.shortcut === shortcut);
      conflict = drum ? { title: drum.name, shortcut, pitch: drum.pitch } : app ? { title: app.title, shortcut } : null;
      newField.value = shortcut;
      showInfo();
    });

    let result: string | null = null;
    const clear = dialogButton(t('clear'), 'btn dlg-left');
    clear.addEventListener('click', () => {
      newShortcut = '';
      conflict = null;
      cleared = true;
      newField.value = '';
      oldField.value = '';
      showInfo();
      newField.focus();
    });
    const save = dialogButton(t('save'), 'btn primary');
    save.addEventListener('click', async () => {
      // EditPercussionShortcutModel::trySave (as the desktop's: a drum without a shortcut, after Clear, keeps none; Save
      // with no key pressed clears it)
      const origin = pad.shortcut;
      if ((origin === '' && cleared) || origin === newShortcut) {
        dialog.el.close();
        return;
      }
      if (conflict) {
        const text = conflict.pitch === undefined
          ? t('scNoLongerRun', conflict.shortcut, conflict.title)
          : `${t('scAssignedTo', conflict.title)}\n\n${t('scSureAssign', pad.name)}`;
        const answer = await ask(t('scReassign', pad.name).replace(/<\/?b>/g, ''), text.replace(/<\/?b>/g, '').replace(/<br>/g, '\n'), [
          { label: t('cancel'), value: 'cancel' },
          { label: t('ok'), value: 'ok', primary: true },
        ]);
        if (answer !== 'ok') {
          dialog.el.close();
          return;
        }
      }
      result = newShortcut;
      dialog.el.close();
    });
    dialog.foot.append(clear, dialog.cancel, save);
    dialog.el.addEventListener('close', () => {
      dialog.el.remove();
      if (opener.isConnected) opener.focus();
      resolve(result);
    });
    document.body.append(dialog.el);
    dialog.el.showModal();
    newField.focus();
  });
}
