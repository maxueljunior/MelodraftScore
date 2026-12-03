// The Braille panel (View > Braille, item L3f), downloaded when the panel first opens, with the engine's braille part
// and liblouis's tables. It is MuseScore's BrailleView: a text area with the selected measure in braille
// (NotationBraille, tools/leve/engine/levebraille.cpp), where a cursor moved on an element selects it in the score,
// and keys pressed in it go to the engine joined as the desktop's view joins them ("Ctrl+Left"): in navigation mode
// the moves. The text area is the desktop's (an editable text whose keys are all taken: the text never changes), so a
// screen reader reads it and its cursor as there; the current item is also marked behind it, for who sees the panel.
// Item L3f2: N turns the six-key input mode on and off, with the note input (the cursor goes green, as the desktop's):
// F, D, S and J, K, L are the dots 1, 2, 3 and 4, 5, 6 of a braille cell, pressed together, and what they write is
// entered in the score; Delete deletes the selection. Item L3f4: without a selection, the note input starts at the
// first note or rest of the view, and what an edit could not do is shown (editErrors.ts).
import './braille.css';
import { errorsState, showErrors } from './editErrors';
import type { EngineClient } from './engineClient';
import { t } from './i18n';
import type { BrailleChange, BraillePrefs, BrailleText, PartOp, PlayState, SelectionState, ShownNotation } from './protocol';

export interface BrailleHost {
  engine: EngineClient;
  /** Waits until the engine has the score of the tab shown open; false when no score is shown. */
  ready(): Promise<boolean>;
  /** The notation shown: a number that changes each time another one is shown; null when none is shown. */
  notation(): number | null;
  /** A reply that changed the selection, for the page to show (and hear) as a click's. */
  selected(reply: { selection: SelectionState; play: PlayState | null }): void;
  /** Item L3f2: keys changed the score: the op to keep (done again when the engine opens the score again), and the
   *  notation as it is now, to draw again (item L9b: its pages the layouts laid out; with no op, keys that did not
   *  change the score but laid pages out). */
  edited(edit: { op: PartOp | null; shown: ShownNotation }): void;
  /** Preferences > Braille (item L3f3): "Braille table for lyrics", as the desktop keeps it, and "Interval direction". */
  prefs(): BraillePrefs;
  /** Item L3f4: where the note input starts without a selection (ScoreView.noteInputView). */
  view(): string;
  tell(text: string): void;
}

/** BrailleView.qml's keyMap: the keys it names, by the browser's KeyboardEvent.code. Every other key is taken too
 *  (Keys.onShortcutOverride), and joined as "undefined", as there. */
function keyName(event: KeyboardEvent): string {
  const code = event.code;
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return code.slice(6);
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  const names: Record<string, string> = {
    Space: 'Space',
    ArrowRight: 'Right',
    ArrowLeft: 'Left',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    Home: 'Home',
    End: 'End',
    Delete: 'Delete',
    Escape: 'Escape',
    Minus: 'Minus',
    NumpadSubtract: 'Minus',
    NumpadAdd: 'Plus',
  };
  if (names[code]) return names[code];
  // Qt's Key_Plus is the "+" character (Shift and "=" on a US keyboard)
  if (event.key === '+') return 'Plus';
  return 'undefined';
}

const MODIFIERS = new Set(['Shift', 'Alt', 'Control', 'Meta', 'AltGraph', 'CapsLock']);
const ARROWS = new Set(['Left', 'Right', 'Up', 'Down']);

export class Braille {
  readonly el: HTMLElement;
  private readonly area: HTMLTextAreaElement;
  private readonly mirror: HTMLElement;
  private readonly state: HTMLElement;
  private shown: BrailleText = { text: '', start: -1, end: -1, mode: 1 };
  private mode: 1 | 2 = 1;
  private started: Promise<boolean> | null = null;
  private notationSeen: number | null = null;
  /** The last cursor position told to the engine (NotationBraille::setCursorPosition keeps its own). */
  private cursorSent = -1;
  /** BrailleView.qml's keys_pressed and keys_buffer. */
  private pressed = 0;
  private buffer = '';
  private queue: Promise<unknown> = Promise.resolve();

  private readonly host: BrailleHost;

