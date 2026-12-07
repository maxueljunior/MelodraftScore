// A MIDI keyboard's keys in the note input (leve/src/midiInput.ts, item L5r2 of docs/LEVE.md), as the desktop's
// NotationMidiInput: what goes to the engine and to the sound, and the automatic real time's clocks.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MIDI_INPUT_DEFAULT_BY_DURATION,
  MIDI_INPUT_SHIFT,
  MIDI_INPUT_START_NOTE_INPUT,
  MIDI_INPUT_WRITTEN_PITCH,
  MIDI_PLAY_NOTES,
  MIDI_PLAY_NOTE_INPUT,
  MIDI_PLAY_VELOCITY_AND_DURATION,
  MIDI_PLAY_WRITTEN_PITCH,
  MidiNoteInput,
  type MidiActionResult,
  type MidiInputSettings,
  type NoteInputMethodCode,
} from '../../leve/src/midiInput';

const on = (pitch: number) => 0x90 | (pitch << 8) | (80 << 16);
const off = (pitch: number) => 0x80 | (pitch << 8);

function setup(overrides: Partial<MidiInputSettings> = {}, method: NoteInputMethodCode | null = 'by-note-name') {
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
  const state = { method, selected: true, shift: false, result: { done: true } as MidiActionResult | null };
  const actions: [string, string][] = [];
  const played: [number[], number][] = [];
  const hooks = {
    settings: () => settings,
    method: () => state.method,
    noteOrRestSelected: () => state.selected,
    shift: () => state.shift,
    action: vi.fn(async (code: string, args: string) => {
      actions.push([code, args]);
      return state.result;
    }),
    play: vi.fn((messages: number[], flags: number) => void played.push([messages, flags])),
    playInputNotes: vi.fn(),
    enableMetronome: vi.fn(),
    disableMetronome: vi.fn(),
    click: vi.fn(),
  };
  return { input: new MidiNoteInput(hooks), hooks, settings, state, actions, played };
}

afterEach(() => vi.useRealTimers());

describe('the keys in the note input', () => {
  it('sends the keys to the engine with the flags, and hears the notes entered', async () => {
    const t = setup();
    t.state.shift = true;
    await t.input.keys([on(72)]);
    expect(t.actions).toEqual([['midi-input', `${MIDI_INPUT_WRITTEN_PITCH + MIDI_INPUT_START_NOTE_INPUT + MIDI_INPUT_SHIFT} ${on(72)}`]]);
    expect(t.played).toEqual([[[on(72)], MIDI_PLAY_NOTES + MIDI_PLAY_NOTE_INPUT + MIDI_PLAY_VELOCITY_AND_DURATION + MIDI_PLAY_WRITTEN_PITCH]]);
  });

  it('does nothing with MIDI input off', async () => {
    const t = setup({ midiInputEnabled: false });
    await t.input.keys([on(72)]);
    expect(t.actions).toEqual([]);
    expect(t.played).toEqual([]);
  });

  it('out of note input: starts it on a key with a note selected, by the default method; else only hears the key', async () => {
    const t = setup({ defaultNoteInputMethod: 'by-duration' }, null);
    await t.input.keys([on(60)]);
    expect(t.actions[0][1].split(' ')[0]).toBe(String(MIDI_INPUT_WRITTEN_PITCH + MIDI_INPUT_START_NOTE_INPUT + MIDI_INPUT_DEFAULT_BY_DURATION));
    const u = setup({ startNoteInputOnMidiKey: false }, null);
    await u.input.keys([on(60)]);
    expect(u.actions).toEqual([]);
    expect(u.played).toEqual([[[on(60)], MIDI_PLAY_NOTES + MIDI_PLAY_VELOCITY_AND_DURATION + MIDI_PLAY_WRITTEN_PITCH]]);
    // a key released alone does not start it
    const v = setup({}, null);
    await v.input.keys([off(60)]);
    expect(v.actions).toEqual([]);
  });

  it('without "Play MIDI input" or "Hear playback" the keys are not heard', async () => {
    for (const s of [{ playNotesOnMidiInput: false }, { hearWhenEditing: false }]) {
      const t = setup({ ...s, useMidiVelocityAndDuration: false, midiUseWrittenPitch: false });
      await t.input.keys([on(72)]);
      expect(t.played).toEqual([[[on(72)], MIDI_PLAY_NOTE_INPUT]]);
    }
  });

  it('by duration: the input notes heard with "Play when setting pitch", by the preview with velocity and duration', async () => {
    const t = setup({ useMidiVelocityAndDuration: false }, 'by-duration');
    t.state.result = { done: true, playInput: true };
    await t.input.keys([on(72)]);
    expect(t.hooks.playInputNotes).toHaveBeenCalledOnce();
    expect(t.played).toEqual([]);
    const u = setup({}, 'by-duration');
    await u.input.keys([on(72)]);
    expect(u.played).toEqual([[[on(72)], MIDI_PLAY_NOTES + MIDI_PLAY_WRITTEN_PITCH]]);
    const v = setup({ previewByDuration: false }, 'by-duration');
    await v.input.keys([on(72)]);
    expect(v.played).toEqual([]);
    expect(v.hooks.playInputNotes).not.toHaveBeenCalled();
  });
});

describe('the automatic real time', () => {
  it('a first key advances at once, the clock runs while it is held, and stops when the engine does not advance', async () => {
    vi.useFakeTimers();
    const t = setup({ realtimeDelay: 500 }, 'realtime-auto');
    t.state.result = { done: true, metronome: 480 };
    await t.input.keys([on(72)]);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.actions.map((a) => a.join(' '))).toEqual([`midi-input ${MIDI_INPUT_WRITTEN_PITCH + MIDI_INPUT_START_NOTE_INPUT} ${on(72)}`, 'midi-realtime-advance 0 1']);
    expect(t.hooks.enableMetronome).toHaveBeenCalledOnce();
    expect(t.hooks.click).toHaveBeenCalledWith(480);
    // held past the delay: the clock starts (rests not allowed)
    await vi.advanceTimersByTimeAsync(500);
    expect(t.input.running()).toBe(true);
    expect(t.actions.filter((a) => a[0] === 'midi-realtime-advance').length).toBe(2);
    // the engine does not advance (no key held): the clock and the metronome stop
    t.state.result = { done: false };
    await vi.advanceTimersByTimeAsync(500);
    expect(t.input.running()).toBe(false);
    expect(t.hooks.disableMetronome).toHaveBeenCalledOnce();
  });

  it('the pedal starts and stops the clock with rests allowed, only in the automatic real time', async () => {
    vi.useFakeTimers();
    const t = setup({}, 'realtime-auto');
    expect(t.input.toggleRealtime()).toBe(true);
    await vi.advanceTimersByTimeAsync(750);
    expect(t.actions).toEqual([['midi-realtime-advance', '1 1']]);
    expect(t.input.toggleRealtime()).toBe(true);
    expect(t.input.running()).toBe(false);
    const u = setup({ midiUseWrittenPitch: false }, 'realtime-manual');
    expect(u.input.toggleRealtime()).toBe(false);
    expect(u.input.realtimeAdvanceArgs()).toBe('0');
  });
});
