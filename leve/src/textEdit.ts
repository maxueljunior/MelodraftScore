/**
 * Item L10c: the keyboard of the text edited. The desktop's view gives the text the keys its editing takes
 * (NotationViewInputController's ShortcutOverride with TextBase::isEditAllowed, then keyPressEvent: editElement) and an
 * input method's text (inputMethodEvent: NotationInteraction::editText); the other keys are the shortcuts. Here a box to
 * type in (scoreView.ts's textInput, laid at the cursor, so that an input method's window and a phone's keyboard come up
 * there) has the focus while a text is edited, and sends the engine "text-key" ("<Qt key> <modifiers> <text>"),
 * "text-input" (the text an input method, a phone's keyboard or its suggestions give) and "text-preedit" (what an input
 * method shows while composing, as a dead key's accent). The keys the text does not take go on to the page's shortcuts.
 */

/** Qt's key codes (Qt::Key) of the browser's named keys. */
const QT_KEYS: Record<string, number> = {
  Escape: 0x01000000,
  Tab: 0x01000001,
  Backspace: 0x01000003,
  Enter: 0x01000004,
  Insert: 0x01000006,
  Delete: 0x01000007,
  Home: 0x01000010,
  End: 0x01000011,
  ArrowLeft: 0x01000012,
  ArrowUp: 0x01000013,
  ArrowRight: 0x01000014,
  ArrowDown: 0x01000015,
  PageUp: 0x01000016,
  PageDown: 0x01000017,
  Shift: 0x01000020,
};
const KEY_ENTER = 0x01000005;
const KEY_SPACE = 0x20;
/** What Option+Space types on a Mac */
const NO_BREAK_SPACE = '\u00a0';
const KEY_MINUS = 0x2d;
const KEY_UNDERSCORE = 0x5f;
const KEY_COLON = 0x3a;
const KEY_SEMICOLON = 0x3b;
const KEY_A = 0x41;
const KEY_Z = 0x5a;
const KEY_0 = 0x30;
const KEY_9 = 0x39;

/** Qt's modifiers as the engine takes them: 1 Shift, 2 Ctrl (Cmd on a Mac), 4 Alt, 8 the number pad */
export function modifiersOf(event: KeyboardEvent): number {
  return (
    (event.shiftKey ? 1 : 0) |
    (event.ctrlKey || event.metaKey ? 2 : 0) |
    (event.altKey ? 4 : 0) |
    (event.location === KeyboardEvent.DOM_KEY_LOCATION_NUMPAD ? 8 : 0)
  );
}

/** The key's Qt code (QKeyEvent::key): a named key's, a letter's or a digit's by the key pressed (Qt names Ctrl+A by its
 *  letter whatever it types), else the character's (upper case); 0 for none. */
export function qtKeyOf(event: KeyboardEvent): number {
  if (event.key === 'Enter') return event.code === 'NumpadEnter' ? KEY_ENTER : QT_KEYS.Enter;
  if (event.key === ' ') return KEY_SPACE;
  if (QT_KEYS[event.key] !== undefined) return QT_KEYS[event.key];
  const letter = /^Key([A-Z])$/.exec(event.code);
  if (letter && (event.ctrlKey || event.metaKey)) return letter[1].charCodeAt(0);
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(event.code);
  if (digit && (event.ctrlKey || event.metaKey)) return KEY_0 + Number(digit[1]);
  return [...event.key].length === 1 ? event.key.toUpperCase().codePointAt(0)! : 0;
}

/** The text the key types (QKeyEvent::text): its character, none with Ctrl (but Ctrl+Alt, AltGr on Windows) */
export function typedOf(event: KeyboardEvent): string {
  if (event.key === ' ') return ' ';
  if ([...event.key].length !== 1) return '';
  if ((event.ctrlKey || event.metaKey) && !event.altKey) return '';
  return event.key;
}

/** Item L10f: the texts whose keys move to the next one (Harmony and FiguredBass; item L10c3: 'near', Fingering and
 *  Sticking, which go to the next note's or rest's; item L10e: 'lyrics', Lyrics) */
export type MovingText = 'harmony' | 'figuredBass' | 'near' | 'lyrics' | null;

