// The piano keyboard's keys laid out and marked (item L9k, pianoKeyboard.ts), as PianoKeyboardView and
// PianoKeyboardController do it (src/notationscene/qml/MuseScore/NotationScene/pianokeyboard/): no page here, so that
// the unit tests reach it (tests/unit/levePianoKeyboard.test.ts).

/** pianokeyboardtypes.h: the key width scalings of the menu, and the least and most the pinch gives. */
export const SMALL_KEY_WIDTH_SCALING = 0.5;
export const NORMAL_KEY_WIDTH_SCALING = 1;
export const LARGE_KEY_WIDTH_SCALING = 2;
/** The numbers of keys of the menu (PianoKeyboardView::setNumberOfKeys), the lowest key of each, and the default
 *  (NotationSceneConfiguration: pianoKeyboard/numberOfKeys, 88). */
export const NUMBERS_OF_KEYS: Record<number, number> = { 128: 0, 88: 21, 61: 36, 49: 36, 25: 48 };
export const DEFAULT_NUMBER_OF_KEYS = 88;
const MAX_NUM_KEYS = 128;

const BLACK = [false, true, false, true, false, false, true, false, true, false, true, false];
export const isBlackKey = (key: number): boolean => BLACK[key % 12];

export type Rect = { x: number; y: number; w: number; h: number };
/** PianoKeyboardView::calculateKeyRects: each key's rectangle in the keys' area, and the area's size. */
export interface KeyLayout {
  white: Map<number, Rect>;
  black: Map<number, Rect>;
  spacing: number;
  whiteHeight: number;
  blackHeight: number;
  width: number;
  height: number;
}

/** PianoKeyboardView::calculateKeyRects for `count` keys from `lowest`, the key width `scaling`, in a view `height` high. */
export function layoutKeys(lowest: number, count: number, scaling: number, height: number): KeyLayout {
  const spacing = Math.min(2 * scaling, 2);
  const whiteKeyWidth = 30 * scaling + spacing;
  const blackKeyWidth = 20 * scaling;
  const whiteHeight = Math.min(height, 128 * scaling + spacing * 2);
  const blackHeight = 84 * ((whiteHeight - spacing * 2) / 128) + spacing;
  const offsets = [0, -13, 0, -7, 0, 0, -13, 0, -10, 0, -7, 0];
  const white = new Map<number, Rect>();
  const black = new Map<number, Rect>();
  let x = spacing / 2;
  const end = Math.min(lowest + count, MAX_NUM_KEYS);
  for (let key = lowest; key < end; key += 1) {
    if (isBlackKey(key)) black.set(key, { x: x + offsets[key % 12] * scaling, y: 0, w: blackKeyWidth, h: blackHeight });
    else {
      white.set(key, { x, y: 0, w: whiteKeyWidth, h: whiteHeight });
      x += whiteKeyWidth;
    }
  }
  return { white, black, spacing, whiteHeight, blackHeight, width: x + spacing / 2, height: whiteHeight };
}

const inside = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** PianoKeyboardView::keyAt, at (x, y) in the keys' area: a black key first, then a white one; null for none. */
export function keyAt(layout: KeyLayout, x: number, y: number): number | null {
  for (const [key, rect] of layout.black) if (inside(rect, x, y)) return key;
  for (const [key, rect] of layout.white) if (inside(rect, x, y)) return key;
  return null;
}

/** PianoKeyboardView::adjustKeysAreaPosition: the scroll offset kept between the keys' ends (centred when they are
 *  narrower than the view). */
export function clampScroll(offset: number, viewWidth: number, areaWidth: number): number {
  const min = Math.min(viewWidth - areaWidth, (viewWidth - areaWidth) / 2);
  const max = Math.max(0, (viewWidth - areaWidth) / 2);
  return Math.min(max, Math.max(min, offset));
}

/** PianoKeyboardView::setScaling: the scaling kept between Small and Large, and the offset that keeps `x` where it is;
 *  null when it does not change. */
export function scaled(scaling: number, offset: number, wanted: number, x: number): { scaling: number; offset: number } | null {
  const next = Math.min(LARGE_KEY_WIDTH_SCALING, Math.max(SMALL_KEY_WIDTH_SCALING, wanted));
  const factor = next / scaling;
  if (Math.abs(factor - 1) < 1e-9) return null;
  return { scaling: next, offset: offset * factor + x * (1 - factor) };
}

/** PianoKeyboardPanelContextMenuModel::updateKeyWidthScalingItems: the menu's width nearest the scaling. */
export function roundedScaling(scaling: number): number {
  if (scaling < (NORMAL_KEY_WIDTH_SCALING + SMALL_KEY_WIDTH_SCALING) / 2) return SMALL_KEY_WIDTH_SCALING;
  if (scaling > (NORMAL_KEY_WIDTH_SCALING + LARGE_KEY_WIDTH_SCALING) / 2) return LARGE_KEY_WIDTH_SCALING;
  return NORMAL_KEY_WIDTH_SCALING;
}

/** KeyState (pianokeyboardtypes.h). */
export const KeyState = { None: 0, OtherInSelectedChord: 1, Selected: 2, Played: 3 } as const;
export type KeyState = (typeof KeyState)[keyof typeof KeyState];

/** What the keyboard marks (PianoKeyboardController's m_keys and m_otherNotesInChord, and m_isFromMidi). */
export interface PianoMarks {
  keys: Set<number>;
  other: Set<number>;
  fromMidi: boolean;
}

/** PianoKeyboardController::keyState. */
export function keyState(key: number, pressed: number | null, marks: PianoMarks): KeyState {
  if (pressed === key) return KeyState.Played;
  if (marks.keys.has(key)) return KeyState.Selected;
  if (marks.other.has(key)) return KeyState.OtherInSelectedChord;
  return KeyState.None;
}

export type RGB = [number, number, number];
/** mixedColors: `foreground` over `background` at `opacity`. */
export const mixed = (background: RGB, foreground: RGB, opacity: number): RGB =>
  [0, 1, 2].map((i) => Math.trunc(opacity * foreground[i] + (1 - opacity) * background[i])) as RGB;
