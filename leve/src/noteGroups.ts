// "Beam groups" of "Create time signature" (item L10g10): MuseScore's NoteGroups (src/palette/widgets/noteGroups.cpp,
// note_groups.ui) and its three NoteGroupsExampleViews. The signature's eighths, 16ths and 32nds, drawn by the engine
// (leve_action_note_groups) on white paper; a note clicked starts a beam there or joins it to the one before
// (noteClicked), an icon of the Beam selector dropped on a note sets that beam (beamPropertyDropped), "Also change
// shorter notes" does the same to the shorter notes at its time, and Reset goes back to the groups the signature came
// with. Add takes these groups (TimeDialog::addClicked: groups->groups()).
// Beyond the desktop, for the keyboard and a finger: the arrows move from note to note in an example, Enter and Space
// click the note, and a Beam selector's icon clicked (or Enter on it) sets its beam on that note; under a finger, a tap
// takes the nearest note.
import { drawPage } from './draw';
import { button } from './dialog';
import type { EngineClient } from './engineClient';
import type { CellDragHost, ScorePoint } from './cellDrag';
import type { PageFont } from './protocol';

export interface NoteGroupsHost {
  engine: EngineClient;
  fontsReady(fonts: PageFont[]): Promise<void>;
  /** A command of the editors (leve_action_sig_editor) */
  sigEditor(command: string): Promise<Record<string, unknown> | null>;
  /** Where a Beam selector's icon goes when it is not over an example: the score's drop */
  drag: CellDragHost;
  /** NoteGroups' texts (its context) and the actions' names (the beams' icons) */
  tr(source: string): string;
  action(code: string): string;
}

/** The examples: view8, view16 and view32, and their labels */
const VIEWS = ['1/8', '1/16', '1/32'] as const;
/** The Beam selector's icons (iconPalette), in its order: the beam mode each sets on a note dropped on */
export const BEAM_ICONS = ['beam-join', 'beam-break-left', 'beam-break-inner-8th', 'beam-break-inner-16th'] as const;
/** A note's BeamMode as the engine gives it, by its icon's action (AUTO joins, BEGIN breaks left...) */
const MODE_ACTIONS: Record<number, string> = { 0: 'beam-join', 2: 'beam-break-left', 3: 'beam-break-inner-8th', 4: 'beam-break-inner-16th' };
/** Under a finger the examples are drawn larger, for the notes to be hit */
const TOUCH_SCALE = 1.5;

const coarse = matchMedia('(pointer: coarse)');

interface View {
  box: HTMLElement;
  canvas: HTMLCanvasElement;
  status: HTMLElement;
  notes: [number, number, number, number, number][];
  /** The note with the keyboard's focus */
  focus: number;
  /** The note an icon is dragged over (NoteGroupsExampleView::setDropTarget), or -1 */
  target: number;
}

export class NoteGroups {
  readonly el: HTMLElement;
  /** Where the page puts the Beam selector's icons (a palette of the editors' tree) */
  readonly selector: HTMLElement;
  /** The Beam selector's icons dragged: to a note of an example, or else to the score */
  readonly dropHost: CellDragHost;
  private readonly host: NoteGroupsHost;
  private readonly which: number;
  private readonly views: View[];
  private readonly shorter: HTMLInputElement;
  private readonly reset: HTMLButtonElement;
  /** The example last focused, whose note a Beam selector's icon clicked takes */
  private last = 0;
  /** The examples drawn in order; one more drawing asked while busy is done after */
  private drawing: Promise<void> = Promise.resolve();
  private enabled = true;
  private pending: Promise<void> = Promise.resolve();

