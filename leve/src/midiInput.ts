// A MIDI keyboard's keys in the note input (item L5r2 of docs/LEVE.md): the page's side of the desktop's
// NotationMidiInput (src/notation/internal/notationmidiinput.cpp). midiDevices.ts hands it the keys in batches of 20 ms
// (PROCESS_INTERVAL); the engine does the score's part (the action "midi-input" of leveedit.cpp: the note input started
// by a key, the keys held as the input's notes by duration, each key entered in the other methods) and the sound
// (leve_play_midi_input), and here are the clocks of the real-time methods (m_realtimeTimer, m_extendNoteTimer) and the
// metronome they switch on and off. Item L9k's piano keyboard writes its notes by the same way: `keys` with its
// messages, as PianoKeyboardController calls NotationMidiInput::onMidiEventReceived.

/** The flags of the action "midi-input" (leveedit.cpp's MidiInputFlag). */
export const MIDI_INPUT_WRITTEN_PITCH = 1;
export const MIDI_INPUT_START_NOTE_INPUT = 2;
export const MIDI_INPUT_DEFAULT_BY_DURATION = 4;
export const MIDI_INPUT_SHIFT = 8;
/** The flags of leve_play_midi_input (leveplayback.h's MidiPlayFlag). */
export const MIDI_PLAY_NOTES = 1;
export const MIDI_PLAY_NOTE_INPUT = 2;
export const MIDI_PLAY_VELOCITY_AND_DURATION = 4;
export const MIDI_PLAY_WRITTEN_PITCH = 8;

/** The settings it reads (appPrefs.ts, item L5r2) and the playback's two of Note input. */
export interface MidiInputSettings {
  midiInputEnabled: boolean;
  midiUseWrittenPitch: boolean;
  startNoteInputOnMidiKey: boolean;
  realtimeDelay: number;
  playNotesOnMidiInput: boolean;
  useMidiVelocityAndDuration: boolean;
  defaultNoteInputMethod: 'by-note-name' | 'by-duration';
  /** "Hear playback when adding, editing, and selecting notes" (playNotesWhenEditing) */
  hearWhenEditing: boolean;
  /** "Play when setting pitch (input by duration mode only)" (isPlayPreviewNotesInInputByDuration) */
  previewByDuration: boolean;
}

/** What an action answered that this needs. */
export interface MidiActionResult {
  done: boolean;
  playInput?: boolean;
  metronome?: number;
}

/** The note input's methods as the toolbar marks them. */
export type NoteInputMethodCode = 'by-note-name' | 'by-duration' | 'rhythm' | 'repitch' | 'realtime-auto' | 'realtime-manual' | 'timewise';

export interface MidiInputHooks {
  settings(): MidiInputSettings;
  /** In note input, and its method; null out of it. */
  method(): NoteInputMethodCode | null;
  /** A note or a rest selected (NOTE_REST_TYPES), out of note input. */
  noteOrRestSelected(): boolean;
  /** Shift held (QGuiApplication::queryKeyboardModifiers). */
  shift(): boolean;
  /** An action of the engine, in turn with the others; null when it was not done (no score). */
  action(code: string, args: string): Promise<MidiActionResult | null>;
  /** The keys heard (leve_play_midi_input), after the action. */
  play(messages: number[], flags: number): void;
  /** The input's notes heard (leve_play_input_notes): the keys held by duration without velocity and duration. */
  playInputNotes(): void;
  /** NotationMidiInput::enableMetronome and disableMetronome: the metronome switched on when it was off, and off again
   *  only when this switched it on; and PlaybackController::playMetronome, the click at a raw tick. */
  enableMetronome(): void;
  disableMetronome(): void;
  click(tick: number): void;
}

const isNoteOn = (m: number) => (m & 0xf0) === 0x90 && ((m >>> 16) & 0x7f) > 0;

export class MidiNoteInput {
  private realtimeTimer: ReturnType<typeof setInterval> | 0 = 0;
  private extendNoteTimer: ReturnType<typeof setTimeout> | 0 = 0;
  /** m_allowRealtimeRests: false while a key held is being extended (its rests would end it) */
  private allowRealtimeRests = false;
  private readonly hooks: MidiInputHooks;

  constructor(hooks: MidiInputHooks) {
    this.hooks = hooks;
  }

  /** The flags of the action "midi-input" now. */
  private inputFlags(s: MidiInputSettings): number {
    return (
      (s.midiUseWrittenPitch ? MIDI_INPUT_WRITTEN_PITCH : 0) +
      (s.startNoteInputOnMidiKey ? MIDI_INPUT_START_NOTE_INPUT : 0) +
      (s.defaultNoteInputMethod === 'by-duration' ? MIDI_INPUT_DEFAULT_BY_DURATION : 0) +
      (this.hooks.shift() ? MIDI_INPUT_SHIFT : 0)
    );
  }