  constructor(host: BrailleHost) {
    this.host = host;
    this.el = document.createElement('div');
    this.el.className = 'br';
    this.el.innerHTML = `<p class="br-mode"><span class="br-led" aria-hidden="true"></span><span class="br-mode-name"></span></p>
<div class="br-sheet"><div class="br-mirror" aria-hidden="true"></div><textarea class="br-text" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" wrap="soft"></textarea></div>
<p class="br-state" role="status"></p>
<p class="br-hint"></p>`;
    this.area = this.el.querySelector('.br-text')!;
    this.mirror = this.el.querySelector('.br-mirror')!;
    this.state = this.el.querySelector('.br-state')!;
    this.showMode(1);
    this.area.addEventListener('keydown', (event) => this.keyDown(event));
    this.area.addEventListener('keyup', (event) => this.keyUp(event));
    // The panel reached from the keyboard (Tab): its cursor goes to the current item's end (BrailleView's
    // NavigationControl, onActiveChanged); a click puts it where it clicks
    let pointer = false;
    this.area.addEventListener('pointerdown', () => (pointer = true));
    this.area.addEventListener('focus', () => {
      const { start, end } = this.shown;
      if (!pointer && start !== -1 && end !== -1) {
        const at = Math.min(end, this.area.value.length);
        this.area.setSelectionRange(at, at);
      }
      pointer = false;
    });
    this.area.addEventListener('blur', () => {
      this.pressed = 0;
      this.buffer = '';
    });
    // The text never changes: what would write in it (typing, pasting, dropping, cutting) is refused
    this.area.addEventListener('beforeinput', (event) => event.preventDefault());
    this.area.addEventListener('drop', (event) => event.preventDefault());
    // onCursorPositionChanged: a click, an arrow or the engine moving it
    document.addEventListener('selectionchange', () => {
      if (document.activeElement === this.area) this.cursorMoved();
    });
  }

  /** The panel opened, or came back: what it shows. The desktop's NotationBraille does nothing while the panel is
   *  closed, so it shows what it showed before (the welcome at first); the elements of another notation shown meanwhile
   *  are forgotten. */
  open(): void {
    if (!this.started) {
      this.started = this.request(3).then(
        (ok) => {
          if (ok) this.notationSeen = this.host.notation();
          return ok;
        },
        () => false,
      );
      return;
    }
    void this.started.then((ok) => {
      if (!ok) return;
      const notation = this.host.notation();
      if (notation === this.notationSeen) return;
      this.notationSeen = notation;
      return this.request(2);
    });
  }

  /** The selection changed in the score (not by the panel): NotationBraille::doBraille. */
  selectionChanged(): void {
    if (!this.started) return;
    void this.started.then((ok) => ok && this.request(0));
  }

  /** The notation shown changed, or was edited (the page's panels look at it again). */
  notationChanged(): void {
    if (!this.started) return;
    void this.started.then((ok) => {
      if (!ok) return;
      const notation = this.host.notation();
      const other = notation !== this.notationSeen;
      this.notationSeen = notation;
      return this.request(other ? 2 : 1);
    });
  }

  /** Item L3f3: Preferences > Braille changed. The panel started hears of it in its turn (the keys after it read the
   *  new direction); the text shown stays until the panel converts a measure again, as on the desktop. */
  preferencesChanged(): void {
    if (!this.started) return;
    void this.started.then(async (ok) => {
      if (ok) await this.run(() => this.host.engine.request('braillePreferences', { prefs: this.host.prefs() })).catch(() => {});
    });
  }

  /** One request at a time, in order, with the score of the tab shown in the engine. */
  private run<T>(work: () => Promise<T>): Promise<T> {
    const done = this.queue.then(work);
    this.queue = done.catch(() => {});
    return done;
  }

  private request(change: BrailleChange): Promise<boolean> {
    const first = !this.shown.text && change === 3;
    if (first) this.setState(t('brLoading'));
    // Another notation: its panel has its own cursor (item L7f: a tab's score comes back with its own panel)
    if (change === 2) this.cursorSent = -1;
    return this.run(async () => {
      if (!(await this.host.ready())) return false;
      try {
        const text = await this.host.engine.request('braille', { change, prefs: this.host.prefs() });
        this.setState('');
        this.show(text);
        return true;
      } catch (error) {
        this.setState(t('brFailed', error instanceof Error ? error.message : String(error)));
        if (first) this.started = null;
        throw error;
      }
    });
  }

  private setState(text: string): void {
    this.state.textContent = text;
    this.state.hidden = !text;
    this.el.classList.toggle('br-loading', text === t('brLoading'));
  }

  /** The mode (item L3f2): its name over the text, which also names the text area (BrailleView's NavigationControl),
   *  its hint, and the cursor's color (NotationBraille::setMode: green in the six-key input mode). */
  private showMode(mode: 1 | 2): void {
    this.mode = mode;
    const name = t(mode === 2 ? 'brInput' : 'brNavigation');
    this.el.classList.toggle('br-input', mode === 2);
    this.el.querySelector('.br-mode-name')!.textContent = name;
    this.el.querySelector('.br-hint')!.textContent = t(mode === 2 ? 'brInputHint' : 'brHint');
    this.area.setAttribute('aria-label', `${t('braille')}: ${name}`);
  }

