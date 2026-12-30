// Edit > Preferences > Audio & MIDI > "MIDI input" and "MIDI output" (item L5r of docs/LEVE.md), as the prototype does
// them (items 2e4a and 2e4b of docs/EVIDENCE.md, distr/webmidi.js and its WebMidiInPort and WebMidiOutPort): the
// desktop's MIDI ports list "No device" and the system's devices (WinMidiInPort, WinMidiOutPort, which leaves out the
// software synthesizers), and MidiInputOutputController connects the one of [io] inputDeviceId (by default "", the first
// device) and [io] outputDeviceId (by default "-1", "No device") at start, when the setting changes, and when the devices
// change (checkConnection: one unplugged falls back to the first device or "No device"; the chosen one, plugged in again,
// is connected again).
//
// Here the devices are the browser's (Web MIDI, navigator.requestMIDIAccess), which asks the user first. As in the
// prototype, nothing is asked at start: if the site already has the permission the devices are there from the start, as
// on the desktop; otherwise it is asked when Preferences > Audio & MIDI opens. Browsers without Web MIDI (Safari, also on
// the iPad and iPhone) have "No device" only.
//
// A keyboard's messages go to the app in batches of 20 ms (NotationMidiInput's PROCESS_INTERVAL), only the kinds the
// desktop takes (note on and off, controllers, pitch bend), packed as WinMM gives them: status | data1 << 8 | data2 << 16.
// What the audio engine plays goes to the output chosen (FluidSynth sends each event it plays to the desktop's port; here
// the audio worklet posts them to the page, audio.ts), as it comes.
//
// Item L5r4: the system exclusive messages (the keyboard's MMC buttons: Play, Pause, Stop, Locate) reach a site only
// with Web MIDI's "sysex" permission, which the browser asks with a stronger warning (to control and reprogram the MIDI
// devices). The desktop always gets them; here they are asked only when the user chooses to (Preferences > MIDI
// mappings), and from then on, the site having the permission, the devices are opened with it from the start.

export interface MidiDevice {
  id: string;
  name: string;
}

/** The desktop's "No device" (NONE_DEVICE_ID), first in each list. */
export const NONE_DEVICE = '-1';

/** The bytes of a channel message of this status byte, the status included (MIDI 1.0); 0 for what isn't one. */
export function channelMessageLength(status: number): number {
  if (status < 0x80 || status >= 0xf0) return 0;
  const kind = status & 0xf0;
  return kind === 0xc0 || kind === 0xd0 ? 2 : 3;
}

/** The channel messages of a Web MIDI message's data, packed as WinMM gives them to WinMidiInPort (status | data1 << 8 |
 *  data2 << 16). System messages (sysex, clock, active sensing...) are left out, as Event::fromMidi10Package leaves them
 *  out on the desktop. A browser gives one message per event; more are split. */
export function packChannelMessages(data: ArrayLike<number> | null | undefined): number[] {
  const bytes = Array.from(data ?? []);
  const out: number[] = [];
  let i = 0;
  while (i < bytes.length) {
    const status = bytes[i];
    if (status === 0xf0) {
      // a system exclusive message: up to its end (0xF7)
      const end = bytes.indexOf(0xf7, i + 1);
      i = end < 0 ? bytes.length : end + 1;
      continue;
    }
    const length = channelMessageLength(status);
    if (!length) {
      i += status >= 0xf0 ? (status === 0xf2 ? 3 : status === 0xf1 || status === 0xf3 ? 2 : 1) : 1;
      continue;
    }
    const d1 = length > 1 ? (bytes[i + 1] ?? 0) & 0x7f : 0;
    const d2 = length > 2 ? (bytes[i + 2] ?? 0) & 0x7f : 0;
    out.push((status | (d1 << 8) | (d2 << 16)) >>> 0);
    i += length;
  }
  return out;
}

/** The bytes of a packed MIDI 1.0 channel message; null for what isn't one. */
export function unpackChannelMessage(packed: number): number[] | null {
  const status = packed & 0xff;
  const length = channelMessageLength(status);
  if (!length) return null;
  return [status, (packed >>> 8) & 0x7f, (packed >>> 16) & 0x7f].slice(0, length);
}