/** TextBase::isEditAllowed: whether the text edited takes the key (`key` Qt's, `mods` as modifiersOf, `typed` its text);
 *  item L10f: Harmony's and FiguredBass's too: Space (but Ctrl+Space, a space in the text), Ctrl+Left and Right and, in a
 *  chord symbol, ";" and ":" move to the next one, by their shortcuts; item L10c3: Fingering's and Sticking's Space. (Their
 *  Left at the first column and Right at the last go to the engine as the text's keys, which moves there: the page's
 *  idea of where the cursor is may be a key late.) Item L10e: Lyrics::isEditAllowed, whose "_", "-", Enter, Up and Down
 *  (without a modifier, with Shift or on the number pad) are the lyrics' shortcuts (add-melisma, next-syllable,
 *  add-lyric-verse, next- and prev-lyric-verse); its Left and Backspace at the first column and Right at the last, the
 *  engine's, as a fingering's. Item L10e2: until the engine's answer says what the text is (`moving` null), these keys go
 *  as the text's keys too, and the engine gives the ones its text does not take to their shortcuts (textKeyShortcut). */
export function isEditAllowed(key: number, mods: number, typed: string, moving: MovingText = null): boolean {
  if (moving) {
    if (key === KEY_SPACE && mods !== 2) return false;
    if (moving === 'lyrics' && (mods === 0 || mods === 1 || mods === 8)) {
      if ([KEY_UNDERSCORE, KEY_MINUS, KEY_ENTER, QT_KEYS.Enter, QT_KEYS.ArrowUp, QT_KEYS.ArrowDown].includes(key)) return false;
    }
    const arrowsToEngine = moving === 'near' || moving === 'lyrics';
    if (!arrowsToEngine && (key === QT_KEYS.ArrowLeft || key === QT_KEYS.ArrowRight) && (mods & 2) !== 0) return false;
    if (moving === 'harmony' && (key === KEY_SEMICOLON || key === KEY_COLON)) return false;
  }
  if (key === QT_KEYS.Shift || key === QT_KEYS.Escape || key === QT_KEYS.Tab) return false;
  const ctrl = (mods & 2) !== 0;
  const shift = (mods & 1) !== 0;
  const alt = (mods & 4) !== 0;
  // Hex
  if (mods === (2 | 1 | 8) && key >= KEY_0 && key <= KEY_9) return true;
  if (mods === (2 | 1) && key >= KEY_A && key <= 0x46) return true;
  switch (key) {
    case KEY_ENTER:
    case QT_KEYS.Enter:
    case QT_KEYS.Delete:
    case QT_KEYS.Backspace:
    case QT_KEYS.ArrowLeft:
    case QT_KEYS.ArrowRight:
    case QT_KEYS.ArrowUp:
    case QT_KEYS.ArrowDown:
    case QT_KEYS.Home:
    case QT_KEYS.End:
    case KEY_SPACE:
    case KEY_MINUS:
    case KEY_UNDERSCORE:
      return true;
    case KEY_A:
      if (ctrl && !shift) return true;
      break;
    default:
      if ('BCIUVXYZ'.includes(String.fromCharCode(key)) && ctrl && !shift) return false;
  }
  // Insert special characters: U, B, #, ~, ', ·, 3, H, Space, F, M, N, P, S, R, Z
  if (ctrl && shift && [0x55, 0x42, 0x23, 0x7e, 0x27, 0xb7, 0x33, 0x48, KEY_SPACE, 0x46, 0x4d, 0x4e, 0x50, 0x53, 0x52, KEY_Z].includes(key)) {
    return true;
  }
  if (ctrl && alt) {
    if (key === KEY_MINUS) return true;
    // (Windows: AltGr is Ctrl+Alt, and types characters)
    if (typed && (key < KEY_A || key > KEY_Z) && (key < KEY_0 || key > KEY_9)) return true;
  }
  return !ctrl && typed !== '';
}

export interface TextEditHost {
  /** The box typed in */
  input: HTMLTextAreaElement;
  /** An action of the text edited, in turn with the others (main.ts's noteAction) */
  send(code: string, args: string): void;
  /** Item L10f: the kind of the text edited, when its keys move to the next one */
  moving(): MovingText;
  /** Item L10f: to the next text, by a phone keyboard's space (next-word); item L10e: `code` a lyric's other key that a
   *  phone keyboard types (next-syllable, add-melisma, add-lyric-verse) */
  next(code?: string): void;
  /** Esc: the editing ends (action://notation/cancel) */
  cancel(): void;
}

/** The box typed in sends the text edited its keys, an input method's text and a phone keyboard's. Item L58: `space`, as
 *  Ctrl+Space, puts a space in the text without moving to the next one. */
