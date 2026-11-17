// parity overlay (item 2f4, touch): what the page decides for a touch screen before the app starts.
//
// 1. Larger targets on touch screens only. The desktop app's buttons are 30 px (MINIMUM_BUTTON_SIZE in
//    themeapi.cpp), its menu items 32 px and its palette cells 47×25; a finger wants about 44 (Apple) to 48
//    (Android). On a touch screen the whole interface is drawn larger, with Qt's own scale factor
//    (QT_SCALE_FACTOR, given to the app through qtloader's qt.environment), as the desktop app is on a
//    Windows screen set to 150%: the same layout and functions, in larger pixels. A tablet (shorter side of
//    600 CSS px or more) gets 1.5: buttons of 45 px and menu items of 48, the 44 px that Apple asks for
//    (item 4a of docs/PARIDADE.md, the tablet's criterion; it was 1.4, buttons of 42, since item 2f4).
//    A phone gets the same 1.5 since item 4e (it was 1.2, buttons of 36 px, to spare the score of a phone
//    held sideways): a finger is the same size on a phone, and the phone is used upright, where the score
//    keeps about 393 x 430 px at 1.5; sideways the score is a strip at either factor (about 45 px at 1.5,
//    105 at 1.2), so the page says to turn the phone upright (site/index.html). PHONE_SCALE stays apart
//    from TABLET_SCALE, to be changed alone. A screen with a mouse or trackpad as well
//    ("any-pointer: fine", an iPad with a keyboard and trackpad) keeps 1: Qt for WebAssembly places mouse
//    events in a popup window at a wrong spot when scaled (QWasmWindow::deliverPointerEvent maps a native
//    position with a logical function), and a mouse doesn't need larger targets. "?scale=<n>" in the
//    address chooses another factor (1 turns it off), from 0.5 to 3.
//    Item 4d: a mouse or trackpad is a fine pointer that can hover ("(any-pointer: fine) and (any-hover:
//    hover)"). Android's Chrome also counts a stylus as a fine pointer, without hover: on the emulated tablet
//    (whose touch screen has the STYLUS source, as a tablet with a pen has) "any-pointer: fine" matched with no
//    mouse at all, and the page drew the desktop's size without the touch bar. A stylus alone keeps the touch
//    screen's size.
//
// 2. Sound starting when the finger leaves the screen. Browsers let audio start only during a user
//    gesture, and with a finger the gesture is the lifting of it (pointerup, touchend), not the touching
//    (pointerdown): the HTML standard's "activation-triggering input events" are keydown, mousedown,
//    pointerdown of a mouse, pointerup of anything else, and touchend. Safari keeps to that; starting on a
//    touch's pointerdown could leave an iPhone silent.

export const TABLET_SCALE = 1.5;
export const PHONE_SCALE = 1.5;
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

// A mouse or a trackpad: a fine pointer that hovers (a stylus on Android is fine without hover, item 4d)
export const FINE_POINTER = '(any-pointer: fine) and (any-hover: hover)';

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
    finePointer: matches(win, FINE_POINTER),
    screenWidth: win.screen?.width ?? win.innerWidth ?? 0,
    screenHeight: win.screen?.height ?? win.innerHeight ?? 0,
    requested,
  });
}

// Item 4e: a phone held sideways. The app's bars, at any factor, leave the score a strip (a page of 393 px in
// height has 349 for the app, and the menus, the toolbars, the tabs, the touch bar and the status bar take about
// 305 of them at 1.5). The app is the desktop's, with no layout for that; the page says so, in its bar, while a
// phone (a touch screen whose shorter side is under TABLET_MIN_SIDE) is wider than it is high.
export function turnUprightHint({ coarse = false, finePointer = false, screenWidth = 0, screenHeight = 0, viewWidth = 0, viewHeight = 0 } = {}) {
  if (!coarse || finePointer) return false;
  if (Math.min(screenWidth, screenHeight) >= TABLET_MIN_SIDE) return false;
  return viewWidth > viewHeight;
}

