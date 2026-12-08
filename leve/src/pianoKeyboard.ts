// View > Piano keyboard (P), item L9k: MuseScore's PianoKeyboardPanel (PianoKeyboardPanel.qml, PianoKeyboardView and
// PianoKeyboardController, src/notationscene/qml/MuseScore/NotationScene/pianokeyboard/), downloaded when it first opens.
// A band under the score (the desktop's dock at the bottom). The keys are drawn as PianoKeyboardView paints them, in the
// app's inks: the keys of the selection's notes marked, the other notes of their chords lighter, a key pressed darker;
// the notes a MIDI key entered are marked as pressed. A key pressed sends a note on (velocity 80) and its release a note
// off to the notation's MIDI input, the way a MIDI keyboard's keys go (midiInput.ts: MidiNoteInput.pianoKey), so in the
// note input they write notes and out of it they are heard; dragged over the keys, each key it reaches is pressed in
// turn. The wheel moves the keys sideways, Ctrl and the wheel (or two fingers, PinchArea) changes their width. The menu
// is the panel's context menu (View: the key width, Large, Normal and Small, and the number of keys, 128 to 25).
// Departures, for the browser (docs/LEVE-REGISTRO.md, L9k): the scroll bar is a small picture of the whole keyboard over
// the keys with the part shown outlined, that a press or a drag moves; the keys open centred on middle C; and the keys
// are reached with the keyboard too (the arrows choose a key, Enter or Space press it), which the desktop's are not.
import './pianoKeyboard.css';
import { lang, t } from './i18n';
import { closeMenus, openMenu, type MenuNode } from './menus';
import { PIANO_OCTAVES, PIANO_TEXTS } from './pianoData';
import {
  DEFAULT_NUMBER_OF_KEYS,
  KeyState,
  LARGE_KEY_WIDTH_SCALING,
  NORMAL_KEY_WIDTH_SCALING,
  NUMBERS_OF_KEYS,
  SMALL_KEY_WIDTH_SCALING,
  clampScroll,
  isBlackKey,
  keyAt,
  keyState,
  layoutKeys,
  mixed,
  roundedScaling,
  scaled,
  type KeyLayout,
  type PianoMarks,
  type RGB,
  type Rect,
} from './pianoLayout';

const css = ([r, g, b]: RGB) => `rgb(${r} ${g} ${b})`;

/** The inks (style.css): the keyboard's bed is the app's ink (the desktop's 36, 36, 39) and its accent the cobalt; on
 *  the black keys a lighter cobalt, which the dark cobalt would not show on them (the desktop's accent is light). */
const BED: RGB = [13, 17, 32];
const ACCENT: RGB = [31, 62, 158];
const BLACK_ACCENT: RGB = [96, 128, 232];
const WHITE: RGB = [255, 255, 255];
const BLACK_TOP: RGB = [78, 78, 78];
const BLACK_BOTTOM: RGB = [56, 56, 58];

/** PianoKeyboardView::updateKeyStateColors, and the opacity of the accent on a white key (its octave label is white
 *  from 0.8: the ink is under 4.5:1 there). */
function stateColors(fromMidi: boolean) {
  const whiteOpacity = [0, 0.25, fromMidi ? 0.8 : 0.5, 0.8];
  const blackOpacity = [0, 0.4, 0.8, 1];
  return {
    whiteOpacity,
    white: whiteOpacity.map((o) => css(mixed(WHITE, ACCENT, o))),
    blackTop: blackOpacity.map((o) => css(mixed(BLACK_TOP, BLACK_ACCENT, o))),
    blackBottom: blackOpacity.map((o) => css(mixed(BLACK_BOTTOM, BLACK_ACCENT, o))),
  };
}

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
/** The name of a key, for the keyboard's focus ("C4" as the octave labels, translated; the others by their letters). */
export const keyName = (key: number): string =>
  key % 12 === 0 ? PIANO_OCTAVES[key / 12][lang] : `${NAMES[key % 12]}${Math.floor(key / 12) - 1}`;

export interface PianoHost {
  /** A key pressed (true) or released: MidiNoteInput.pianoKey. */
  key(key: number, pressed: boolean): void;
  /** Item L9k2: the key under the mouse changed (null: none), PianoKeyboardController::setHoveredKey. */
  hover(key: number | null): void;
  /** pianoKeyboard/numberOfKeys, kept with the preferences. */
  numberOfKeys(): number;
  setNumberOfKeys(count: number): void;
  /** The band closed by its own button (toggle-piano-keyboard). */
  close(): void;
}