  constructor(host: NoteGroupsHost, which: number) {
    this.host = host;
    this.which = which;
    const tr = host.tr;
    this.el = document.createElement('section');
    this.el.className = 'ng';
    const title = document.createElement('h4');
    title.className = 'ng-title';
    title.id = `ng-title-${which}`;
    title.textContent = tr('Beam groups');
    this.el.setAttribute('aria-labelledby', title.id);

    // The Beam selector and "Also change shorter notes"
    const top = document.createElement('div');
    top.className = 'ng-top';
    this.selector = document.createElement('div');
    this.selector.className = 'ng-selector';
    const shorterLabel = document.createElement('label');
    shorterLabel.className = 'dlg-check';
    this.shorter = document.createElement('input');
    this.shorter.type = 'checkbox';
    this.shorter.id = `ng-shorter-${which}`;
    const shorterText = document.createElement('span');
    shorterText.textContent = tr('Also change shorter notes');
    shorterLabel.append(this.shorter, shorterText);
    top.append(this.selector, shorterLabel);

    // The three examples, each with its label; a box that scrolls sideways when the example is wider
    const examples = document.createElement('div');
    examples.className = 'ng-examples';
    this.views = VIEWS.map((label, view) => {
      const name = document.createElement('span');
      name.className = 'ng-label';
      name.id = `ng-label-${which}-${view}`;
      name.textContent = tr(label);
      const box = document.createElement('div');
      box.className = 'ng-box';
      const canvas = document.createElement('canvas');
      canvas.className = 'ng-canvas';
      canvas.tabIndex = 0;
      canvas.setAttribute('role', 'img');
      const status = document.createElement('p');
      status.className = 'mp-canvas-status';
      status.id = `ng-status-${which}-${view}`;
      status.setAttribute('role', 'status');
      canvas.setAttribute('aria-labelledby', `${title.id} ${name.id} ${status.id}`);
      box.append(canvas);
      examples.append(name, box, status);
      const v: View = { box, canvas, status, notes: [], focus: 0, target: -1 };
      this.listen(v, view);
      return v;
    });

    const row = document.createElement('div');
    row.className = 'mp-buttons ng-buttons';
    this.reset = button(tr('Reset'), 'btn');
    this.reset.title = tr('Reset note grouping');
    this.reset.addEventListener('click', () => void this.command(`groups-reset ${which}`));
    row.append(this.reset);
    this.el.append(title, top, examples, row);

    this.dropHost = {
      pointAt: (x, y) => {
        for (const [view, v] of this.views.entries()) {
          const r = v.canvas.getBoundingClientRect();
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return { page: -1 - view, x: x - r.left, y: y - r.top };
        }
        return host.drag.pointAt(x, y);
      },
      preview: async (at: ScorePoint | null, source: string, keys: number) => {
        const view = at && at.page < 0 ? -1 - at.page : -1;
        // (dragMoveEvent: the note under the icon is the drop target)
        for (const [index, v] of this.views.entries()) {
          const target = index === view && at ? this.noteAt(v, at.x, at.y, false) : -1;
          if (v.target !== target) {
            v.target = target;
            this.draw(index);
          }
        }
        if (view >= 0) {
          await host.drag.preview(null, source, keys);
          return this.views[view].target >= 0;
        }
        return host.drag.preview(at, source, keys);
      },
      drop: (at: ScorePoint, source: string, keys: number) => {
        if (at.page >= 0) {
          host.drag.drop(at, source, keys);
          return;
        }
        const view = -1 - at.page;
        const v = this.views[view];
        const note = v ? this.noteAt(v, at.x, at.y, false) : -1;
        for (const [index, other] of this.views.entries()) {
          if (other.target < 0) continue;
          other.target = -1;
          if (index !== view || note < 0) this.draw(index);
        }
        if (note >= 0) {
          v.focus = note;
          void this.beam(view, note, Number(source.split(' ')[2]));
        }
      },
    };
    coarse.addEventListener('change', () => this.drawAll());
  }

  /** NoteGroups::setSig: the signature Z/N with its texts, and the groups of the cell `cell` of TimeDialog's palette
   *  (paletteChanged), or -1: the signature's own (a field changed) */
  async set(z: number, n: number, cell: number, zText: string, nText: string): Promise<void> {
    for (const v of this.views) v.focus = 0;
    await this.command(`groups-set ${this.which} ${z} ${n} ${cell}\t${zText}\t${nText}`);
  }

  /** TimeDialog::paletteChanged's groups->setEnabled: off for a cell that is not a time signature */
  setEnabled(on: boolean): void {
    this.enabled = on;
    this.el.classList.toggle('ng-off', !on);
    this.shorter.disabled = !on;
    this.reset.disabled = !on;
    for (const v of this.views) v.canvas.tabIndex = on ? 0 : -1;
  }