export function setupTextEdit(host: TextEditHost): { space(): void } {
  const { input } = host;
  input.setAttribute('aria-hidden', 'true');
  input.tabIndex = -1;
  input.autocapitalize = 'off';
  input.spellcheck = false;
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('autocorrect', 'off');
  input.hidden = true;
  let composing = false;
  const key = (qt: number, mods = 0, typed = '') => host.send('text-key', `${qt} ${mods} ${typed}`);

  input.addEventListener('keydown', (event) => {
    if (event.isComposing || composing || event.keyCode === 229 || event.key === 'Dead' || event.key === 'Process') return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      host.cancel();
      return;
    }
    // (Tab is a shortcut, not the browser's move of the focus)
    if (event.key === 'Tab') event.preventDefault();
    // Item L58: a Mac's Option+Space is MuseScore's Ctrl+Space (TextEditingControlModifier is Alt there): a space in the
    // text that does not move to the next one, whether the keyboard gives it as a no-break space or as a plain one
    if (event.code === 'Space' && [' ', NO_BREAK_SPACE].includes(event.key) && event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      key(KEY_SPACE, 2, ' ');
      return;
    }
    const qt = qtKeyOf(event);
    const mods = modifiersOf(event);
    const typed = event.key === 'Enter' ? '\r' : typedOf(event);
    if (!qt || !isEditAllowed(qt, mods, typed, host.moving())) return;
    event.preventDefault();
    event.stopPropagation();
    key(qt, mods, typed);
  });

  // What a phone's keyboard gives without a key (its suggestions, a text it corrects) and its keys that come so
  input.addEventListener('beforeinput', (event) => {
    if (event.isComposing || composing) return;
    switch (event.inputType) {
      case 'insertText':
      case 'insertReplacementText': {
        event.preventDefault();
        if (!event.data) break;
        // (item L10f: a phone keyboard's space, alone or after the word it suggests, moves as the key does; item L10e: and
        // a lyric's "-" and "_")
        const moving = host.moving();
        const last = event.data.slice(-1);
        const move = !moving ? '' : last === ' ' ? 'next-word' : moving !== 'lyrics' ? '' : last === '-' ? 'next-syllable' : last === '_' ? 'add-melisma' : '';
        if (move) {
          const word = move === 'next-word' ? event.data.trimEnd() : event.data.slice(0, -1);
          if (word) host.send('text-input', word);
          host.next(move);
        } else host.send('text-input', event.data);
        break;
      }
      case 'deleteContentBackward':
        event.preventDefault();
        key(QT_KEYS.Backspace);
        break;
      case 'deleteContentForward':
        event.preventDefault();
        key(QT_KEYS.Delete);
        break;
      case 'insertLineBreak':
      case 'insertParagraph':
        event.preventDefault();
        // (item L10e: a lyric's Enter is a new verse, add-lyric-verse)
        if (host.moving() === 'lyrics') host.next('add-lyric-verse');
        else key(QT_KEYS.Enter, 0, '\r');
        break;
      default:
        break;
    }
  });

  // An input method (a dead key's accent, Japanese, Chinese): what it shows while composing, then its text
  input.addEventListener('compositionstart', () => {
    composing = true;
  });
  input.addEventListener('compositionupdate', (event) => host.send('text-preedit', event.data));
  input.addEventListener('compositionend', (event) => {
    composing = false;
    host.send('text-input', event.data);
    input.value = '';
  });
  input.addEventListener('input', () => {
    if (!composing) input.value = '';
  });
  return {
    space: () => {
      // (what an input method is composing goes in first: leaving the box ends it)
      if (composing) {
        input.blur();
        input.focus({ preventScroll: true });
      }
      key(KEY_SPACE, 2, ' ');
    },
  };
}

/** The box typed in follows the text edited: focused while one is (a phone's keyboard up), let go when none is. */
export function followTextEdit(input: HTMLTextAreaElement, editing: boolean): void {
  if (editing && document.activeElement !== input && !input.hidden) input.focus({ preventScroll: true });
  else if (!editing && document.activeElement === input) input.blur();
}

/** Before an action that may start a text's editing, in the user's gesture: the box focused now, as a phone opens its
 *  keyboard only for a focus in a gesture (the editing that does not start lets it go). */
export function primeTextEdit(input: HTMLTextAreaElement): void {
  input.hidden = false;
  input.focus({ preventScroll: true });
}