export function turnUprightHintOf(win) {
  return turnUprightHint({
    coarse: matches(win, '(pointer: coarse)'),
    finePointer: matches(win, FINE_POINTER),
    screenWidth: win.screen?.width ?? win.innerWidth ?? 0,
    screenHeight: win.screen?.height ?? win.innerHeight ?? 0,
    viewWidth: win.innerWidth ?? 0,
    viewHeight: win.innerHeight ?? 0,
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
    finePointer: matches(win, FINE_POINTER),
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

// 4. The on-screen keyboard (item 4d, found on an emulated Android tablet with Gboard; Chrome's touch emulation
//    has no on-screen keyboard). Qt for WebAssembly gives every window a hidden <input> and focuses it, with
//    inputmode "text", whenever a text field gets the focus, by a finger or not (QWasmInputContext::
//    updateInputElement); a browser brings up its keyboard on that focus. Three things went wrong on a tablet:
//    a. A dialog that puts the focus on a field by itself (New score focuses the instruments' search field)
//       brought up the keyboard over the lower half of the dialog, its Next button among it, before the user
//       touched anything. Now the first focus of a window's field that comes before any finger has lifted in
//       that window gets inputmode "none" (no keyboard); a tap in that window that leaves the field focused (on
//       the field itself, or on nothing that takes the focus) brings it; a finger dragged from a field (panning the
//       dialog: Qt focuses the field on the press) does not. Only windows that appear after the page
//       starts count (the main window's fields, as a lyric started from the Add menu, bring the keyboard at
//       once, as before).
//    b. The keyboard covers the page from below without making it smaller (Chrome's default, and the page
//       can't be zoomed or scrolled), so a field in the lower part of the screen, as the title of New score,
//       was typed into behind the keyboard. Qt leaves its <input> at the window's corner (the field's place
//       never reaches it here), so the field is where the finger lifted: while the keyboard is up for a field
//       of the window last tapped, and that tap is under the keyboard, the page moves up just enough to show
//       it, and comes back when the keyboard goes.
//    c. Gboard started the text with a capital and offers corrections ("La" for a lyric typed "la"): the
//       desktop app types what the keys say. The <input> gets autocapitalize, autocorrect and autocomplete off and
//       no spellcheck.
export const TEXT_INPUT_ATTRIBUTES = { autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false' };
export const KEYBOARD_MIN_HEIGHT = 120;
export const FIELD_MARGIN = 56;

// Is an on-screen keyboard up: the visible part of the page (visualViewport) much lower than the page
export const keyboardShown = (pageHeight, visibleHeight) => pageHeight - visibleHeight > KEYBOARD_MIN_HEIGHT;

// How far to move the page up so that a field whose top is at fieldTop (in the page, unmoved) shows above the
// keyboard, with room for the field itself; never more than the keyboard's height
export function pageShiftForField(fieldTop, visibleHeight, pageHeight) {
  const need = Math.round(fieldTop + FIELD_MARGIN - visibleHeight);
  return Math.max(0, Math.min(need, Math.round(pageHeight - visibleHeight)));
}

// A window's field focused before any finger lifted in it since it appeared: the window's own doing
export const isAutoFocus = (windowAppearedAt, lastTouchUpAt) => windowAppearedAt !== undefined && !(lastTouchUpAt > windowAppearedAt);

// A tap on a text field, from the field's top-left corner (where Qt puts its <input>): on its row, not left of it
export const FIELD_HEIGHT = 64;
export const isTapOnField = ([x, y], [left, top]) => y >= top - 12 && y <= top + FIELD_HEIGHT && x >= left - 12;

// A finger that travelled more than this between its press and its lifting was a drag, not a tap (CSS px)
export const DRAG_DISTANCE = 16;
export const isDrag = (down, up) => Boolean(down) && Math.hypot(up[0] - down[0], up[1] - down[1]) > DRAG_DISTANCE;

const QT_INPUT = 'qt-window-input-element';

export function installSoftKeyboard(win, doc) {
  const appeared = new WeakMap();
  const observed = new WeakSet();
  const quieted = new WeakSet();
  let lastTouchUp = -Infinity;
  let shift = 0;
  const now = () => win.performance.now();
  const isQtInput = (el) => Boolean(el?.classList?.contains(QT_INPUT));
  const observers = [];
  const record = (records) => {
    const at = now();
    for (const { addedNodes } of records) {
      for (const node of addedNodes) {
        if (node.nodeType !== 1) continue;
        if (isQtInput(node)) appeared.set(node, at);
        node.querySelectorAll?.(`.${QT_INPUT}`).forEach((el) => appeared.set(el, at));
      }
    }
  };
  const observe = (root) => {
    if (!root || observed.has(root) || typeof win.MutationObserver !== 'function') return;
    observed.add(root);
    const observer = new win.MutationObserver(record);
    observer.observe(root, { childList: true, subtree: true });
    observers.push(observer);
  };
  const deepActive = () => {
    let el = doc.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el;
  };
  const setShift = (px) => {
    if (px === shift) return;
    shift = px;
    doc.body.style.transform = px ? `translateY(${-px}px)` : '';
  };
  const update = () => {
    const vv = win.visualViewport;
    const el = deepActive();
    if (!vv || !keyboardShown(win.innerHeight, vv.height) || !isQtInput(el) || el.inputMode !== 'text') {
      setShift(0);
      return;
    }
    // The field: Qt's <input> if Qt placed it, else the last tap, if it was in the field's window
    const r = el.getBoundingClientRect();
    const box = el.parentElement?.getBoundingClientRect() ?? r;
    let top = null;
    if (r.top > box.top + 1) top = r.top + shift;
    else if (lastTap && lastTap.window === el.parentElement) top = lastTap.y - FIELD_MARGIN / 2;
    setShift(top === null ? 0 : pageShiftForField(top, vv.height, win.innerHeight));
  };
  // Where the last finger lifted, in the page unmoved, and in which of Qt's windows; and whether it was dragged
  // (a finger that pans a dialog and happens to start on a field: Qt focuses the field on the press, but a drag is
  // not a tap on it, and the keyboard stays down until one)
  let lastTap = null;
  let lastMoved = false;
  const downs = new Map();
  win.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') downs.set(e.pointerId, [e.clientX, e.clientY]);
  }, true);
  win.addEventListener('pointercancel', (e) => downs.delete(e.pointerId), true);
  win.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
    lastTouchUp = now();
    const down = downs.get(e.pointerId);
    downs.delete(e.pointerId);
    lastMoved = isDrag(down, [e.clientX, e.clientY]);
    const window = e.composedPath?.().find((n) => n?.classList?.contains('qt-window')) ?? null;
    lastTap = { y: e.clientY + shift, window };
    if (lastMoved) return;
    // A tap in the window whose field's keyboard was kept down: Qt doesn't focus a field again when it already has
    // the focus, and it put its <input> at the window's corner (the field had no place yet when it was focused).
    // So once Qt has taken the tap: if the field still has the focus (a tap on another control takes it away), the
    // tap was on the field, or on nothing that takes the focus; bring the keyboard, still during the gesture.
    const el = deepActive();
    if (isQtInput(el) && quieted.has(el) && el.inputMode === 'none') {
      const r = el.getBoundingClientRect();
      const box = el.parentElement?.getBoundingClientRect() ?? r;
      const placed = r.left > box.left + 1 || r.top > box.top + 1;
      const onIt = placed ? isTapOnField([e.clientX, e.clientY], [r.left, r.top])
        : e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
      if (onIt) {
        win.setTimeout(() => {
          if (deepActive() !== el || !quieted.has(el) || el.inputMode !== 'none') return;
          quieted.delete(el);
          el.inputMode = 'text';
          console.log('[js] on-screen keyboard: brought up by a tap on the field');
          ensureKeyboard(el);
        }, 60);
      }
    }
  }, true);
  const focus = win.HTMLElement.prototype.focus;
  // A browser that didn't bring its keyboard (for the changed inputmode, or for a focus it already had) gets the
  // field focused again, after the finger lifted (a gesture that lets it)
  const ensureKeyboard = (el) => win.setTimeout(() => {
    const vv = win.visualViewport;
    if (!vv || keyboardShown(win.innerHeight, vv.height) || deepActive() !== el || el.inputMode !== 'text') return;
    el.blur();
    focus.call(el);
    console.log('[js] on-screen keyboard: the field focused again');
  }, 450);
  win.HTMLElement.prototype.focus = function (...args) {
    const root = this.getRootNode?.();
    if (root && root !== doc) observe(root);
    if (isQtInput(this)) {
      // Qt makes a window and focuses its field in one go, before the observer's callback runs: take its records now
      for (const observer of observers) record(observer.takeRecords());
      for (const [name, value] of Object.entries(TEXT_INPUT_ATTRIBUTES)) this.setAttribute(name, value);
      if (this.inputMode === 'text' && isAutoFocus(appeared.get(this), lastTouchUp)) {
        this.inputMode = 'none';
        quieted.add(this);
        console.log('[js] on-screen keyboard: not brought up by a field the window focused by itself');
      } else if (this.inputMode === 'text' && quieted.has(this)) {
        if (downs.size > 0) {
          // Another field of that window, on a finger's press (as Qt focuses): a tap or a drag (a finger panning the
          // dialog that started on a field)? The keyboard stays down; the lifting decides (above: a tap brings it)
          this.inputMode = 'none';
          console.log('[js] on-screen keyboard: a field focused on a press, in a window whose keyboard was kept down');
        } else if (!lastMoved) {
          // Focused on the lifting of a tap: bring it once the browser has the focus
          quieted.delete(this);
          console.log('[js] on-screen keyboard: a field tapped in a window whose keyboard was kept down');
          ensureKeyboard(this);
        } else {
          this.inputMode = 'none';
        }
      }
    }
    const result = focus.apply(this, args);
    win.setTimeout(update, 400);
    // The text is done (Qt gives the focus back to the window's focus helper, an inputmode "none" element), but
    // Chrome left its keyboard up over the touch bar, as after Esc on the touch bar ending a lyric. Focused again,
    // the helper takes it down (Qt doesn't listen to the helper's blur). The keyboard may still be on its way up
    // (the tap that ended the text focused the field on its press, and the keyboard rises for a few hundred ms):
    // looked at a few times, for a second and a half.
    if (this.classList?.contains('qt-window-focus-helper')) {
      const helper = this;
      const look = (n) => win.setTimeout(() => {
        const vv = win.visualViewport;
        if (!vv || deepActive() !== helper) return;
        if (!keyboardShown(win.innerHeight, vv.height)) {
          if (n < 5) look(n + 1);
          return;
        }
        // Focused again at once, the keyboard stays (measured on the emulated tablet): blurred, it goes down, and
        // the helper gets the focus back once it has (nothing else took the focus meanwhile)
        helper.blur();
        console.log('[js] on-screen keyboard: taken down after the text was done');
        const back = (m) => win.setTimeout(() => {
          const now2 = win.visualViewport;
          if (now2 && keyboardShown(win.innerHeight, now2.height) && m < 6) { back(m + 1); return; }
          const active = deepActive();
          if (!active || active === doc.body) focus.call(helper);
        }, 200);
        back(0);
      }, 300);
      look(0);
    }
    return result;
  };
  win.visualViewport?.addEventListener('resize', update);
  return { update, shift: () => shift };
}