  /** The Beam selector's icon `icon` clicked or chosen with the keyboard: its beam on the note focused last */
  applyIcon(icon: number): void {
    const v = this.views[this.last];
    if (!this.enabled || !v?.notes.length) return;
    void this.beam(this.last, Math.min(v.focus, v.notes.length - 1), icon);
  }

  /** A command for the engine, after the ones before it; the examples drawn again when it changed them */
  private command(command: string): Promise<void> {
    this.pending = this.pending.then(async () => {
      if (await this.host.sigEditor(command)) await this.drawAll();
    });
    return this.pending;
  }

  /** Item L10h5: the examples of the groups the engine has already (the time signature's dialog set them) */
  refresh(): Promise<void> {
    return this.drawAll();
  }

  /** Item L10h5: groups->groups(), as the action "time-signature-properties" takes them */
  async nodes(): Promise<string> {
    await this.pending;
    return String((await this.host.sigEditor(`groups-nodes ${this.which}`))?.nodes ?? '');
  }

  /** The commands sent so far done (Add takes the groups after them) */
  settled(): Promise<void> {
    return this.pending;
  }

  private async beam(view: number, note: number, icon: number): Promise<void> {
    if (!(icon >= 0 && icon < BEAM_ICONS.length)) return;
    await this.command(`groups-beam ${this.which} ${view} ${note} ${icon} ${this.shorter.checked ? 1 : 0}`);
  }

  private drawAll(): Promise<void> {
    for (let view = 0; view < this.views.length; view += 1) this.draw(view);
    return this.drawing;
  }

  /** The example `view` drawn again, after the ones asked before */
  private draw(view: number): void {
    this.drawing = this.drawing.then(() => this.paint(view)).catch((error: unknown) => console.error('beam groups:', error));
  }

