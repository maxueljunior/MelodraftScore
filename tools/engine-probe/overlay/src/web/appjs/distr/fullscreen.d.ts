// parity overlay: types for fullscreen.js, for the unit tests (tests/unit/fullScreen.test.ts)
export const LOCKED_KEYS: string[];
export function installFullScreen(options?: {
  doc?: any;
  keyboard?: any;
  onChange?: (fullScreen: boolean) => void;
  log?: { warn?: (...args: any[]) => void };
}): {
  toggle(): Promise<boolean>;
  enter(): Promise<boolean>;
  leave(): Promise<boolean>;
  isFullScreen(): boolean;
  readonly locked: boolean;
};