// 5. Android's Back (item 4d). With no on-screen keyboard up, Back (the button, or the gesture from the screen's
//    edge) went back in the tab's history: the page left the app (to the blank page it was opened from), and a
//    score not yet saved was lost behind the browser's "Leave site?" at best. On Android, Back closes what is open.
//    So the page keeps one entry of its own in the history (hasScore decides when; the page says always), added
//    during a tap (Chrome skips
//    entries added without one); Back then takes that entry away and the app gets Esc (closes a menu, a popup, a
//    dialog, leaves note input), and the next tap adds the entry again. Two Backs without a tap between them
//    still leave the page, as a way out; with nothing open the first one does what the browser's would.
export function installBackAsEscape(win, doc, hasScore) {
  let armed = false;
  const deepActive = () => {
    let el = doc.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el;
  };
  win.addEventListener('pointerup', (e) => {
    if (armed || e.pointerType === 'mouse' || !hasScore()) return;
    armed = true;
    win.history.pushState({ notaviaBack: true }, '', win.location.href);
  }, true);
  win.addEventListener('popstate', (e) => {
    if (!armed || e.state?.notaviaBack) return;
    armed = false;
    const target = deepActive() ?? doc.body;
    for (const type of ['keydown', 'keyup']) {
      target.dispatchEvent(new win.KeyboardEvent(type, { key: 'Escape', code: 'Escape', bubbles: true, composed: true, cancelable: true }));
    }
    console.log('[js] Back: Esc to the app');
  });
  return { armed: () => armed };
}

