// parity overlay: types for touchinput.js, for the unit tests (tests/unit/touchInput.test.ts)
export const TABLET_SCALE: number;
export const PHONE_SCALE: number;
export const TABLET_MIN_SIDE: number;
export function touchScale(options?: {
  coarse?: boolean;
  finePointer?: boolean;
  screenWidth?: number;
  screenHeight?: number;
  requested?: string | number | null;
}): number;
export function touchScaleOf(win: any): number;
export function touchBarShown(options?: {
  coarse?: boolean;
  finePointer?: boolean;
  requested?: string | number | null;
}): boolean;
export function touchBarShownOf(win: any): boolean;
export function qtEnvironment(scale: number, touchBar?: boolean): Record<string, string>;
export const AUDIO_START_EVENTS: string[];
export function isAudioStartGesture(
  event: { type: string; pointerType?: string } | null | undefined,
  activation?: { isActive?: boolean } | null,
): boolean;
