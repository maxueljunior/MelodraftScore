// parity overlay: types for touchinput.js, for the unit tests (tests/unit/touchInput.test.ts)
export const TABLET_SCALE: number;
export const PHONE_SCALE: number;
export const TABLET_MIN_SIDE: number;
export const FINE_POINTER: string;
export function touchScale(options?: {
  coarse?: boolean;
  finePointer?: boolean;
  screenWidth?: number;
  screenHeight?: number;
  requested?: string | number | null;
}): number;
export function touchScaleOf(win: any): number;
export function turnUprightHint(options?: {
  coarse?: boolean;
  finePointer?: boolean;
  screenWidth?: number;
  screenHeight?: number;
  viewWidth?: number;
  viewHeight?: number;
}): boolean;
export function turnUprightHintOf(win: any): boolean;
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
export const TEXT_INPUT_ATTRIBUTES: Record<string, string>;
export const KEYBOARD_MIN_HEIGHT: number;
export const FIELD_MARGIN: number;
export function keyboardShown(pageHeight: number, visibleHeight: number): boolean;
export function pageShiftForField(fieldTop: number, visibleHeight: number, pageHeight: number): number;
export function isAutoFocus(windowAppearedAt: number | undefined, lastTouchUpAt: number): boolean;
export function installSoftKeyboard(win: any, doc: any): { update: () => void; shift: () => number };
export const FIELD_HEIGHT: number;
export const DRAG_DISTANCE: number;
export function isDrag(down: [number, number] | undefined, up: [number, number]): boolean;
export function isTapOnField(tap: [number, number], fieldTopLeft: [number, number]): boolean;
export const TOUCH_TITLE_BAR_CSS: string;
export const TOUCH_TITLE_BAR_STYLE_ID: string;
export function addTitleBarStyle(root: any, doc: any, css?: string): boolean;
export const TITLE_BAR_THEME_STYLE_ID: string;
export function installTouchTitleBars(win: any, doc: any, container: any, css?: string): { setThemeCss: (css: string) => void };
export function installBackAsEscape(win: any, doc: any, hasScore: () => boolean): { armed: () => boolean };
export function cancelsBrowserPan(event: { cancelable?: boolean; target?: any } | null | undefined, container: any): boolean;
export function installNoBrowserPan(win: any, container: any): (event: any) => void;
export const BAR_HINT_WIDTH: number;
export const BAR_HINT_FADE: number;
export function barScrollState(bar?: { scrollWidth?: number; clientWidth?: number; scrollLeft?: number }): { left: boolean; right: boolean };
export function barScrollStep(clientWidth: number): number;
export function installBarScrollHints(win: any, doc: any, bar: any, t?: (id: string) => string): (() => void) | null;
export interface PageTheme {
  code: string;
  backgroundPrimary?: string;
  backgroundSecondary: string;
  popupBackground: string;
  accent?: string;
  stroke?: string;
  button: string;
  fontPrimary: string;
  link?: string;
  borderWidth?: number;
  buttonOpacityNormal?: number;
  buttonOpacityHit?: number;
}
export const PAGE_THEME_PROPERTIES: string[];
export function rgbaOf(hex: string, alpha?: number): string | null;
export function mixOf(a: string, b: string, weight: number): string | null;
export function luminanceOf(hex: string): number;
export function parsePageTheme(json: string | object | null | undefined): PageTheme | null;
export function isLightPageTheme(theme: PageTheme | null | undefined): boolean;
export function pageThemeProperties(theme: PageTheme | null | undefined): Record<string, string>;
export function titleBarThemeCss(theme: PageTheme | null | undefined): string;
export function applyPageTheme(doc: any, json: string | object | null | undefined, titleBars?: { setThemeCss: (css: string) => void } | null): PageTheme | null;