const coarse = matchMedia('(pointer: coarse)');
/** For every pixel scrolled with Ctrl, the zoom's factor (PianoKeyboardView::wheelEvent). */
const ZOOM_SPEED = 1.002;

export class PianoKeyboard {
  readonly el: HTMLElement;
  private readonly host: PianoHost;
  private readonly keysEl: HTMLCanvasElement;
  private readonly overview: HTMLCanvasElement;
  private readonly more: HTMLButtonElement;
  private marks: PianoMarks = { keys: new Set(), other: new Set(), fromMidi: false };
  private pressed: number | null = null;
  /** Item L9k2: the key under the mouse (PianoKeyboardController's m_hoveredKey). */
  private hovered: number | null = null;
  private scaling = NORMAL_KEY_WIDTH_SCALING;
  private offset = 0;
  private layout: KeyLayout = layoutKeys(21, 88, 1, 0);
  private lowest = 21;
  private count = 88;
  private viewWidth = 0;
  private viewHeight = 0;
  private top = 0;
  /** No layout yet: the first one centres middle C. */
  private placed = false;
  /** The key the keyboard is on (the arrows), shown while the keys have the keyboard's focus. */
  private focusKey = 60;
  /** The pointer pressing a key, and the touches of a pinch (two fingers: width and sideways). */
  private pressing: number | null = null;
  private readonly touches = new Map<number, number>();
  private pinch: { distance: number; center: number } | null = null;
  private overviewDrag: number | null = null;