/** The system exclusive messages of a Web MIDI message's data, each from its 0xF0 to its 0xF7 (or to the end, for one
 *  the browser gave in pieces), in order. */
export function sysexMessages(data: ArrayLike<number> | null | undefined): number[][] {
  const bytes = Array.from(data ?? []);
  const out: number[][] = [];
  let i = bytes.indexOf(0xf0);
  while (i >= 0) {
    const end = bytes.indexOf(0xf7, i + 1);
    out.push(bytes.slice(i, end < 0 ? bytes.length : end + 1));
    i = end < 0 ? -1 : bytes.indexOf(0xf0, end + 1);
  }
  return out;
}

/** The kinds NotationMidiInput takes (ACCEPTED_OPCODES): note on, note off, control change and pitch bend. */
export function acceptedByInput(packed: number): boolean {
  const kind = packed & 0xf0;
  return kind === 0x80 || kind === 0x90 || kind === 0xb0 || kind === 0xe0;
}

/** A software synthesizer of the system, which WinMidiOutPort leaves out of the list (WinMM's MOD_SWSYNTH: on Windows,
 *  the "Microsoft GS Wavetable Synth"). Web MIDI doesn't say what a port is, so it is known by its name. */
export function isSoftwareSynth(name: string | null | undefined): boolean {
  return /^Microsoft GS Wavetable (SW )?Synth$/i.test(String(name ?? '').trim());
}

type PortMap = { forEach(callback: (port: MIDIPort) => void): void } | null | undefined;

/** The connected ports of a MIDIAccess map, in the browser's order. */
export function listPorts(ports: PortMap, keep: (port: MIDIPort) => boolean = () => true): MidiDevice[] {
  const list: MidiDevice[] = [];
  ports?.forEach((port) => {
    if (port && port.state !== 'disconnected' && keep(port)) list.push({ id: String(port.id), name: String(port.name || port.id) });
  });
  return list;
}

/**
 * MidiInputOutputController::checkConnection: the device to connect to now, or null to stay. `available` is the port's
 * list ("No device" first). The setting's device when it is there and not connected yet; else the one connected, if it
 * is still there; else the first device, or "No device".
 */
export function checkConnection(preferred: string, current: string, available: string[]): string | null {
  if (preferred && preferred !== current && available.includes(preferred)) return preferred;
  if (available.includes(current)) return null;
  return available.find((id) => id !== NONE_DEVICE) ?? NONE_DEVICE;
}

/** What Web MIDI gives the page: "unsupported" (no Web MIDI), "prompt" (not asked yet), "denied", "granted", "error". */
export type MidiState = 'unsupported' | 'prompt' | 'denied' | 'granted' | 'error';

const sameList = (a: MidiDevice[], b: MidiDevice[]) => a.length === b.length && a.every((d, i) => d.id === b[i].id && d.name === b[i].name);

/** NotationMidiInput's PROCESS_INTERVAL: the messages of 20 ms go to the app together (a chord is one batch). */
const PROCESS_INTERVAL = 20;

export interface MidiHooks {
  /** The settings' devices (io/inputDeviceId, io/outputDeviceId). */
  preferred(): { input: string; output: string };
  /** A keyboard's messages, one batch. */
  onInput(messages: number[]): void;
  /** Item L5r3: MidiInputOutputController::onMidiEventReceived asks MidiRemote first, at once, for each message: true
   *  when a MIDI mapping took it (its action run), and then it goes no further. */
  remote?(packed: number): boolean;
  /** Item L71: a message that "Play and write" takes, with the time it came (the page's clock): it goes no further then. */
  take?(packed: number, time: number): boolean;
  /** Item L5r4: a system exclusive message (from 0xF0), for MidiRemote (MMC); only with the "sysex" permission. */
  sysex?(bytes: number[]): void;
  /** An output was opened (true) or closed: the audio engine sends what it plays only while one is open. */
  onOutputOpen(open: boolean): void;
  /** Lines for the console (with #log). */
  log?(text: string): void;
}