  private async paint(view: number): Promise<void> {
    const v = this.views[view];
    const scale = coarse.matches ? TOUCH_SCALE : 1;
    const result = await this.host.engine
      .request('noteGroups', { which: this.which, view, scale, target: v.target })
      .catch(() => null);
    if (!result) return;
    await this.host.fontsReady(result.fonts);
    const [width, height] = result.noteGroups.size;
    const ratio = Math.max(1, Math.ceil(window.devicePixelRatio || 1));
    v.canvas.width = Math.round(width * ratio);
    v.canvas.height = Math.round(height * ratio);
    v.canvas.style.width = `${width}px`;
    v.canvas.style.height = `${height}px`;
    const ctx = v.canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, v.canvas.width, v.canvas.height);
    drawPage(ctx, result.page, ratio, 0, 0);
    v.notes = result.noteGroups.notes;
    // (the notes' centres, for the tests)
    v.canvas.dataset.notes = v.notes.map(([x, y, w, h]) => `${Math.round(x + w / 2)},${Math.round(y + h / 2)}`).join(' ');
    if (v.focus >= v.notes.length) v.focus = Math.max(0, v.notes.length - 1);
    this.ring(view);
    this.describe(view);
  }

  /** The keyboard's note, ringed in the jacket's cobalt while the example has the focus */
  private ring(view: number): void {
    const v = this.views[view];
    const note = v.notes[v.focus];
    if (!note || document.activeElement !== v.canvas || !v.canvas.matches(':focus-visible')) return;
    const ctx = v.canvas.getContext('2d');
    if (!ctx) return;
    const ratio = v.canvas.width / (parseFloat(v.canvas.style.width) || v.canvas.width);
    const [x, y, w, h] = note;
    const pad = 3;
    ctx.save();
    ctx.scale(ratio, ratio);
    ctx.strokeStyle = getComputedStyle(v.canvas).getPropertyValue('--jacket').trim() || '#1f3e9e';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - pad, y - pad, w + 2 * pad, h + 2 * pad);
    ctx.restore();
  }

  /** What a screen reader hears of the example: the note focused, of how many, and its beam */
  private describe(view: number): void {
    const v = this.views[view];
    const note = v.notes[v.focus];
    v.status.textContent = note ? `${v.focus + 1}/${v.notes.length} · ${this.host.action(MODE_ACTIONS[note[4]] ?? 'beam-join')}` : '0';
    v.status.dataset.modes = v.notes.map((n) => n[4]).join(' ');
  }

  /** The note under a point of the example (NoteGroupsExampleView: elementsAt), or -1; under a finger, the nearest one
   *  in its column (half way to the next note on each side) */
  private noteAt(v: View, x: number, y: number, touch: boolean): number {
    const slack = 2;
    const hit = v.notes.findIndex(([nx, ny, w, h]) => x >= nx - slack && x <= nx + w + slack && y >= ny - slack && y <= ny + h + slack);
    if (hit >= 0 || !touch || !v.notes.length) return hit;
    let best = -1;
    let distance = Infinity;
    v.notes.forEach(([nx, , w], index) => {
      const d = Math.abs(x - (nx + w / 2));
      if (d < distance) {
        distance = d;
        best = index;
      }
    });
    const [bx, , bw] = v.notes[best];
    const centre = bx + bw / 2;
    const neighbour = v.notes[best + (x < centre ? -1 : 1)];
    const reach = neighbour ? Math.abs(neighbour[0] + neighbour[2] / 2 - centre) / 2 : 24;
    return distance <= Math.max(reach, bw) ? best : -1;
  }

  /** The example's pointer and keys */
  private listen(v: View, view: number): void {
    // (a press that scrolls the example sideways with the mouse, as ExampleView's drag, is not a click)
    let press: { id: number; x: number; scroll: number; moved: boolean; type: string } | null = null;
    v.canvas.addEventListener('pointerdown', (event) => {
      if (!this.enabled || (event.pointerType === 'mouse' && event.button !== 0)) return;
      this.last = view;
      press = { id: event.pointerId, x: event.clientX, scroll: v.box.scrollLeft, moved: false, type: event.pointerType };
      if (event.pointerType === 'mouse') {
        event.preventDefault();
        v.canvas.focus({ preventScroll: true });
        v.canvas.setPointerCapture(event.pointerId);
      }
    });
    v.canvas.addEventListener('pointermove', (event) => {
      if (!press || press.id !== event.pointerId) return;
      const dx = event.clientX - press.x;
      if (Math.abs(dx) > 4) press.moved = true;
      if (press.type === 'mouse' && press.moved) v.box.scrollLeft = press.scroll - dx;
    });
    v.canvas.addEventListener('pointercancel', () => (press = null));
    v.canvas.addEventListener('pointerup', (event) => {
      const pressed = press;
      press = null;
      if (!pressed || pressed.id !== event.pointerId || pressed.moved || !this.enabled) return;
      const note = this.noteAt(v, event.offsetX, event.offsetY, pressed.type === 'touch');
      if (note < 0) return;
      v.focus = note;
      void this.command(`groups-click ${this.which} ${view} ${note} ${this.shorter.checked ? 1 : 0}`);
    });
    v.canvas.addEventListener('focus', () => {
      this.last = view;
      this.ring(view);
      this.describe(view);
    });
    v.canvas.addEventListener('blur', () => this.draw(view));
    v.canvas.addEventListener('keydown', (event) => {
      if (!this.enabled || event.altKey || event.ctrlKey || event.metaKey || !v.notes.length) return;
      const last = v.notes.length - 1;
      let to = -1;
      if (event.key === 'ArrowRight') to = Math.min(last, v.focus + 1);
      else if (event.key === 'ArrowLeft') to = Math.max(0, v.focus - 1);
      else if (event.key === 'Home') to = 0;
      else if (event.key === 'End') to = last;
      else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        void this.command(`groups-click ${this.which} ${view} ${v.focus} ${this.shorter.checked ? 1 : 0}`);
        return;
      } else return;
      event.preventDefault();
      event.stopPropagation();
      v.focus = to;
      const [x, , w] = v.notes[to];
      if (x < v.box.scrollLeft || x + w > v.box.scrollLeft + v.box.clientWidth) v.box.scrollLeft = x - v.box.clientWidth / 2;
      this.draw(view);
    });
  }
}
