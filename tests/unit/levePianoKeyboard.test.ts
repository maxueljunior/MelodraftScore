// The piano keyboard (item L9k of docs/LEVE.md): its keys laid out and marked as PianoKeyboardView and
// PianoKeyboardController do it (leve/src/pianoLayout.ts), and its keys sent the way a MIDI keyboard's go
// (leve/src/midiInput.ts: MidiNoteInput.pianoKey).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MidiNoteInput, PIANO_VELOCITY, type MidiActionResult, type MidiInputSettings } from '../../leve/src/midiInput';
import {
  KeyState,
  LARGE_KEY_WIDTH_SCALING,
  NORMAL_KEY_WIDTH_SCALING,
  SMALL_KEY_WIDTH_SCALING,
  clampScroll,
  keyAt,
  keyState,
  layoutKeys,
  mixed,
  roundedScaling,
  scaled,
} from '../../leve/src/pianoLayout';

describe('the keys laid out (PianoKeyboardView::calculateKeyRects)', () => {
  it('lays out 88 keys from A0 at the Normal width as the desktop does', () => {
    const layout = layoutKeys(21, 88, NORMAL_KEY_WIDTH_SCALING, 200);
    expect(layout.white.size).toBe(52);
    expect(layout.black.size).toBe(36);
    // spacing 2, a white key 32 wide, 132 high (128 and twice the spacing); a black key 20 wide, 86 high
    expect(layout.white.get(21)).toEqual({ x: 1, y: 0, w: 32, h: 132 });
    expect(layout.white.get(60)!.x).toBe(1 + 23 * 32);
    expect(layout.black.get(61)).toEqual({ x: 1 + 24 * 32 - 13, y: 0, w: 20, h: 86 });
    expect(layout.width).toBe(52 * 32 + 2);
  });

  it('keeps the keys as high as the view, and shorter black keys with them', () => {
    const layout = layoutKeys(48, 25, LARGE_KEY_WIDTH_SCALING, 104);
    expect(layout.whiteHeight).toBe(104);
    expect(layout.blackHeight).toBeCloseTo(84 * ((104 - 4) / 128) + 2, 6);
    const small = layoutKeys(0, 128, SMALL_KEY_WIDTH_SCALING, 132);
    expect(small.spacing).toBe(1);
    expect(small.white.get(0)!.w).toBe(16);
    expect(small.whiteHeight).toBe(66);
  });

  it('finds a black key before the white one under it (keyAt)', () => {
    const layout = layoutKeys(21, 88, 1, 200);
    const cSharp = layout.black.get(61)!;
    expect(keyAt(layout, cSharp.x + 2, 10)).toBe(61);
    expect(keyAt(layout, cSharp.x + 2, cSharp.h + 5)).toBe(60);
    expect(keyAt(layout, -5, 10)).toBeNull();
    expect(keyAt(layout, 10, 140)).toBeNull();
  });

  it('keeps the scroll between the ends, centred when the keys are narrower (adjustKeysAreaPosition)', () => {
    expect(clampScroll(50, 400, 1666)).toBe(0);
    expect(clampScroll(-5000, 400, 1666)).toBe(400 - 1666);
    expect(clampScroll(-100, 400, 1666)).toBe(-100);
    expect(clampScroll(0, 1000, 802)).toBe(99);
    expect(clampScroll(-300, 1000, 802)).toBe(99);
  });

  it('changes the width between Small and Large, keeping the point under the pointer (setScaling)', () => {
    expect(scaled(1, -100, 2, 200)).toEqual({ scaling: 2, offset: -400 });
    expect(scaled(1, 0, 5, 0)!.scaling).toBe(LARGE_KEY_WIDTH_SCALING);
    expect(scaled(0.5, 0, 0.1, 0)).toBeNull();
    expect([0.6, 0.8, 1.6, 1.4].map(roundedScaling)).toEqual([0.5, 1, 2, 1]);
  });
});