// 6. The dialogs' title bars (item 7a, the dialogs on a tablet). Qt for WebAssembly draws each window's title bar
//    itself, in the page (a <div> in its shadow root, qwasmwindownonclientarea.cpp), with its own CSS
//    (qwasmcssstyle.cpp): 22 px high, the close button 18 by 18 with a 10 px cross, and the title in 'Lucida
//    Grande' (a serif where the font is missing, as on Android and Windows). The app's scale factor doesn't reach
//    it, so on a tablet every dialog had a close button of 18 px, the smallest target of the app, and a title bar
//    of 22 px to drag the dialog by. On a touch screen it gets a finger's size: 44 px high (40 and Qt's 4 below),
//    the buttons 44 px wide with a 16 px cross, and the title in the page's sans-serif at 16 px. Qt measures a
//    window's frame from the page each time it places it (QWasmWindow::frameMargins), so the dialogs are placed
//    with the taller bar. The CSS goes into Qt's shadow root after Qt's own (the same selectors, later wins); a
//    desktop with a mouse keeps Qt's own bar.
export const TOUCH_TITLE_BAR_CSS = `
.title-bar { height: 40px; padding-bottom: 4px; }
.title-bar .image-button { height: 40px; }
.title-bar .image-button.action-button { width: 44px; }
.title-bar .image-button img { width: 16px; height: 16px; background-size: 16px 16px; }
.title-bar .window-name { font-family: system-ui, sans-serif; font-size: 16px; }
`;
export const TOUCH_TITLE_BAR_STYLE_ID = 'notavia-touch-title-bars';

