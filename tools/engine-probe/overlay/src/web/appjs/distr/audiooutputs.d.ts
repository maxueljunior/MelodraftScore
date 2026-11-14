// parity overlay (item 2e4d): types for audiooutputs.js, for the unit tests (tests/unit/audioOutputs.test.ts)
export interface AudioOutputInfo { id: string; name: string }
export function listOutputs(devices: any): AudioOutputInfo[];
export function createAudioOutputs(options: {
  navigator: any;
  app: () => any;
  log?: (text: string) => void;
}): {
  start: () => Promise<boolean>;
  refresh: () => Promise<boolean>;
  request: () => Promise<boolean>; // item 7g: the Audio device box opened
  outputs: () => AudioOutputInfo[];
  has: (id: string) => boolean;
};
