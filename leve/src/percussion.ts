// The Percussion panel (View > Percussion, O; item L9r10), downloaded when the panel first opens. It is MuseScore's
// PercussionPanel: the pads of the drumset of the note input's state (the selected staff's, or the input's), in the
// drumset's rows and columns (PercussionPanelPadListModel, leve_action_percussion in the engine), each with the drum's
// name, its keyboard shortcut and its MIDI note. In Write mode a pad writes its drum as the drum's shortcut does
// (PercussionPanelModel::writePitch: "note-action" with the pitch, the note input started): alone the next chord, with
// Shift added to the chord, with Ctrl+Shift inserted (PercussionPanelPadModel::triggerPad). Preview, Layout, Customize
// kit and each pad's menu are not here yet (items after L9r10).
import './percussion.css';
import type { EngineClient } from './engineClient';
import { t } from './i18n';
import type { PercussionPads } from './protocol';

export interface PercussionHost {
  engine: EngineClient;
  /** Waits until the engine has the score of the tab shown open; false when no score is shown. */
  ready(): Promise<boolean>;
  /** Writes the drum of `pitch` (mode 0 the next chord, 1 added to the chord, 2 inserted); false when the note input
   *  cannot write now (the score has no parts). */
  write(pitch: number, mode: 0 | 1 | 2): boolean;
  tell(text: string): void;
}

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

export class Percussion {
  readonly el: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly empty: HTMLElement;
  private readonly scroller: HTMLElement;
  private readonly controls: HTMLButtonElement[] = [];
  private shown: PercussionPads | null = null;
  private asked = 0;
  /** The pad that keeps the grid's tab stop (its place). */
  private focusIndex = 0;
  /** The pointer of the last press: a mouse press writes at once (the desktop's onPressed), a touch at its click. */
  private pressedBy = '';

  private readonly host: PercussionHost;

  constructor(host: PercussionHost) {
    this.host = host;
    this.el = document.createElement('div');
    this.el.className = 'perc';

    const bar = document.createElement('div');
    bar.className = 'perc-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', t('percussion'));
    const modes = document.createElement('div');
    modes.className = 'perc-modes';
    const write = button(t('percWrite'), 'i-pencil');
    // (Write is the only mode until Preview comes: PercussionPanelModel's WRITE, its default)
    write.setAttribute('aria-pressed', 'true');
    const preview = button(t('percPreview'), 'i-play');
    modes.append(write, preview);
    const layout = button(t('percLayout'));
    const kit = button(t('percCustomizeKit'));
    for (const off of [preview, layout, kit]) {
      const name = off.textContent ?? '';
      off.setAttribute('aria-disabled', 'true');
      off.setAttribute('aria-description', t('notYet'));
      off.title = t('notYet');
      off.addEventListener('click', () => host.tell(t('notYetOf', name)));
    }
    const side = document.createElement('div');
    side.className = 'perc-side';
    side.append(layout, kit);
    bar.append(modes, side);
    this.controls = [write, preview, layout, kit];
    this.rove(bar, this.controls);

    this.empty = document.createElement('p');
    this.empty.className = 'empty perc-empty';
    this.empty.textContent = t('percNoDrumset');

    this.scroller = document.createElement('div');
    this.scroller.className = 'perc-scroll';
    this.grid = document.createElement('div');
    this.grid.className = 'perc-grid';
    this.grid.setAttribute('role', 'group');
    this.grid.setAttribute('aria-label', t('percussion'));
    this.grid.addEventListener('keydown', (event) => this.onGridKey(event));
    this.scroller.append(this.grid);

