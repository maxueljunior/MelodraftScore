// parity overlay (item 2e4a): types for webmidi.js, for the unit tests (tests/unit/webMidi.test.ts)
export function channelMessageLength(status: number): number;
export function packChannelMessages(data: ArrayLike<number> | null | undefined): number[];
export interface MidiDeviceInfo { id: string; name: string }
export function listInputs(access: any): MidiDeviceInfo[];
export function createWebMidi(options: {
  navigator: any;
  app: () => any;
  log?: (text: string) => void;
  now?: () => number;
}): {
  start: () => Promise<boolean>;
  request: () => Promise<boolean>;
  inputs: () => MidiDeviceInfo[];
  connectInput: (id: string) => boolean;
  disconnectInput: () => void;
  connectedInput: () => string;
  state: () => string;
};