// Puts the CSS into a shadow root, once
export function addTitleBarStyle(root, doc, css = TOUCH_TITLE_BAR_CSS) {
  if (!root || root.getElementById?.(TOUCH_TITLE_BAR_STYLE_ID) || root.querySelector?.(`#${TOUCH_TITLE_BAR_STYLE_ID}`)) return false;
  const style = doc.createElement('style');
  style.id = TOUCH_TITLE_BAR_STYLE_ID;
  style.textContent = css;
  root.appendChild(style);
  return true;
}

// Qt attaches its shadow root to a <div> it puts in the page's container (qwasmscreen.cpp) when the app starts,
// and appends its own style there at once: the page looks for it every 50 ms until it is there (the first dialog
// comes much later), for a minute at most. Lote N of docs/TABLET.md: the bars' colours in the app's theme
// (titleBarThemeCss) go into a second style after it, written again at each change of theme (setThemeCss), also
// when the theme comes before the shadow root.
export const TITLE_BAR_THEME_STYLE_ID = 'notavia-touch-title-bar-theme';

export function installTouchTitleBars(win, doc, container, css = TOUCH_TITLE_BAR_CSS) {
  let tries = 0;
  let root = null;
  let themeCss = '';
  const writeTheme = () => {
    if (!root) return;
    let style = root.getElementById?.(TITLE_BAR_THEME_STYLE_ID) ?? root.querySelector?.(`#${TITLE_BAR_THEME_STYLE_ID}`);
    if (!style) {
      if (!themeCss) return;
      style = doc.createElement('style');
      style.id = TITLE_BAR_THEME_STYLE_ID;
      root.appendChild(style);
    }
    style.textContent = themeCss;
  };
  const look = () => {
    const host = [...(container?.children ?? [])].find((el) => el.shadowRoot);
    if (host) {
      root = host.shadowRoot;
      addTitleBarStyle(root, doc, css);
      writeTheme();
      console.log('[js] dialogs\' title bars: at a finger\'s size');
      return;
    }
    if (++tries < 1200) win.setTimeout(look, 50);
  };
  look();
  return {
    setThemeCss: (next) => {
      themeCss = next ?? '';
      writeTheme();
    },
  };
}

