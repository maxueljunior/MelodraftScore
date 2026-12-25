// Types for weights.mjs: what GAME's weights and YourMT3+'s have in common.
export interface Weight { name: string; url: string; bytes: number; sha256: string }
export class Weights {
  open(): Promise<void>;
  close(): Promise<void>;
}
