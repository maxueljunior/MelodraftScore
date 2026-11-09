// parity overlay (item 2f4, touch): what the page decides for a touch screen before the app starts.
//
// 1. Larger targets on touch screens only. The desktop app's buttons are 30 px (MINIMUM_BUTTON_SIZE in
//    themeapi.cpp), its menu items 32 px and its palette cells 47×25; a finger wants about 44 (Apple) to 48
//    (Android). On a touch screen the whole interface is drawn larger, with Qt's own scale factor
//    (QT_SCALE_FACTOR, given to the app through qtloader's qt.environment), as the desktop app is on a
//    Windows screen set to 150%: the same layout and functions, in larger pixels. A tablet (shorter side of
//    600 CSS px or more) gets 1.5: buttons of 45 px and menu items of 48, the 44 px that Apple asks for
//    (item 4a of docs/PARIDADE.md, the tablet's criterion; it was 1.4, buttons of 42, since item 2f4).
//    A phone 1.2 (36 px), because at 1.4 a phone held sideways keeps a strip of about 115 px for the
//    score (the phone is decided in item 4e). A screen with a mouse or trackpad as well
//    ("any-pointer: fine", an iPad with a keyboard and trackpad) keeps 1: Qt for WebAssembly places mouse
//    events in a popup window at a wrong spot when scaled (QWasmWindow::deliverPointerEvent maps a native
//    position with a logical function), and a mouse doesn't need larger targets. "?scale=<n>" in the
//    address chooses another factor (1 turns it off), from 0.5 to 3.
//
// 2. Sound starting when the finger leaves the screen. Browsers let audio start only during a user
//    gesture, and with a finger the gesture is the lifting of it (pointerup, touchend), not the touching
//    (pointerdown): the HTML standard's "activation-triggering input events" are keydown, mousedown,
//    pointerdown of a mouse, pointerup of anything else, and touchend. Safari keeps to that; starting on a
//    touch's pointerdown could leave an iPhone silent.

export const TABLET_SCALE = 1.5;
export const PHONE_SCALE = 1.2;
export const TABLET_MIN_SIDE = 600;

export function touchScale({ coarse = false, finePointer = false, screenWidth = 0, screenHeight = 0, requested = null } = {}) {
  if (requested !== null && requested !== undefined && String(requested).trim() !== '') {
    const asked = Number(requested);
    if (Number.isFinite(asked) && asked >= 0.5 && asked <= 3) return asked;
  }
  if (!coarse || finePointer) return 1;
  return Math.min(screenWidth, screenHeight) >= TABLET_MIN_SIDE ? TABLET_SCALE : PHONE_SCALE;
}

const matches = (win, query) => {
  try {
    return Boolean(win.matchMedia?.(query).matches);
  } catch {
    return false;
  }
};

// The factor for this page: its screen, its pointers and the address
export function touchScaleOf(win) {
  let requested = null;
  try {
    requested = new URLSearchParams(win.location?.search ?? '').get('scale');
  } catch {
    requested = null;
  }
  return touchScale({
    coarse: matches(win, '(pointer: coarse)'),
    finePointer: matches(win, '(any-pointer: fine)'),
    screenWidth: win.screen?.width ?? win.innerWidth ?? 0,
    screenHeight: win.screen?.height ?? win.innerHeight ?? 0,
    requested,
  });
}

// 3. The touch bar (item 2f5): keys under the score for writing without a physical keyboard, the note
//    letters, the arrows, Esc and Undo (WebTouchBar.qml in the app). On a touch screen only, as the larger
//    targets: a primary pointer that is coarse and no fine one. It doesn't follow the scale, so "?scale=1"
//    keeps it; "?touchbar=1" shows it anywhere (a desktop, for a test) and "?touchbar=0" leaves it out.
export function touchBarShown({ coarse = false, finePointer = false, requested = null } = {}) {
  const asked = requested === null || requested === undefined ? '' : String(requested).trim();
  if (asked === '1') return true;
  if (asked === '0') return false;
  return coarse && !finePointer;
}

export function touchBarShownOf(win) {
  let requested = null;
  try {
    requested = new URLSearchParams(win.location?.search ?? '').get('touchbar');
  } catch {
    requested = null;
  }
  return touchBarShown({
    coarse: matches(win, '(pointer: coarse)'),
    finePointer: matches(win, '(any-pointer: fine)'),
    requested,
  });
}

// The environment variables the app gets for that factor and the touch bar (qtloader's qt.environment)
export function qtEnvironment(scale, touchBar = false) {
  const environment = scale === 1 ? {} : { QT_SCALE_FACTOR: String(scale) };
  if (touchBar) environment.NOTAVIA_TOUCH_BAR = '1';
  return environment;
}

// The events that may start audio, and which of them do
export const AUDIO_START_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'];

// Item 4c: and only while the browser counts the page as activated (navigator.userActivation, Safari 16.4 and
// Chrome; a browser without it is taken at its word). In Playwright's WebKit a finger's pointerup came once
// without activation (a slow main thread: the activation of the touch had expired), and the start was spent on
// it: resuming audio then would leave the page silent. Without activation, the start waits for the touchend
// that follows, or for the next gesture.
export function isAudioStartGesture(event, activation = null) {
  if (!event) return false;
  if (activation && activation.isActive === false) return false;
  if (event.type === 'pointerdown') return event.pointerType === 'mouse';
  if (event.type === 'pointerup') return event.pointerType !== 'mouse';
  return AUDIO_START_EVENTS.includes(event.type);
}