    this.el.append(bar, this.empty, this.scroller);
    this.render();
  }

  /** The toolbar's buttons as one tab stop, Left and Right between them (the desktop's NavigationPanel). */
  private rove(bar: HTMLElement, buttons: HTMLButtonElement[]): void {
    buttons.forEach((b, i) => (b.tabIndex = i === 0 ? 0 : -1));
    bar.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (at < 0) return;
      event.preventDefault();
      const next = buttons[(at + (event.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length];
      buttons.forEach((b) => (b.tabIndex = b === next ? 0 : -1));
      next.focus();
    });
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
    this.render();
  }

  private render(): void {
    const pads = this.shown;
    const enabled = !!pads;
    this.el.classList.toggle('off', !enabled);
    this.empty.hidden = enabled;
    this.scroller.hidden = !enabled;
    // (the desktop's buttons are enabled with a drumset: PercussionPanelModel::enabled)
    for (const control of this.controls) control.disabled = !enabled;
    const hadFocus = this.grid.contains(document.activeElement);
    this.grid.replaceChildren();
    if (!pads) return;
    this.grid.style.setProperty('--perc-columns', String(pads.columns));
    if (this.focusIndex >= pads.pads.length || !pads.pads[this.focusIndex]) this.focusIndex = Math.max(0, pads.pads.findIndex(Boolean));
    pads.pads.forEach((pad, index) => {
      if (!pad) {
        const slot = document.createElement('div');
        slot.className = 'perc-pad perc-empty-pad';
        slot.setAttribute('aria-hidden', 'true');
        this.grid.append(slot);
        return;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'perc-pad';
      b.dataset.pitch = String(pad.pitch);
      b.dataset.index = String(index);
      b.tabIndex = index === this.focusIndex ? 0 : -1;
      // (PercussionPanelPad's accessible name and description: the name, then "MIDI %1" and "Shortcut %1")
      b.setAttribute('aria-description', [t('percMidi', pad.pitch), pad.shortcut ? t('percShortcut', pad.shortcut) : ''].filter(Boolean).join(', '));
      const name = document.createElement('span');
      name.className = 'perc-name';
      name.textContent = pad.name;
      const foot = document.createElement('span');
      foot.className = 'perc-foot';
      foot.setAttribute('aria-hidden', 'true');
      const key = document.createElement('span');
      key.className = 'perc-key';
      key.textContent = pad.shortcut;
      const midi = document.createElement('span');
      midi.className = 'perc-midi';
      midi.append(icon('i-n4'), document.createTextNode(String(pad.pitch)));
      foot.append(key, midi);
      b.append(name, foot);
      b.addEventListener('pointerdown', (event) => {
        this.pressedBy = event.pointerType;
        if (event.pointerType !== 'mouse' || event.button !== 0) return;
        // (the desktop writes on the press, and keeps the focus where it was: focusNotation false)
        event.preventDefault();
        this.trigger(pad.pitch, index, event);
      });
      b.addEventListener('click', (event) => {
        // A mouse wrote at its press; the keyboard (Enter, Space) and a touch write here
        const byMouse = this.pressedBy === 'mouse';
        this.pressedBy = '';
        if (byMouse && event.detail > 0) return;
        this.trigger(pad.pitch, index, event);
      });
      this.grid.append(b);
    });
    if (hadFocus) this.padAt(this.focusIndex)?.focus();
  }

  private padAt(index: number): HTMLButtonElement | null {
    return this.grid.querySelector<HTMLButtonElement>(`.perc-pad[data-index="${index}"]`);
  }

  /** PercussionPanelPadModel::triggerPad: Shift with Ctrl (or Cmd) inserts, Shift adds to the chord. */
  private trigger(pitch: number, index: number, event: MouseEvent): void {
    this.focusIndex = index;
    for (const pad of this.grid.querySelectorAll<HTMLButtonElement>('button.perc-pad')) pad.tabIndex = pad.dataset.index === String(index) ? 0 : -1;
    const mode = event.shiftKey ? (event.ctrlKey || event.metaKey ? 2 : 1) : 0;
    this.host.write(pitch, mode);
  }

  /** The arrows move between the pads by the grid's rows and columns, Home and End to the first and the last. */
  private onGridKey(event: KeyboardEvent): void {
    const pads = this.shown;
    if (!pads) return;
    const columns = pads.columns;
    // (from the pad in focus, which a click or the mouse may have moved)
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.index;
    if (focused !== undefined && this.grid.contains(document.activeElement)) this.focusIndex = Number(focused);
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
    let target = -1;
    if (event.key in steps) {
      const step = steps[event.key];
      for (let at = this.focusIndex + step; at >= 0 && at < pads.pads.length; at += step) {
        if (pads.pads[at]) {
          target = at;
          break;
        }
      }
    } else if (event.key === 'Home') target = pads.pads.findIndex(Boolean);
    else if (event.key === 'End') target = pads.pads.length - 1 - [...pads.pads].reverse().findIndex(Boolean);
    else return;
    event.preventDefault();
    event.stopPropagation();
    if (target < 0) return;
    this.focusIndex = target;
    for (const pad of this.grid.querySelectorAll<HTMLButtonElement>('button.perc-pad')) pad.tabIndex = pad.dataset.index === String(target) ? 0 : -1;
    const pad = this.padAt(target);
    pad?.focus();
    pad?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}