  /** The engine's text: the text area's, with the current item marked; when the item moved and the text area has the
   *  focus, its cursor goes to the item's end (BrailleView's onCurrentItemChanged). */
  private show(text: BrailleText): void {
    const before = this.shown;
    this.shown = text;
    if (text.mode !== this.mode) this.showMode(text.mode);
    if (this.area.value !== text.text) {
      this.area.value = text.text;
      // (a new text puts the cursor at its start, as Qt's text area does)
      if (document.activeElement === this.area) this.area.setSelectionRange(0, 0);
    }
    this.drawMirror();
    const moved = before.start !== text.start || before.end !== text.end;
    if (moved && text.start !== -1 && text.end !== -1 && document.activeElement === this.area) {
      const at = Math.min(text.end, this.area.value.length);
      this.area.setSelectionRange(at, at);
    }
  }

  /** The text behind the text area, the current item in a mark (the item's characters, its end included as the
   *  engine counts it, BrailleEngravingItemList::getItem). */
  private drawMirror(): void {
    const { text, start, end } = this.shown;
    this.mirror.replaceChildren();
    if (start < 0 || end < start || start >= text.length) {
      this.mirror.textContent = text;
    } else {
      const stop = Math.min(text.length, end + 1);
      const mark = document.createElement('mark');
      mark.textContent = text.slice(start, stop);
      this.mirror.append(text.slice(0, start), mark, text.slice(stop));
    }
    // A last line, for the cursor after a last line break
    this.mirror.append('\n');
  }

  /** onCursorPositionChanged: the engine selects what the cursor is on (NotationBraille::setCursorPosition). */
  private cursorMoved(): void {
    const pos = this.area.selectionDirection === 'backward' ? this.area.selectionStart : this.area.selectionEnd;
    if (pos === this.cursorSent) return;
    this.cursorSent = pos;
    void this.run(async () => {
      if (!(await this.host.ready())) return;
      const result = await this.host.engine.request('brailleCursor', { pos });
      this.show(result.braille);
      if (result.selection) this.host.selected(result.selection);
    }).catch(() => {});
  }

  /** Keys.onPressed: each key but the modifiers counts; the arrows alone move the cursor (the text area's own), and
   *  every other key is joined to the ones pressed with it. Tab leaves the panel, as there. */
  private keyDown(event: KeyboardEvent): void {
    if (event.key === 'Tab' || event.key === 'F6') return;
    // The app's shortcuts do not run while the panel has the focus (Keys.onShortcutOverride takes every key)
    event.stopPropagation();
    if (MODIFIERS.has(event.key)) return;
    if (event.repeat) this.keyUp(event, true);
    this.pressed += 1;
    // Qt's modifiers, compared whole: a key with two of them gets no prefix
    const modifiers = (event.shiftKey ? 1 : 0) + (event.altKey ? 2 : 0) + (event.ctrlKey || event.metaKey ? 4 : 0);
    const prefix = modifiers === 1 ? 'Shift+' : modifiers === 2 ? 'Alt+' : modifiers === 4 ? 'Ctrl+' : '';
    const keys = prefix + keyName(event);
    if (ARROWS.has(keys)) return;
    // (the browser's own keys, such as F5 or F12, stay the browser's)
    if (!/^F\d+$/.test(event.key)) event.preventDefault();
    this.buffer += (this.buffer ? '+' : '') + keys;
  }

  /** Keys.onReleased: with the last key up, the keys go to the engine together (NotationBraille::setKeys). */
  private keyUp(event: KeyboardEvent, repeat = false): void {
    if (!repeat) event.stopPropagation();
    if (MODIFIERS.has(event.key) || event.key === 'Tab' || event.key === 'F6') return;
    this.pressed -= 1;
    if (this.pressed > 0) return;
    const keys = this.buffer;
    this.buffer = '';
    this.pressed = 0;
    if (keys) this.sendKeys(keys);
  }

  private sendKeys(keys: string): void {
    void this.run(async () => {
      if (!(await this.host.ready())) return;
      const result = await this.host.engine.request('brailleKeys', { keys, view: this.host.view(), errors: errorsState() });
      if (!result) return;
      // The score drawn again first, then its selection over it
      if (result.edit) this.host.edited(result.edit);
      this.show(result.braille);
      this.host.selected(result.selection);
      // What the desktop says to the screen reader (accessibilityController()->announce)
      const announce = result.announce;
      if (announce === 'input' || announce === 'navigation') this.host.tell(t(announce === 'input' ? 'brInput' : 'brNavigation'));
      else if (announce.startsWith('tuplet ')) this.host.tell(t('brTuplet', announce.slice(7)));
      // Item L3f4: what the edits could not do (NotationInteraction::checkAndShowError)
      showErrors(result.errors);
    }).catch(() => {});
  }
}
