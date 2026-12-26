// Types for weights.mjs: what GAME's weights, YourMT3+'s and Beat This!'s have in common.
export interface Weight { name: string; url: string; bytes: number; sha256: string }
export class Weights {
  open(): Promise<void>;
  close(): Promise<void>;
}
export class FileWeights extends Weights {}