// 9. The page in the app's theme (lote N of docs/TABLET.md, a touch screen only). On a touch screen the page's two
//    buttons lie at the end of the app's menu bar row, its menu opens over the app, and Qt draws every dialog's title
//    bar in the page (6, above): in the dark and the high-contrast themes they were light grey squares, a white menu
//    and light grey bars with dark text in a black or dark window, the brightest things on the screen. The app tells
//    the page its theme when it starts and at each change (webpagetheme.cpp: the code and the values the page paints
//    with), and the page paints them as the app paints its own: a button as the app's FlatButton (the theme's button
//    colour at its normal opacity, at its hit opacity when pressed, the accent while its menu is open, as the app's
//    MenuButton; a border of the theme's width in its stroke colour, the high-contrast themes'), the menu as the app's
//    popups (its popup background, a 1 px stroke border, the primary font colour; the link in the link colour), the focus
//    ring in the primary font colour, and the title bar in the theme's secondary background with the primary font colour.
//    The light theme keeps the page's own colours, which were drawn to go with it (pageThemeProperties gives none).
export const PAGE_THEME_PROPERTIES = [
  '--page-button-bg', '--page-button-bg-hit', '--page-button-bg-open', '--page-button-fg', '--page-button-border', '--page-focus',
  '--page-menu-bg', '--page-menu-fg', '--page-menu-fg2', '--page-menu-link', '--page-menu-border', '--page-menu-rule',
  '--page-menu-item-hit', '--page-menu-shadow',
];

