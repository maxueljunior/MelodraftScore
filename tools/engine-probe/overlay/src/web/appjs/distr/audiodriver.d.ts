// parity overlay: types for audiodriver.js, for the unit tests (tests/unit/audioDriver.test.ts)
declare const AudioDriver: {
  inited: boolean;
  unavailable: boolean;
  onInited: (() => void) | null;
  onLoadSoundFont: ((request: unknown) => void) | null;
  onSoundFontAdded: ((result: unknown) => void) | null;
  setup(config: unknown, rpcPort: unknown, audioContext?: unknown): Promise<void>;
  postToEngine(message: unknown, transfer?: unknown[]): void;
  onMidiOut: ((messages: number[]) => void) | null;
  midiOutputConnected: boolean;
  setMidiOutputConnected(connected: boolean): void;
  outputs: { outputs(): { id: string; name: string }[]; has(id: string): boolean; request?: () => unknown } | null;
  sinkId: string;
  outputDevices(): { id: string; name: string }[];
  canChooseOutput(): boolean;
  requestOutputNames(): boolean; // item 7g
  setOutputDevice(id: string): boolean;
  outputSpec():{ sampleRate: number; samplesPerChannel: number; audioChannelCount: number };
  open(): void;
  resume(): void;
  suspend(): void;
  close(): void;
};
export default AudioDriver;