describe('the keys marked (PianoKeyboardController::keyState and the colours)', () => {
  it('marks the key pressed, then the selection, then its chord', () => {
    const marks = { keys: new Set([64]), other: new Set([60, 64, 67]), fromMidi: false };
    expect(keyState(64, null, marks)).toBe(KeyState.Selected);
    expect(keyState(60, null, marks)).toBe(KeyState.OtherInSelectedChord);
    expect(keyState(60, 60, marks)).toBe(KeyState.Played);
    expect(keyState(62, null, marks)).toBe(KeyState.None);
  });

  it('mixes the accent over a key as mixedColors does', () => {
    expect(mixed([255, 255, 255], [31, 62, 158], 0.5)).toEqual([143, 158, 206]);
    expect(mixed([78, 78, 78], [31, 62, 158], 1)).toEqual([31, 62, 158]);
  });
});

describe("the piano keyboard's keys in the MIDI input", () => {
  afterEach(() => vi.useRealTimers());

  function setup(overrides: Partial<MidiInputSettings> = {}) {
    const settings: MidiInputSettings = {
      midiInputEnabled: true,
      midiUseWrittenPitch: true,
      startNoteInputOnMidiKey: true,
      realtimeDelay: 750,
      playNotesOnMidiInput: true,
      useMidiVelocityAndDuration: true,
      defaultNoteInputMethod: 'by-note-name',
      hearWhenEditing: true,
      previewByDuration: true,
      ...overrides,
    };
    const state = { method: 'by-note-name' as 'by-note-name' | null, result: { done: true } as MidiActionResult | null };
    const actions: string[] = [];
    const received: unknown[] = [];
    const hooks = {
      settings: () => settings,
      method: () => state.method,
      noteOrRestSelected: () => true,
      shift: () => false,
      action: vi.fn(async (_code: string, args: string) => {
        actions.push(args);
        return state.result;
      }),
      play: vi.fn(),
      playInputNotes: vi.fn(),
      enableMetronome: vi.fn(),
      disableMetronome: vi.fn(),
      click: vi.fn(),
      received: vi.fn((keys: unknown) => void received.push(keys)),
    };
    return { input: new MidiNoteInput(hooks), hooks, state, actions, received };
  }

  it('sends a key and its release in batches of 20 ms, at velocity 80, also with MIDI input off', async () => {
    vi.useFakeTimers();
    const t = setup({ midiInputEnabled: false });
    t.input.pianoKey(60, true);
    t.input.pianoKey(60, false);
    t.input.pianoKey(62, true);
    expect(t.actions).toEqual([]);
    await vi.advanceTimersByTimeAsync(20);
    const on = (k: number) => 0x90 | (k << 8) | (PIANO_VELOCITY << 16);
    const off = (k: number) => 0x80 | (k << 8);
    expect(t.actions).toEqual([`3 ${on(60)},${off(60)},${on(62)}`]);
    // a MIDI keyboard's keys with MIDI input off: nothing
    await t.input.keys([on(64)]);
    expect(t.actions).toHaveLength(1);
  });

  it('tells the notes the keys entered, and out of note input the keys heard (notesReceived)', async () => {
    const t = setup();
    t.state.result = { done: true, midiKeys: [[72], [72], [72], [72]] };
    await t.input.keys([0x90 | (72 << 8) | (80 << 16)], true);
    expect(t.received).toEqual([[[72], [72], [72], [72]]]);
    t.state.method = null;
    t.state.result = { done: true };
    await t.input.keys([0x90 | (65 << 8) | (80 << 16), 0x80 | (60 << 8)], true);
    expect(t.received[1]).toEqual([[65], [65], [65], [65]]);
  });

  it('processes one batch after the other', async () => {
    const t = setup();
    let release!: () => void;
    t.hooks.action.mockImplementationOnce(async (_code: string, args: string) => {
      await new Promise<void>((resolve) => (release = resolve));
      t.actions.push(args);
      return { done: true };
    });
    const first = t.input.keys([0x90 | (60 << 8) | (80 << 16)]);
    const second = t.input.keys([0x80 | (60 << 8)]);
    await Promise.resolve();
    expect(t.hooks.action).toHaveBeenCalledTimes(1);
    release();
    await Promise.all([first, second]);
    expect(t.actions.map((a) => a.split(' ')[1])).toEqual([String(0x90 | (60 << 8) | (80 << 16)), String(0x80 | (60 << 8))]);
  });
});