  /** NotationMidiInput::onMidiEventReceived and doProcessEvents: one batch of packed MIDI 1.0 channel messages
   *  (status | data1 << 8 | data2 << 16), in order. Without "Enable MIDI input" nothing (MidiInputOutputController). */
  async keys(messages: number[]): Promise<void> {
    const s = this.hooks.settings();
    if (!s.midiInputEnabled || !messages.length) return;
    let result: MidiActionResult | null = null;
    // startNoteInputIfNeed and the note input: the engine's (the action loads the part "edit" only when needed)
    const keyDown = messages.some(isNoteOn);
    if (this.hooks.method() || (s.startNoteInputOnMidiKey && keyDown && this.hooks.noteOrRestSelected())) {
      result = await this.hooks.action('midi-input', `${this.inputFlags(s)} ${messages.map((m) => m >>> 0).join(',')}`);
    }
    const method = this.hooks.method();
    const written = s.midiUseWrittenPitch ? MIDI_PLAY_WRITTEN_PITCH : 0;

    if (method === 'by-duration') {
      // addNoteEventsToInputState: PlaybackController::playNotes, with "Play when setting pitch" (not "Play MIDI input");
      // with velocity and duration the keys heard until their release, as the sound preview hears them
      if (!s.hearWhenEditing || !s.previewByDuration) return;
      if (s.useMidiVelocityAndDuration) this.hooks.play(messages, MIDI_PLAY_NOTES + written);
      else if (result?.playInput) this.hooks.playInputNotes();
      return;
    }

    const flags =
      (s.hearWhenEditing && s.playNotesOnMidiInput ? MIDI_PLAY_NOTES : 0) +
      (method ? MIDI_PLAY_NOTE_INPUT : 0) +
      (s.useMidiVelocityAndDuration ? MIDI_PLAY_VELOCITY_AND_DURATION : 0) +
      written;
    this.hooks.play(messages, flags);

    // The first key of a batch in the automatic real time: its note is extended while held (m_extendNoteTimer), and
    // the input goes on at once (doRealtimeAdvance)
    if (method === 'realtime-auto' && isNoteOn(messages[0]) && !this.realtimeTimer) {
      clearTimeout(this.extendNoteTimer);
      this.extendNoteTimer = setTimeout(() => this.extendCurrentNote(), s.realtimeDelay);
      this.hooks.enableMetronome();
      void this.realtimeAdvance();
    }
  }

  /** NotationMidiInput::onRealtimeAdvance in the automatic real time (the pedal, Enter of the number pad): the clock
   *  started, or stopped when it runs. True when it was the automatic real time (the manual one is the action's). */
  toggleRealtime(): boolean {
    if (this.hooks.method() !== 'realtime-auto') return false;
    if (this.realtimeTimer) {
      this.stopRealtime();
      this.hooks.disableMetronome();
    } else {
      this.allowRealtimeRests = true;
      this.hooks.enableMetronome();
      this.runRealtime();
    }
    return true;
  }

  /** The args of the action "realtime-advance" by the pedal: the MIDI input's pitch ("0" sounding). */
  realtimeAdvanceArgs(): string {
    return this.hooks.settings().midiUseWrittenPitch ? '' : '0';
  }

  /** Whether the automatic real time's clock runs. */
  running(): boolean {
    return !!this.realtimeTimer;
  }

  private runRealtime(): void {
    clearInterval(this.realtimeTimer);
    this.realtimeTimer = setInterval(() => void this.realtimeAdvance(), Math.max(1, this.hooks.settings().realtimeDelay));
  }

  private stopRealtime(): void {
    clearInterval(this.realtimeTimer);
    this.realtimeTimer = 0;
  }

  /** NotationMidiInput::doRealtimeAdvance: out of the real time and note input, or with no key held while rests are not
   *  allowed, the clock and the metronome stop (the engine says so: the action not done); else the click at the
   *  input's tick and "Realtime advance" (the click's 100 ms ahead of the advance are left out, as for the pedal). */
  private async realtimeAdvance(): Promise<void> {
    const s = this.hooks.settings();
    const result = await this.hooks.action('midi-realtime-advance', `${this.allowRealtimeRests ? 1 : 0} ${s.midiUseWrittenPitch ? 1 : 0}`);
    if (!result?.done) {
      this.stopRealtime();
      this.hooks.disableMetronome();
      this.allowRealtimeRests = true;
      return;
    }
    if (result.metronome !== undefined) this.hooks.click(result.metronome);
  }

  /** NotationMidiInput::doExtendCurrentNote: the key still held after the delay, its note tied on at each tick. */
  private extendCurrentNote(): void {
    this.extendNoteTimer = 0;
    if (!this.hooks.method() || this.realtimeTimer) return;
    this.allowRealtimeRests = false;
    this.runRealtime();
    void this.realtimeAdvance();
  }

  /** The score closed or another shown: the clocks stop. */
  reset(): void {
    this.stopRealtime();
    clearTimeout(this.extendNoteTimer);
    this.extendNoteTimer = 0;
    this.allowRealtimeRests = false;
  }
}