export class MidiDevices {
  /** The state as last known; "prompt" until start() has read it. */
  state: MidiState = 'prompt';
  /** Item L5r4: whether the devices are open with the "sysex" permission (the MMC buttons reach the app), and what the
   *  browser said when it was last asked for it. */
  sysex = false;
  sysexState: 'prompt' | 'denied' | 'granted' = 'prompt';
  private access: MIDIAccess | null = null;
  private requesting: Promise<boolean> | null = null;
  private inputs: MidiDevice[] = [];
  private outputs: MidiDevice[] = [];
  /** The ports connected (deviceID): "" before any connection, NONE_DEVICE for "No device". */
  private inputId = '';
  private outputId = '';
  private input: MIDIInput | null = null;
  private output: MIDIOutput | null = null;
  private queue: number[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly listeners = new Set<() => void>();
  /** Item L5r3: who listens to the port's messages themselves (the Assign dialog: EditMidiMappingModel). */
  private readonly messageListeners = new Set<(packed: number) => void>();
  private readonly nav: Navigator;
  private readonly hooks: MidiHooks;

  constructor(nav: Navigator, hooks: MidiHooks) {
    this.nav = nav;
    this.hooks = hooks;
    if (!this.supported()) this.state = 'unsupported';
  }

  supported(): boolean {
    return typeof this.nav?.requestMIDIAccess === 'function';
  }

  private log(text: string): void {
    this.hooks.log?.(`[midi] ${text}`);
  }

  /** At start: the devices, without asking the user (only if the site already has the permission). */
  async start(): Promise<boolean> {
    if (!this.supported()) {
      this.log('no Web MIDI in this browser');
      return false;
    }
    const query = async (sysex: boolean): Promise<string> => {
      try {
        return (await this.nav.permissions.query({ name: 'midi', sysex } as unknown as PermissionDescriptor)).state;
      } catch {
        return 'prompt';
      }
    };
    // (with the "sysex" permission given before, item L5r4, the devices are opened with it, without asking)
    const sysex = await query(true);
    if (sysex === 'denied') this.sysexState = 'denied';
    if (sysex === 'granted') return this.open(false, true);
    const permission = await query(false);
    if (permission !== 'granted') {
      this.state = permission === 'denied' ? 'denied' : 'prompt';
      this.log(`permission: ${permission} (asked when Preferences > Audio & MIDI opens)`);
      return false;
    }
    return this.open(false);
  }

  /** Preferences > Audio & MIDI opened: asks the browser, if the site has no permission yet. */
  request(): Promise<boolean> {
    if (!this.supported()) return Promise.resolve(false);
    return this.open(true);
  }

  /** Item L5r4: the "sysex" permission asked (the browser's stronger warning), and the devices opened again with it,
   *  the same ports connected. True when the site has it. */
  async requestSysex(): Promise<boolean> {
    if (!this.supported()) return false;
    // (after an ask for the devices without it that is still waiting)
    await this.requesting?.catch(() => false);
    if (this.sysex) return true;
    this.requesting = null;
    const ok = await this.open(true, true);
    // (refused: the devices open before stay open, without it)
    if (!ok && this.access) this.requesting = Promise.resolve(true);
    return ok;
  }

  private open(asked: boolean, sysex = false): Promise<boolean> {
    if (this.access && (this.sysex || !sysex)) return Promise.resolve(true);
    this.requesting ??= Promise.resolve()
      .then(() => this.nav.requestMIDIAccess({ sysex }))
      .then(
        (access) => {
          const before = this.access;
          this.access = access;
          this.state = 'granted';
          this.sysex = sysex;
          if (sysex) this.sysexState = 'granted';
          this.log(`access granted${sysex ? ' with sysex' : ''}${asked ? ' (asked)' : ''}`);
          access.onstatechange = () => this.refresh();
          if (before) {
            // (the same ports, now from the access with sysex)
            before.onstatechange = null;
            this.connectInput(this.inputId);
            this.connectOutput(this.outputId);
          }
          this.refresh(true);
          return true;
        },
        (error: unknown) => {
          this.requesting = null;
          const name = (error as { name?: string })?.name;
          if (sysex && (name === 'NotAllowedError' || name === 'SecurityError')) this.sysexState = 'denied';
          if (sysex && (this.access || this.sysexState === 'denied')) {
            // (the sysex permission refused: the devices open before stay open without it, and the ones not asked yet
            // can still be asked without it)
            this.log(`sysex not given: ${name ?? String(error)}`);
            this.notify();
            return false;
          }
          this.state = name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error';
          this.log(`access not given: ${name ?? String(error)}`);
          this.notify();
          return false;
        },
      );
    return this.requesting;
  }

  /** The inputs and outputs (without "No device", which the lists put first). */
  inputList(): MidiDevice[] {
    return this.inputs.slice();
  }

  outputList(): MidiDevice[] {
    return this.outputs.slice();
  }

  /** The devices connected (the boxes show them, as the desktop's midiInPort()->deviceID()). */
  inputDevice(): string {
    return this.inputId || NONE_DEVICE;
  }

  outputDevice(): string {
    return this.outputId || NONE_DEVICE;
  }

  /** `listener` is told when the lists, the devices connected or the state change; returns what stops it. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const listener of [...this.listeners]) listener();
  }

  /** Item L71: the devices looked at again: Firefox does not tell of one unplugged (it has no statechange event). */
  look(): void {
    if (this.access) this.refresh();
  }

  /** Item L71: with no input connected (one unplugged and plugged in again, or the first one plugged in after the start,
   *  which the desktop leaves for Preferences), the first there is. */
  takeAnInput(): void {
    if (!this.inputName() && this.inputs.length) this.connectInput(this.inputs[0].id);
  }

  /** Item L71: "No device" chosen in Preferences is so again. */
  leaveInput(): void {
    if (this.hooks.preferred().input === NONE_DEVICE && this.inputDevice() !== NONE_DEVICE) this.connectInput(NONE_DEVICE);
  }

  /** The browser's lists read again (a device plugged in or out, or the first list after the permission), and each port
   *  checked as MidiInputOutputController does when its port's devices change. */
  private refresh(first = false): void {
    const inputs = listPorts(this.access?.inputs as PortMap);
    const outputs = listPorts(this.access?.outputs as PortMap, (port) => !isSoftwareSynth(port.name));
    const inputsChanged = first || !sameList(inputs, this.inputs);
    const outputsChanged = first || !sameList(outputs, this.outputs);
    this.inputs = inputs;
    this.outputs = outputs;
    if (inputsChanged) {
      this.log(`inputs: ${inputs.length ? inputs.map((d) => d.name).join(', ') : 'none'}`);
      this.checkInput();
    }
    if (outputsChanged) {
      this.log(`outputs: ${outputs.length ? outputs.map((d) => d.name).join(', ') : 'none'}`);
      this.checkOutput();
    }
    if (inputsChanged || outputsChanged) this.notify();
  }

  private checkInput(): void {
    const id = checkConnection(this.hooks.preferred().input, this.inputId, [NONE_DEVICE, ...this.inputs.map((d) => d.id)]);
    if (id !== null) this.connectInput(id);
  }

  private checkOutput(): void {
    const id = checkConnection(this.hooks.preferred().output, this.outputId, [NONE_DEVICE, ...this.outputs.map((d) => d.id)]);
    if (id !== null) this.connectOutput(id);
  }

  /** The setting of a port changed (midiInputDeviceIdChanged: connect), or went back to its value (Cancel, Reset
   *  preferences): its device is connected. "" (the input's default) is the first device, as at start. */
  connectPreferred(): void {
    const { input, output } = this.hooks.preferred();
    if (!this.access) return;
    if (input) this.connectInput(input);
    else this.connectInput(this.inputs[0]?.id ?? NONE_DEVICE);
    this.connectOutput(output || NONE_DEVICE);
    this.notify();
  }

  /** A device chosen in the box: connected at once (the setting changed: MidiInputOutputController connects it). */
  choose(kind: 'input' | 'output', id: string): boolean {
    const ok = kind === 'input' ? this.connectInput(id) : this.connectOutput(id);
    this.notify();
    return ok;
  }

  /** WinMidiInPort::connect: the port listened to from now on ("No device": none). */
  private connectInput(id: string): boolean {
    if (this.input) {
      const port = this.input;
      this.input = null;
      port.onmidimessage = null;
      void Promise.resolve()
        .then(() => port.close())
        .catch(() => {});
      this.log(`input disconnected: ${port.name}`);
    }
    this.inputId = id;
    if (!id || id === NONE_DEVICE) return true;
    let found: MIDIInput | null = null;
    this.access?.inputs.forEach((port) => {
      if (String(port.id) === id && port.state !== 'disconnected') found = port;
    });
    const port = found as MIDIInput | null;
    if (!port) {
      this.inputId = '';
      return false;
    }
    this.input = port;
    port.onmidimessage = (event) => this.received(event.data, event.timeStamp);
    void Promise.resolve()
      .then(() => port.open())
      .catch(() => {});
    this.log(`input connected: ${port.name}`);
    return true;
  }

  /** WinMidiOutPort::connect: the output sent to from now on ("No device": none). */
  private connectOutput(id: string): boolean {
    if (this.output) {
      const port = this.output;
      this.output = null;
      this.hooks.onOutputOpen(false);
      void Promise.resolve()
        .then(() => port.close())
        .catch(() => {});
      this.log(`output disconnected: ${port.name}`);
    }
    this.outputId = id;
    if (!id || id === NONE_DEVICE) return true;
    let found: MIDIOutput | null = null;
    this.access?.outputs.forEach((port) => {
      if (String(port.id) === id && port.state !== 'disconnected' && !isSoftwareSynth(port.name)) found = port;
    });
    const port = found as MIDIOutput | null;
    if (!port) {
      this.outputId = '';
      return false;
    }
    this.output = port;
    void Promise.resolve()
      .then(() => port.open())
      .catch(() => {});
    this.log(`output connected: ${port.name}`);
    this.hooks.onOutputOpen(true);
    return true;
  }

  /** Whether an output is open (the audio engine is told so when it starts). */
  outputOpen(): boolean {
    return !!this.output;
  }

  /** What the audio engine played, packed MIDI 1.0 messages, to the open output at once (WinMidiOutPort::sendEvent:
   *  midiOutShortMsg); false when none is open. */
  send(messages: readonly number[]): boolean {
    const output = this.output;
    if (!output) return false;
    for (const packed of messages) {
      const bytes = unpackChannelMessage(packed);
      if (!bytes) continue;
      try {
        output.send(bytes);
      } catch (error) {
        this.log(`output send failed: ${(error as { name?: string })?.name ?? String(error)}`);
        return false;
      }
    }
    return true;
  }

  /** Item L5r3: `listener` is given each channel message of the input connected, as it comes (midiInPort's
   *  eventReceived); returns what stops it. */
  onMessage(listener: (packed: number) => void): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  /** The name of the input connected, "" for none (EditMidiMappingModel::deviceName; "No device" is the caller's). */
  inputName(): string {
    return this.inputs.find((d) => d.id === this.inputId)?.name ?? '';
  }

  /** A message from the keyboard listened to: given to MidiRemote first (item L5r3), else kept for the next batch
   *  (NotationMidiInput's queue). */
  private received(data: Uint8Array | null, time: number): void {
    // (item L5r4: a system exclusive message goes to MidiRemote, and never to the note input)
    if (this.hooks.sysex && data?.includes(0xf0)) for (const bytes of sysexMessages(data)) this.hooks.sysex(bytes);
    for (const packed of packChannelMessages(data)) {
      for (const listener of [...this.messageListeners]) listener(packed);
      if (!acceptedByInput(packed) || this.hooks.remote?.(packed) || this.hooks.take?.(packed, time)) continue;
      this.queue.push(packed);
    }
    if (!this.queue.length || this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const batch = this.queue;
      this.queue = [];
      if (batch.length) this.hooks.onInput(batch);
    }, PROCESS_INTERVAL);
  }
}