const HEX = /^#([0-9a-f]{6})$/i;
const rgbOf = (hex) => {
  const m = HEX.exec(String(hex ?? ''));
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const clamp01 = (x, fallback) => (Number.isFinite(Number(x)) ? Math.min(1, Math.max(0, Number(x))) : fallback);
export const rgbaOf = (hex, alpha = 1) => {
  const c = rgbOf(hex);
  return c ? `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${Math.round(clamp01(alpha, 1) * 1000) / 1000})` : null;
};
// a weight w of colour a over colour b, as an opaque colour
export const mixOf = (a, b, w) => {
  const [ca, cb] = [rgbOf(a), rgbOf(b)];
  if (!ca || !cb) return null;
  return `rgb(${ca.map((v, i) => Math.round(v * w + cb[i] * (1 - w))).join(', ')})`;
};
// WCAG's relative luminance of a "#rrggbb"
export const luminanceOf = (hex) => {
  const c = rgbOf(hex);
  if (!c) return 1;
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

// The app's theme as the app sends it (a JSON text or an object), or null when it can't be read
export function parsePageTheme(json) {
  let theme = json;
  try {
    if (typeof json === 'string') theme = JSON.parse(json);
  } catch {
    return null;
  }
  if (!theme || typeof theme !== 'object' || typeof theme.code !== 'string') return null;
  for (const key of ['backgroundSecondary', 'popupBackground', 'button', 'fontPrimary']) {
    if (!rgbOf(theme[key])) return null;
  }
  return theme;
}

// Is it the light theme, whose colours the page keeps as they are
export const isLightPageTheme = (theme) => !theme || theme.code === 'light';

// The page's custom properties for a theme ({ name: value }), or {} for the light theme (the page's own colours)
export function pageThemeProperties(theme) {
  if (isLightPageTheme(theme)) return {};
  const normal = clamp01(theme.buttonOpacityNormal, 0.7);
  const hit = clamp01(theme.buttonOpacityHit, 1);
  const border = Math.max(0, Number(theme.borderWidth) || 0);
  const stroke = rgbOf(theme.stroke) ? theme.stroke : theme.fontPrimary;
  const accent = rgbOf(theme.accent) ? theme.accent : theme.button;
  const dark = luminanceOf(theme.popupBackground) < 0.2;
  return {
    '--page-button-bg': rgbaOf(theme.button, normal),
    '--page-button-bg-hit': rgbaOf(theme.button, hit),
    '--page-button-bg-open': rgbaOf(accent, normal),
    '--page-button-fg': theme.fontPrimary,
    '--page-button-border': border > 0 ? `${border}px solid ${rgbaOf(stroke, normal)}` : '0',
    '--page-focus': theme.fontPrimary,
    '--page-menu-bg': theme.popupBackground,
    '--page-menu-fg': theme.fontPrimary,
    // the status and the link's text a step quieter, as the light theme's grey; the high-contrast themes keep full contrast
    '--page-menu-fg2': border > 0 ? theme.fontPrimary : mixOf(theme.fontPrimary, theme.popupBackground, 0.78),
    '--page-menu-link': rgbOf(theme.link) ? theme.link : theme.fontPrimary,
    '--page-menu-border': stroke,
    '--page-menu-rule': border > 0 ? stroke : mixOf(theme.fontPrimary, theme.popupBackground, 0.18),
    '--page-menu-item-hit': rgbaOf(theme.button, hit),
    '--page-menu-shadow': dark ? '0 8px 24px rgba(0, 0, 0, 0.45)' : '0 8px 24px rgba(0, 0, 0, 0.16)',
  };
}

// The CSS of the dialogs' title bars for a theme, put into Qt's shadow root after its own and the touch size's; "" for
// the light theme (Qt's light grey, which goes with it). Qt's bar has no colour of its own: it shows the window's
// (.qt-decorated-window, light grey, with a border of the same 4 px), and its buttons are black images, inverted to
// white on a dark bar (not the window's icon). A window without a frame (a menu, a popup, the Style's native windows of lote G) is left alone.
export function titleBarThemeCss(theme) {
  if (isLightPageTheme(theme)) return '';
  const bar = theme.backgroundSecondary;
  const border = Math.max(0, Number(theme.borderWidth) || 0);
  const stroke = rgbOf(theme.stroke) ? theme.stroke : theme.fontPrimary;
  const darkBar = luminanceOf(bar) < 0.2;
  return [
    `.qt-decorated-window.has-border { background-color: ${bar}; border-color: ${bar};${border > 0 ? ` outline: ${border}px solid ${stroke};` : ''} }`,
    `.qt-decorated-window.has-border > .title-bar .window-name { color: ${theme.fontPrimary}; }`,
    ...(darkBar ? [
      '.qt-decorated-window.has-border > .title-bar .action-button img { filter: invert(1); }',
      '.qt-decorated-window.has-border > .title-bar .action-button:hover img { filter: invert(0.55); }',
      '.qt-decorated-window.has-border > .title-bar .action-button:active img { filter: invert(0.4); }',
    ] : []),
  ].join('\n');
}

// Paints the page (its root element's custom properties) and the title bars (titleBars: what installTouchTitleBars
// returned) in a theme; html gets data-app-theme, the theme's code. Returns the theme read, or null.
export function applyPageTheme(doc, json, titleBars = null) {
  const theme = parsePageTheme(json);
  if (!theme) return null;
  const root = doc.documentElement;
  const properties = pageThemeProperties(theme);
  for (const name of PAGE_THEME_PROPERTIES) {
    if (properties[name]) root.style.setProperty(name, properties[name]);
    else root.style.removeProperty(name);
  }
  root.dataset.appTheme = theme.code;
  titleBars?.setThemeCss(titleBarThemeCss(theme));
  return theme;
}

// 7. A tap lost after a quick drag (item 7a2, the dialogs on a tablet). A finger dragged quickly over the app (to
//    move a dialog's content that scrolls, or the score) is, for Chrome, a fling of the page, even where nothing
//    can scroll (Qt's elements have touch-action: none): the browser runs the fling for a moment, and the next tap
//    in that time only stops it, without a click. Qt's own buttons in the page, as every dialog's close button
//    (a DOM click, qwasmwindownonclientarea.cpp), then did nothing: after six quick drags in Style on the iPad,
//    a tap on the close button 1.5 s later was lost (pointerdown and pointerup, no click), and the next one closed
//    it. The app doesn't use the browser's panning (Qt reads the pointer events, which this doesn't change), so the
//    page cancels a finger's moves inside Qt's screen (touchmove, not passive): no fling, and the tap gets its
//    click. A touch screen only; outside Qt's screen (the page's bar) nothing changes.
export function cancelsBrowserPan(event, container) {
  return Boolean(event?.cancelable) && Boolean(container?.contains?.(event.target));
}

export function installNoBrowserPan(win, container) {
  const onMove = (event) => {
    if (cancelsBrowserPan(event, container)) event.preventDefault();
  };
  win.addEventListener('touchmove', onMove, { passive: false, capture: true });
  return onMove;
}

// 8. Where a bar that scrolls sideways has more (item 7b, an exception the user accepted). On a narrow or a touch
//    screen the page's bar is one line that scrolls sideways (items 2f3 and 4a), as the app's own bars (the menu bar,
//    the top row, the note input bar and the status bar; WebScrollHints.qml), and nothing showed that it had more: it
//    has no scroll bar, and on a phone it was cut in the middle of a text. At each end where it has more, a chevron
//    over a fade, which scrolls the bar by most of its width; at its ends, none. The fade takes no press (CSS). A
//    press on the chevron doesn't take the keyboard focus from the app. Where the bar fits (a desktop), none.
export const BAR_HINT_WIDTH = 44;
export const BAR_HINT_FADE = 24;

export function barScrollState({ scrollWidth = 0, clientWidth = 0, scrollLeft = 0 } = {}) {
  const overflow = scrollWidth - clientWidth;
  return { left: overflow > 1 && scrollLeft > 1, right: overflow > 1 && scrollLeft < overflow - 1 };
}

// How far a chevron scrolls the bar: most of its width, less what the chevrons and the fades cover, half of it at least
export function barScrollStep(clientWidth) {
  return Math.max(clientWidth / 2, clientWidth - 2 * (BAR_HINT_WIDTH + BAR_HINT_FADE));
}

// t: the page's texts (pagetexts.js, item 7f2), for the chevrons' names; English without it
const BAR_HINT_NAMES = { scrollLeft: 'Scroll the bar left', scrollRight: 'Scroll the bar right' };

export function installBarScrollHints(win, doc, bar, t = (id) => BAR_HINT_NAMES[id]) {
  if (!bar) return null;
  const make = (side, after) => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = `bar-hint bar-hint-${side}`;
    button.hidden = true;
    const name = side === 'left' ? 'scrollLeft' : 'scrollRight';
    button.setAttribute('aria-label', t(name));
    button.dataset.label = name; // translated again once the page's texts are there (pagetexts.js, translateElements)
    button.textContent = side === 'left' ? '‹' : '›';
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      const step = barScrollStep(bar.clientWidth);
      bar.scrollBy({ left: side === 'left' ? -step : step, behavior: 'smooth' });
      console.log(`[js] page bar: moved ${side} by its button`);
    });
    after.after(button);
    return button;
  };
  const left = make('left', bar);
  const right = make('right', left);
  const update = () => {
    const state = barScrollState(bar);
    left.hidden = !state.left;
    right.hidden = !state.right;
  };
  bar.addEventListener('scroll', update, { passive: true });
  win.addEventListener('resize', update);
  // The bar's texts change (the score's name, the status) and its buttons come and go
  if (win.MutationObserver) new win.MutationObserver(update).observe(bar, { subtree: true, childList: true, characterData: true, attributes: true });
  update();
  return update;
}
