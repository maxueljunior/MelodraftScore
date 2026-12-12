// Item L10i10: what the string tunings' popup decides (StringTuningsSettingsModel), apart from its controls
// (elementPopup.ts): the presets of the element's instrument, the preset a change of a string comes to, the pitches as
// the popup writes and reads them (engraving's pitch2string, string2pitch and convertPitchStringFlatsAndSharpsToUnicode),
// and the "element-popup" args of each change. The strings go from the lowest, as the StringData has them; the popup
// lists them from the highest ("1").
import { TUNING_PRESETS } from './elementPopupData';
import type { TuningsPopupState } from './protocol';

export interface TuningPreset {
  name: string;
  /** From the lowest string */
  pitches: number[];
  flats: boolean;
}

const SHARPS = ['c', 'c♯', 'd', 'd♯', 'e', 'f', 'f♯', 'g', 'g♯', 'a', 'a♯', 'b'];
const FLATS = ['c', 'd♭', 'd', 'e♭', 'e', 'f', 'g♭', 'g', 'a♭', 'a', 'b♭', 'b'];

/** pitch2string: the letter, its accidental and the octave ("e2", "b♭3"), upper case below octave 0; "----" out of 0-127 */
export function pitchToString(pitch: number, flats: boolean): string {
  if (!Number.isInteger(pitch) || pitch < 0 || pitch > 127) return '----';
  const octave = Math.floor(pitch / 12) - 1;
  const name = (flats ? FLATS : SHARPS)[pitch % 12];
  return (octave < 0 ? name.toUpperCase() : name) + String(octave);
}

/** convertPitchStringFlatsAndSharpsToUnicode: after the first character, lower case, "b" a ♭ and "#" a ♯ */
export function toUnicodeAccidentals(text: string): string {
  if (!text) return '';
  let value = text[0];
  for (const c of text.slice(1)) {
    const symbol = c.toLowerCase();
    value += symbol === 'b' ? '♭' : symbol === '#' ? '♯' : symbol;
  }
  return value;
}

/** string2pitch: the pitch of "e2", "B♭3", "C-1" (the last character the octave, a "-" anywhere makes it negative), or -1 */
export function stringToPitch(text: string): number {
  if (text === '----' || !text) return -1;
  const negative = text.includes('-');
  const last = text[text.length - 1];
  // (String::toInt of a character that is not a digit: 0)
  const octave = (/^[0-9]$/.test(last) ? Number(last) : 0) * (negative ? -1 : 1);
  if (octave < -1 || octave > 9) return -1;
  const value = text.slice(0, text.length - (negative ? 2 : 1)).toLowerCase();
  const index = SHARPS.findIndex((sharp, i) => value === FLATS[i] || value === sharp);
  return index < 0 ? -1 : (octave + 1) * 12 + index;
}

/** StringTuningsItem::valueStr: a string's pitch as the popup shows it ("E2", "B♭3") */
export const valueText = (pitch: number, flat: boolean): string => pitchToString(pitch, flat).toUpperCase();

/** init's m_itemId: the instrument's id when the presets have it, else its family's, else none */
export function presetKey(state: Pick<TuningsPopupState, 'instrument' | 'family'>): string | null {
  if (state.instrument && TUNING_PRESETS[state.instrument]) return state.instrument;
  if (state.family && TUNING_PRESETS[state.family]) return state.family;
  return null;
}

/** numbersOfStrings: the numbers of strings the instrument has presets for */
export function numbersOfStrings(state: TuningsPopupState): number[] {
  const key = presetKey(state);
  return key ? TUNING_PRESETS[key].map(([count]) => count) : [];
}

/** presets(false): the instrument's presets for `count` strings */
export function presetsFor(state: TuningsPopupState, count = state.count): TuningPreset[] {
  const key = presetKey(state);
  const found = key ? TUNING_PRESETS[key].find(([number]) => number === count) : undefined;
  return found ? found[1].map(([name, pitches, flats]) => ({ name, pitches, flats })) : [];
}

/** currentPreset: the element's, or `custom` ("Custom" in the app's language) without one */
export const currentPreset = (state: TuningsPopupState, custom: string): string => state.preset || custom;

/** presets(): the presets of the dropdown, with "Custom" first (the strings as they are, no flats) while it is the
 *  current one; none when the instrument has no presets */
export function presetList(state: TuningsPopupState, custom: string): TuningPreset[] {
  if (!presetKey(state)) return [];
  const list = presetsFor(state);
  return currentPreset(state, custom) === custom
    ? [{ name: custom, pitches: state.strings.map(([pitch]) => pitch), flats: false }, ...list]
    : list;
}

const presetArgs = (preset: TuningPreset): string =>
  `${preset.pitches.length} ${preset.flats ? 1 : 0} ${preset.pitches.join(' ')} ${preset.name}`;

/** setCurrentPreset: the preset named so in the dropdown (its strings, all shown), or null */
export function presetChange(state: TuningsPopupState, name: string, custom: string): string | null {
  const preset = presetList(state, custom).find((p) => p.name === name);
  return preset ? `preset ${presetArgs(preset)}` : null;
}

/** setCurrentNumberOfStrings: that number, and the first preset for it; null when it is the number already */
export function countChange(state: TuningsPopupState, count: number): string | null {
  if (count === state.count) return null;
  const preset = presetsFor(state, count)[0];
  return preset ? `count ${presetArgs(preset)}` : null;
}

/** toggleString: the popup's row `row` shown or hidden; the strings shown, from the highest (saveStringsVisibleState) */
export function visibleChange(state: TuningsPopupState, row: number): string {
  const count = state.strings.length;
  const shown: number[] = [];
  for (let i = 0; i < count; i++) {
    const index = count - i - 1;
    if (state.strings[index][2] !== (i === row)) shown.push(index);
  }
  return `visible${shown.map((index) => ` ${index}`).join('')}`;
}

/** setStringValue: the args for the text typed in the popup's row `row` ("Eb2", "f#3"); false when it is not a pitch
 *  (the field shows the string's pitch again), null when nothing changes. The preset becomes the one with those
 *  pitches, or `custom` (updateCurrentPreset). */
export function valueChange(state: TuningsPopupState, row: number, text: string, custom: string): string | null | false {
  const typed = toUnicodeAccidentals(text.trim());
  const pitch = stringToPitch(typed);
  // (above 127, string2pitch's "B9", the app would keep a string it cannot show: refused here)
  if (pitch < 0 || pitch > 127) return false;
  const flat = typed.includes('♭');
  const index = state.strings.length - row - 1;
  const pitches = state.strings.map(([p], i) => (i === index ? pitch : p));
  const match = presetsFor(state).find((preset) => preset.pitches.length === pitches.length && preset.pitches.every((p, i) => p === pitches[i]));
  let name = match?.name ?? '';
  if (currentPreset(state, custom) === name) name = '';
  else name ||= custom;
  if (name === state.preset) name = '';
  const [oldPitch, oldFlat] = state.strings[index];
  if (!name && oldPitch === pitch && oldFlat === flat) return null;
  return `string ${index} ${pitch} ${flat ? 1 : 0}${name ? ` ${name}` : ''}`;
}

/** increaseStringValue and decreaseStringValue: the text of the pitch a semitone up (with sharps) or down (flats) */
export const stepText = (pitch: number, up: boolean): string => pitchToString(pitch + (up ? 1 : -1), !up);
