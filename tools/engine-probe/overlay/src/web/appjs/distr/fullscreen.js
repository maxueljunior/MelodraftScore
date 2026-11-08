// parity overlay: View > Full screen (F11), item 2f2.
//
// The desktop puts its main window in full screen (MainWindowBridge::toggleFullScreen) and puts it back
// the same way. On the web the window is the browser's: the app asks the page (Module.toggleFullScreen,
// appshell/internal/applicationactioncontroller.cpp), the page asks the browser (Fullscreen API), and the
// page tells the app when the browser has entered or left full screen (Module._pageFullScreenChanged),
// for the check mark in the View menu. The user can also leave through the browser (holding Esc).
//
// In full screen the page also takes keys the browser keeps for itself otherwise (Keyboard Lock API, in
// Chrome and Edge): Ctrl+T (staff text), Ctrl+N (new score), Ctrl+W (close), Ctrl+PgUp and Ctrl+PgDn
// (previous and next page), Ctrl+1 to Ctrl+9 (tuplets, and the durations in a chord symbol), and Esc.
// A locked Esc reaches the app, as on the desktop, where Esc never leaves full screen; the browser leaves
// full screen when Esc is held down (and says so when full screen starts). F11 in full screen stays the
// browser's, even locked (Chrome 156): it leaves full screen, which is what the app's F11 does there too.
// Out of full screen, F11 reaches the page, which keeps it from the browser (site/index.html).
// Tab stays unlocked: locking it would also take Alt+Tab from the system.

// The keys, by KeyboardEvent.code. A locked key comes to the page with any modifier.
export const LOCKED_KEYS = [
  'Escape', 'KeyN', 'KeyT', 'KeyW', 'PageUp', 'PageDown',
  'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9',
];

// The browser's full screen element, with the prefixed names of older Safari (iPad).
const fullScreenElement = (doc) => doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;

// doc: the page's document. keyboard: navigator.keyboard (missing outside a secure page, and outside
// Chrome and Edge). onChange(fullScreen): after the browser entered or left full screen.
export function installFullScreen({ doc = globalThis.document, keyboard = globalThis.navigator?.keyboard, onChange = () => {}, log = console } = {}) {
  const element = doc.documentElement;
  const request = element.requestFullscreen ?? element.webkitRequestFullscreen;
  const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
  const isFullScreen = () => Boolean(fullScreenElement(doc));
  let locked = false;

  const unlock = () => {
    if (!locked) return;
    locked = false;
    try {
      keyboard?.unlock?.();
    } catch (e) {
      // nothing to release
    }
  };

  function enter() {
    if (!request) {
      log.warn?.('[js] full screen: this browser has none for a page');
      return Promise.resolve(false);
    }
    // The lock first: the browser allows full screen during a key press or a click, and full screen uses
    // that up. The lock itself takes effect only once the page is in full screen.
    try {
      const pending = keyboard?.lock?.(LOCKED_KEYS);
      if (pending) {
        locked = true;
        pending.catch?.((e) => {
          locked = false;
          log.warn?.(`[js] full screen: keys not locked: ${e?.name ?? e}`);
        });
      }
    } catch (e) {
      locked = false;
      log.warn?.(`[js] full screen: keys not locked: ${e?.name ?? e}`);
    }
    let result;
    try {
      result = request.call(element, { navigationUI: 'hide' });
    } catch (e) {
      result = Promise.reject(e);
    }
    return Promise.resolve(result).then(() => true, (e) => {
      unlock();
      log.warn?.(`[js] full screen refused: ${e?.name ?? e}`);
      return false;
    });
  }

  function leave() {
    if (!exit) return Promise.resolve(false);
    let result;
    try {
      result = exit.call(doc);
    } catch (e) {
      result = Promise.reject(e);
    }
    return Promise.resolve(result).then(() => true, () => false);
  }

  const toggle = () => (isFullScreen() ? leave() : enter());

  const changed = () => {
    const fullScreen = isFullScreen();
    if (!fullScreen) unlock();
    onChange(fullScreen);
  };
  // Chrome sends both events; older Safari only the prefixed one
  doc.addEventListener(element.requestFullscreen || !element.webkitRequestFullscreen ? 'fullscreenchange' : 'webkitfullscreenchange', changed);

  return { toggle, enter, leave, isFullScreen, get locked() { return locked; } };
}