  constructor(host: PianoHost) {
    this.host = host;
    this.el = document.createElement('section');
    this.el.className = 'piano score-only';
    this.el.id = 'piano';
    this.el.setAttribute('aria-labelledby', 'piano-title');

    const head = document.createElement('div');
    head.className = 'piano-head';
    const title = document.createElement('h2');
    title.id = 'piano-title';
    title.textContent = t('pianoKeyboard');
    this.overview = document.createElement('canvas');
    this.overview.className = 'piano-overview';
    this.overview.setAttribute('aria-hidden', 'true');
    this.more = iconButton('i-more', t('panelOptions'));
    this.more.setAttribute('aria-haspopup', 'menu');
    this.more.setAttribute('aria-expanded', 'false');
    this.more.addEventListener('click', (event) => {
      if (this.more.getAttribute('aria-expanded') === 'true') {
        closeMenus();
        return;
      }
      openMenu(this.menu(), this.more, { label: t('panelOptions'), side: 'above', focus: (event as PointerEvent).pointerType === 'mouse' ? 'none' : 'first' });
    });
    const close = iconButton('i-close', t('closePanel'));
    close.addEventListener('click', () => host.close());
    head.append(title, this.overview, this.more, close);

    this.keysEl = document.createElement('canvas');
    this.keysEl.className = 'piano-keys';
    // The keys as a slider of the keyboard's key (the arrows choose it, Enter or Space press it)
    this.keysEl.tabIndex = 0;
    this.keysEl.setAttribute('role', 'slider');
    this.keysEl.setAttribute('aria-label', t('pianoKeyboard'));
    this.keysEl.setAttribute('aria-orientation', 'horizontal');
    this.keysEl.addEventListener('pointerdown', (event) => this.down(event));
    this.keysEl.addEventListener('pointermove', (event) => this.move(event));
    this.keysEl.addEventListener('pointerup', (event) => this.up(event));
    this.keysEl.addEventListener('pointercancel', (event) => this.up(event));
    this.keysEl.addEventListener('lostpointercapture', (event) => this.up(event));
    // Item L9k2: the mouse leaving the keys (PianoKeyboardView::hoverLeaveEvent); a finger has no hover
    this.keysEl.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'touch' && this.pressing === null) this.setHovered(null);
    });
    this.keysEl.addEventListener('wheel', (event) => this.wheel(event), { passive: false });
    this.keysEl.addEventListener('keydown', (event) => this.keyDown(event));
    this.keysEl.addEventListener('keyup', (event) => this.keyUp(event));
    this.keysEl.addEventListener('focus', () => this.draw());
    this.keysEl.addEventListener('blur', () => {
      if (this.pressing === -1) this.setPressed(null);
      this.draw();
    });
    this.keysEl.addEventListener('contextmenu', (event) => event.preventDefault());

    this.overview.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      this.overviewDrag = event.pointerId;
      this.overview.setPointerCapture(event.pointerId);
      this.scrollTo(event);
    });
    this.overview.addEventListener('pointermove', (event) => {
      if (event.pointerId === this.overviewDrag) this.scrollTo(event);
    });
    const endDrag = (event: PointerEvent) => {
      if (event.pointerId === this.overviewDrag) this.overviewDrag = null;
    };
    this.overview.addEventListener('pointerup', endDrag);
    this.overview.addEventListener('pointercancel', endDrag);

    this.el.append(head, this.keysEl);
    new ResizeObserver(() => this.relayout()).observe(this.keysEl);
    coarse.addEventListener('change', () => this.relayout());
  }

  /** PianoKeyboardController::updateNotesKeys: the keys marked now. */
  setMarks(marks: PianoMarks): void {
    this.marks = marks;
    this.draw();
  }

  /** The band shown again: laid out for its size now. */
  refresh(): void {
    this.relayout();
  }

  /** The band hidden: a key still held is released, and the mouse is no longer over a key. */
  release(): void {
    this.setPressed(null);
    this.setHovered(null);
    this.pressing = null;
    this.touches.clear();
    this.pinch = null;
  }

  /** For tools/leve/check-piano-keyboard-app.mjs: the middle of a key's lower part, in the page's pixels (null when it
   *  is not shown), and what is marked and pressed. */
  keyPoint(key: number): { x: number; y: number } | null {
    const rect = this.layout.white.get(key) ?? this.layout.black.get(key);
    if (!rect) return null;
    const x = this.offset + rect.x + rect.w / 2;
    if (x < 0 || x > this.viewWidth) return null;
    const box = this.keysEl.getBoundingClientRect();
    return { x: box.left + x, y: box.top + this.top + rect.h - Math.min(14, rect.h / 4) };
  }
  overviewPoint(key: number): { x: number; y: number } | null {
    const rect = this.layout.white.get(key) ?? this.layout.black.get(key);
    const box = this.overview.getBoundingClientRect();
    if (!rect || !box.width || !this.layout.width) return null;
    return { x: box.left + ((rect.x + rect.w / 2) / this.layout.width) * box.width, y: box.top + box.height / 2 };
  }
  state(): { pressed: number | null; hovered: number | null; keys: number[]; other: number[]; fromMidi: boolean; scaling: number; count: number } {
    const sorted = (s: Set<number>) => [...s].sort((a, b) => a - b);
    return { pressed: this.pressed, hovered: this.hovered, keys: sorted(this.marks.keys), other: sorted(this.marks.other), fromMidi: this.marks.fromMidi, scaling: this.scaling, count: this.count };
  }

  private menu(): MenuNode[] {
    const word = (key: keyof typeof PIANO_TEXTS) => PIANO_TEXTS[key][lang];
    const current = roundedScaling(this.scaling);
    const widths: [keyof typeof PIANO_TEXTS, number][] = [['large', LARGE_KEY_WIDTH_SCALING], ['normal', NORMAL_KEY_WIDTH_SCALING], ['small', SMALL_KEY_WIDTH_SCALING]];
    const counts: [keyof typeof PIANO_TEXTS, number][] = [['keys128', 128], ['keys88', 88], ['keys61', 61], ['keys49', 49], ['keys25', 25]];
    return [
      {
        label: word('view'),
        sub: () => [
          ...widths.map(([key, scaling]): MenuNode => ({ label: word(key), checked: current === scaling, run: () => this.setScaling(scaling, this.viewWidth / 2) })),
          'sep',
          ...counts.map(([key, count]): MenuNode => ({ label: word(key), checked: this.count === count, run: () => this.host.setNumberOfKeys(count) })),
        ],
      },
    ];
  }

  private relayout(): void {
    const count = this.host.numberOfKeys();
    const lowest = NUMBERS_OF_KEYS[count] ?? NUMBERS_OF_KEYS[DEFAULT_NUMBER_OF_KEYS];
    this.count = NUMBERS_OF_KEYS[count] === undefined ? DEFAULT_NUMBER_OF_KEYS : count;
    this.lowest = lowest;
    this.viewWidth = this.keysEl.clientWidth;
    this.viewHeight = this.keysEl.clientHeight;
    if (!this.viewWidth || !this.viewHeight) return;
    this.layout = layoutKeys(this.lowest, this.count, this.scaling, this.viewHeight);
    this.top = (this.viewHeight - this.layout.height) / 2;
    if (!this.placed) {
      this.placed = true;
      const c4 = this.layout.white.get(60);
      if (c4) this.offset = this.viewWidth / 2 - (c4.x + c4.w / 2);
    }
    this.offset = clampScroll(this.offset, this.viewWidth, this.layout.width);
    if (this.focusKey < this.lowest || this.focusKey >= this.lowest + this.count) this.focusKey = Math.min(Math.max(60, this.lowest), this.lowest + this.count - 1);
    this.keysEl.setAttribute('aria-valuemin', String(this.lowest));
    this.keysEl.setAttribute('aria-valuemax', String(this.lowest + this.count - 1));
    this.showFocusKey();
    this.draw();
  }

  /** The number of keys changed (the menu, kept with the preferences). */
  numberOfKeysChanged(): void {
    this.relayout();
  }

  private setScaling(wanted: number, x: number): void {
    const next = scaled(this.scaling, this.offset, wanted, x);
    if (!next) return;
    this.scaling = next.scaling;
    this.offset = next.offset;
    this.relayout();
  }

  private moveBy(dx: number): void {
    if (!dx) return;
    this.offset = clampScroll(this.offset + dx, this.viewWidth, this.layout.width);
    this.draw();
  }

  /** PianoKeyboardController::setPressedKey: the key pressed before released, the new one pressed. */
  private setPressed(key: number | null): void {
    if (key === this.pressed) return;
    if (this.pressed !== null) this.host.key(this.pressed, false);
    if (key !== null) this.host.key(key, true);
    this.pressed = key;
    this.draw();
  }

  /** PianoKeyboardController::setHoveredKey: only a change goes on (the same key again does nothing, also after a
   *  press of it). */
  private setHovered(key: number | null): void {
    if (key === this.hovered) return;
    this.hovered = key;
    this.host.hover(key);
  }

  private keyOf(event: PointerEvent): number | null {
    const box = this.keysEl.getBoundingClientRect();
    return keyAt(this.layout, event.clientX - box.left - this.offset, event.clientY - box.top - this.top);
  }

  private down(event: PointerEvent): void {
    if (event.pointerType === 'touch') {
      this.touches.set(event.pointerId, event.clientX);
      if (this.touches.size === 2) {
        // Two fingers: the key let go, and the pinch (PinchArea) and the sideways move begin
        this.setPressed(null);
        this.pressing = null;
        const [a, b] = [...this.touches.values()];
        this.pinch = { distance: Math.max(1, Math.abs(a - b)), center: (a + b) / 2 };
        return;
      }
      if (this.touches.size > 2 || this.pinch) return;
    } else if (event.button !== 0) return;
    // (the keys take no focus from a press, as on the desktop: the score keeps the keyboard)
    event.preventDefault();
    this.keysEl.setPointerCapture(event.pointerId);
    this.pressing = event.pointerId;
    this.setPressed(this.keyOf(event));
  }

  private move(event: PointerEvent): void {
    if (this.touches.has(event.pointerId)) this.touches.set(event.pointerId, event.clientX);
    if (this.pinch && this.touches.size === 2) {
      const [a, b] = [...this.touches.values()];
      const distance = Math.max(1, Math.abs(a - b));
      const center = (a + b) / 2;
      const box = this.keysEl.getBoundingClientRect();
      this.moveBy(center - this.pinch.center);
      this.setScaling(this.scaling * (distance / this.pinch.distance), center - box.left);
      this.pinch = { distance, center };
      return;
    }
    if (event.pointerId === this.pressing) this.setPressed(this.keyOf(event));
    // Item L9k2: PianoKeyboardView::hoverMoveEvent, the mouse (or a pen) over the keys with no button held (Qt gives no
    // hover to a view that grabbed the mouse); a finger has no hover
    else if (event.pointerType !== 'touch' && this.pressing === null && !event.buttons) this.setHovered(this.keyOf(event));
  }

  private up(event: PointerEvent): void {
    this.touches.delete(event.pointerId);
    if (this.pinch && this.touches.size < 2) {
      if (!this.touches.size) this.pinch = null;
      return;
    }
    if (event.pointerId !== this.pressing) return;
    this.pressing = null;
    this.setPressed(null);
  }

  /** PianoKeyboardView::wheelEvent: with Ctrl the width (touch pads pinch this way too), else sideways (a wheel that
   *  only turns up and down moves the keys sideways). */
  private wheel(event: WheelEvent): void {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? this.viewWidth : 1;
    const dx = -event.deltaX * unit;
    const dy = -event.deltaY * unit;
    const abs2d = Math.hypot(dx, dy) * (dy > -dx ? 1 : -1);
    if (event.ctrlKey) {
      const box = this.keysEl.getBoundingClientRect();
      this.setScaling(this.scaling * ZOOM_SPEED ** abs2d, event.clientX - box.left);
    } else if (dx === 0) this.moveBy(dy);
    else if (event.shiftKey) this.moveBy(abs2d);
    else this.moveBy(dx);
  }

  /** The keyboard: Left and Right a key (with Ctrl an octave), Home and End the ends; Enter or Space press the key
   *  until released. */
  private keyDown(event: KeyboardEvent): void {
    if (event.altKey || event.metaKey) return;
    const last = this.lowest + this.count - 1;
    let to: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') to = this.focusKey + (event.ctrlKey ? 12 : 1);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') to = this.focusKey - (event.ctrlKey ? 12 : 1);
    else if (event.key === 'Home') to = this.lowest;
    else if (event.key === 'End') to = last;
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) {
        this.pressing = -1;
        this.setPressed(this.focusKey);
      }
      return;
    } else return;
    event.preventDefault();
    event.stopPropagation();
    this.focusKey = Math.min(last, Math.max(this.lowest, to));
    if (this.pressing === -1) this.setPressed(this.focusKey);
    this.showFocusKey();
    this.draw();
  }

  private keyUp(event: KeyboardEvent): void {
    if ((event.key === 'Enter' || event.key === ' ') && this.pressing === -1) {
      event.preventDefault();
      this.pressing = null;
      this.setPressed(null);
    }
  }

  /** The key the keyboard is on said, and scrolled into the view. */
  private showFocusKey(): void {
    this.keysEl.setAttribute('aria-valuenow', String(this.focusKey));
    this.keysEl.setAttribute('aria-valuetext', keyName(this.focusKey));
    const rect = this.layout.white.get(this.focusKey) ?? this.layout.black.get(this.focusKey);
    if (!rect || !this.viewWidth) return;
    const left = this.offset + rect.x;
    if (left < 0) this.moveBy(-left);
    else if (left + rect.w > this.viewWidth) this.moveBy(this.viewWidth - left - rect.w);
  }

  /** The overview pressed or dragged: the part shown centred there. */
  private scrollTo(event: PointerEvent): void {
    const box = this.overview.getBoundingClientRect();
    if (!box.width || !this.layout.width) return;
    const at = ((event.clientX - box.left) / box.width) * this.layout.width;
    this.offset = clampScroll(this.viewWidth / 2 - at, this.viewWidth, this.layout.width);
    this.draw();
  }

  private draw(): void {
    this.drawKeys();
    this.drawOverview();
  }

  /** PianoKeyboardView::paint: the bed, the white keys with their octave labels, the black keys in two pieces. */
  private drawKeys(): void {
    const canvas = this.keysEl;
    const ratio = devicePixelRatio || 1;
    const width = this.viewWidth;
    const height = this.viewHeight;
    if (!width || !height) return;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, width, height);
    const { layout, scaling } = this;
    const colors = stateColors(this.marks.fromMidi);
    g.translate(this.offset, this.top);
    g.fillStyle = css(BED);
    g.fillRect(0, 0, layout.width, layout.height);
    const visible = (r: Rect) => this.offset + r.x + r.w >= 0 && this.offset + r.x <= width;
    const spacing = layout.spacing;
    const fontSize = (coarse.matches ? 13 : 12) * Math.min(scaling, 1.5);
    g.font = `600 ${fontSize}px 'Archivo Variable', Archivo, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'bottom';

    // White keys: a rectangle with rounded lower corners
    for (const [key, rect] of layout.white) {
      if (!visible(rect)) continue;
      const left = rect.x + spacing / 2;
      const top = spacing;
      const right = rect.x + rect.w - spacing / 2;
      const bottom = rect.h - spacing;
      const radius = 2 * scaling;
      const state = keyState(key, this.pressed, this.marks);
      g.fillStyle = colors.white[state];
      g.beginPath();
      g.moveTo(left, top);
      g.lineTo(left, bottom - radius);
      g.quadraticCurveTo(left, bottom, left + radius, bottom);
      g.lineTo(right - radius, bottom);
      g.quadraticCurveTo(right, bottom, right, bottom - radius);
      g.lineTo(right, top);
      g.closePath();
      g.fill();
      if (key % 12 === 0) {
        const available = layout.whiteHeight - layout.blackHeight;
        const bottomOffset = Math.min((available - fontSize) / 2, 8 * scaling, 8);
        g.fillStyle = colors.whiteOpacity[state] >= 0.8 ? '#fff' : css(BED);
        g.fillText(PIANO_OCTAVES[key / 12][lang], (left + right) / 2, bottom - bottomOffset, right - left);
      }
    }

    // Black keys: the bed behind, a top piece and a bottom piece, each a gradient from the bed
    const inset = 2 * scaling;
    const bottomPiece = 8 * scaling;
    for (const [key, rect] of layout.black) {
      if (!visible(rect)) continue;
      const state = keyState(key, this.pressed, this.marks);
      g.save();
      g.translate(rect.x, 0);
      g.fillStyle = css(BED);
      g.fillRect(0, 0.5 * spacing, rect.w, rect.h - 0.5 * spacing);
      const left = inset;
      const right = rect.w - inset;
      const center = rect.w / 2;
      let top = spacing + 0.5 * inset;
      let bottom = rect.h - inset - bottomPiece - 0.5 * inset;
      const topGradient = g.createLinearGradient(0, top, 0, bottom);
      topGradient.addColorStop(0, css(BED));
      topGradient.addColorStop(1, colors.blackTop[state]);
      g.fillStyle = topGradient;
      g.beginPath();
      g.moveTo(left, top);
      g.lineTo(left, bottom - inset);
      g.quadraticCurveTo(left, bottom, center, bottom);
      g.quadraticCurveTo(right, bottom, right, bottom - inset);
      g.lineTo(right, top);
      g.closePath();
      g.fill();
      top = rect.h - inset - bottomPiece;
      bottom = rect.h - inset;
      const bottomGradient = g.createLinearGradient(0, top, 0, bottom);
      bottomGradient.addColorStop(0, colors.blackBottom[state]);
      bottomGradient.addColorStop(1, css(BED));
      g.fillStyle = bottomGradient;
      g.beginPath();
      g.moveTo(left, top + inset);
      g.quadraticCurveTo(left, top, center, top);
      g.quadraticCurveTo(right, top, right, top + inset);
      g.lineTo(right, bottom);
      g.lineTo(left, bottom);
      g.closePath();
      g.fill();
      g.restore();
    }

    // The keyboard's key, while the keys have the keyboard's focus: a ring inside it
    if (document.activeElement === canvas && canvas.matches(':focus-visible')) {
      const rect = layout.white.get(this.focusKey) ?? layout.black.get(this.focusKey);
      if (rect) {
        g.strokeStyle = isBlackKey(this.focusKey) ? '#fff' : css(BED);
        g.lineWidth = 3;
        g.strokeRect(rect.x + spacing / 2 + 2.5, spacing + 2.5, rect.w - spacing - 5, rect.h - 2 * spacing - 5);
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** The whole keyboard small, its keys marked, and the part shown outlined. */
  private drawOverview(): void {
    const canvas = this.overview;
    const ratio = devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height || !this.layout.width) return;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, width, height);
    const scale = width / this.layout.width;
    g.fillStyle = css(BED);
    g.fillRect(0, 0, width, height);
    const colors = stateColors(this.marks.fromMidi);
    for (const [key, rect] of this.layout.white) {
      g.fillStyle = colors.white[keyState(key, this.pressed, this.marks)];
      g.fillRect(rect.x * scale + 0.5, 1, Math.max(0.5, rect.w * scale - 1), height - 2);
    }
    const blackHeight = (height - 2) * (this.layout.blackHeight / this.layout.whiteHeight);
    for (const [key, rect] of this.layout.black) {
      const state = keyState(key, this.pressed, this.marks);
      g.fillStyle = state === KeyState.None ? css(BLACK_BOTTOM) : colors.blackTop[state];
      g.fillRect(rect.x * scale, 1, rect.w * scale, blackHeight);
    }
    // The part shown: a cobalt frame, the rest dimmed with the bed
    const from = Math.max(0, -this.offset * scale);
    const to = Math.min(width, (this.viewWidth - this.offset) * scale);
    g.fillStyle = 'rgb(13 17 32 / 45%)';
    g.fillRect(0, 0, from, height);
    g.fillRect(to, 0, width - to, height);
    g.strokeStyle = css(ACCENT);
    g.lineWidth = 2;
    g.strokeRect(from + 1, 1, Math.max(2, to - from - 2), height - 2);
  }
}

function iconButton(icon: string, label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'b ic';
  button.title = label;
  button.setAttribute('aria-label', label);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#${icon}`);
  svg.append(use);
  button.append(svg);
  return button;
}
