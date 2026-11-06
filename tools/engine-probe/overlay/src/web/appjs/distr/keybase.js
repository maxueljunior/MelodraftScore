// parity overlay: which character a key gives without Shift, for shortcuts such as Shift+- (add-melisma),
// Shift+, and Shift+. (crescendo and diminuendo) and Shift+; (previous beat of a chord symbol), item 5c.
// The browser says only what the key typed ("_" for Shift+-), and Qt for WebAssembly makes Shift+_ out of
// it, which matches no shortcut. Qt on the desktop also tries the key without Shift (QKeyMapper::possibleKeys),
// so it finds Shift+-. The app (appshell/internal/shiftedkeyshortcuts.cpp) calls window.parityKeyBase() to
// learn the unshifted character of the last key pressed: from the keyboard's layout, where the browser can
// tell it (navigator.keyboard.getLayoutMap(), in Chrome and Edge), or else from a US keyboard.

// The unshifted character of each key on a US keyboard, by KeyboardEvent.code.
export const US_BASE = {
  Backquote: '`', Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4', Digit5: '5', Digit6: '6',
  Digit7: '7', Digit8: '8', Digit9: '9', Digit0: '0', Minus: '-', Equal: '=', BracketLeft: '[',
  BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  IntlBackslash: '\\',
};

// The character of the key with this code and no modifier: from the layout when it has one, or the US one.
export function baseCharFor(code, layoutMap) {
  let fromLayout;
  try {
    fromLayout = layoutMap && typeof layoutMap.get === 'function' ? layoutMap.get(code) : undefined;
  } catch (e) {
    fromLayout = undefined;
  }
  if (typeof fromLayout === 'string' && fromLayout.length === 1) return fromLayout;
  return US_BASE[code] ?? '';
}

// Follows the keys pressed on target (in the capture phase, so before the app sees them) and sets
// target.parityKeyBase. The layout map is read again on each key, so a layout switched meanwhile is
// picked up from the next key on.
export function installKeyBase(target, keyboard) {
  let layoutMap = null;
  let lastCode = '';
  const refresh = () => {
    try {
      const pending = keyboard && typeof keyboard.getLayoutMap === 'function' ? keyboard.getLayoutMap() : null;
      if (pending && typeof pending.then === 'function') pending.then((map) => { layoutMap = map; }, () => {});
    } catch (e) {
      // Not allowed here (an iframe, an insecure page): the US keyboard is used.
    }
  };
  refresh();
  target.addEventListener('keydown', (event) => {
    lastCode = event.code ?? '';
    refresh();
  }, true);
  target.parityKeyBase = () => baseCharFor(lastCode, layoutMap);
  return target.parityKeyBase;
}
