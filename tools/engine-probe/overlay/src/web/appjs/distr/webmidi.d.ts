// parity overlay (items 2e4a and 2e4b): types for webmidi.js, for the unit tests (tests/unit/webMidi.test.ts)
export function channelMessageLength(status: number): number;
export function packChannelMessages(data: ArrayLike<number> | null | undefined): number[];
export function unpackChannelMessage(packed: number): number[] | null;
export interface MidiDeviceInfo { id: string; name: string }
export function listInputs(access: any): MidiDeviceInfo[];
export function listOutputs(access: any): MidiDeviceInfo[];
export function isSoftwareSynth(name: string): boolean;
export function createWebMidi(options: {
  navigator: any;
  app: () => any;
  log?: (text: string) => void;
  now?: () => number;
  onOutputConnected?: (open: boolean) => void;
}): {
  start: () => Promise<boolean>;
  request: () => Promise<boolean>;
  inputs: () => MidiDeviceInfo[];
  connectInput: (id: string) => boolean;
  disconnectInput: () => void;
  connectedInput: () => string;
  outputs: () => MidiDeviceInfo[];
  connectOutput: (id: string) => boolean;
  disconnectOutput: () => void;
  connectedOutput: () => string;
  sendOutput: (messages: number | number[]) => boolean;
  sentCount: () => number;
  state: () => string;
};
