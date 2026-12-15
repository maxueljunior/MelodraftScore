// Item L10q4: the dialog that sets an action's keyboard shortcut (the desktop's StandardEditShortcutDialog.qml, with
// EditShortcutDialogContent and EditShortcutModel): "Define keyboard shortcut", the old shortcut, the key pressed as the
// new one, what else has it ("This shortcut is already assigned to: …"), Clear, Cancel and Save, and the question
// "Reassign shortcut" when the key is another action's. Home > Plugins' "Edit shortcut" opens it for a plugin's action
// (item L10r: Preferences > Shortcuts, for every action). Downloaded with it. Item L10r: a key the browser keeps, typed with
// Alt (Ctrl+Alt+N, item L12), is kept as Qt writes it (Ctrl+N), and shown with the Alt in a tab.
import './shortcutDialog.css';
import { viaAlt, shownShortcut } from './browserKeys';
import { ask, button, makeDialog } from './dialog';
import { t } from './i18n';
import { word } from './plugins';

/** An action whose shortcut is set: its title (as the shortcuts list names it) and its shortcut ("" for none) */
export interface ShortcutTarget {
  code: string;
  title: string;
  sequence: string;
}
/** The action that has a key sequence already, if any */
export type ShortcutOwner = (sequence: string, except: string) => { code: string; title: string } | null;
/** The new shortcut ("" cleared), and the action it was taken from (Reassign shortcut, OK) */
export interface ShortcutChange {
  code: string;
  sequence: string;
  from: { code: string; title: string } | null;
}

/** Qt's names of the keys (QKeySequence::toString) the browser names otherwise */
const QT_KEYS: Record<string, string> = {
  ArrowRight: 'Right',
  ArrowLeft: 'Left',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  PageUp: 'PgUp',
  PageDown: 'PgDown',
  Delete: 'Del',
  Insert: 'Ins',
  Escape: 'Esc',
  Enter: 'Return',
  Backspace: 'Backspace',
  Home: 'Home',
  End: 'End',
  Tab: 'Tab',
  Pause: 'Pause',
  PrintScreen: 'Print',
};
/** The keys that keep Shift (EditShortcutModel::isShiftAllowed): the letters, and these */
const SHIFT_KEYS = new Set(['Up', 'Down', 'Left', 'Right', 'Ins', 'Del', 'Home', 'End', 'PgUp', 'PgDown', 'Space', 'Esc']);

/** EditShortcutModel::inputKey: the key pressed with its modifiers, as Qt writes it ("Ctrl+Alt+K"); "" for a key it
 *  ignores (needIgnoreKey: a modifier alone, Caps Lock, Num Lock, Scroll Lock, an unknown key). Shift stays only with a
 *  letter and the keys of isShiftAllowed. */
export function sequenceOf(event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): string {
  if (['Shift', 'Control', 'Meta', 'Alt', 'AltGraph', 'CapsLock', 'NumLock', 'ScrollLock', 'Unidentified', 'Dead', 'OS'].includes(event.key)) return '';
  let key: string;
  const letter = /^Key([A-Z])$/.exec(event.code);
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(event.code);
  if (letter) key = letter[1];
  else if (digit) key = digit[1];
  else if (/^F\d{1,2}$/.test(event.key)) key = event.key;
  else if (event.key === ' ') key = 'Space';
  else if (QT_KEYS[event.key]) key = QT_KEYS[event.key];
  else if ([...event.key].length === 1) key = event.key.toUpperCase();
  else return '';
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey && (letter || /^F\d{1,2}$/.test(key) || SHIFT_KEYS.has(key))) parts.push('Shift');
  parts.push(key);
  return viaAlt(parts.join('+'), () => false);
}

/** Opens the dialog for `targets[0]`, or, for a plugin with more than one action, for the action chosen in its list
 *  (on the desktop, Preferences > Shortcuts lists each of them). Gives the change to make, or null (Cancel, Esc, the
 *  same shortcut, the reassign question cancelled). */
export function editShortcut(targets: ShortcutTarget[], owner: ShortcutOwner, opener: HTMLElement | null): Promise<ShortcutChange | null> {
  return new Promise((resolve) => {
    const dialog = makeDialog('sc-dlg', word('enterSequence'));
    dialog.el.classList.add('sc-dlg');
    const head = document.createElement('p');
    head.className = 'sc-head';
    head.textContent = word('defineShortcut');
    const info = document.createElement('p');
    info.className = 'sc-info';
    info.setAttribute('role', 'status');
    const fields = document.createElement('div');
    fields.className = 'sc-fields';
    const label = (text: string, id: string) => {
      const l = document.createElement('label');
      l.textContent = text;
      l.htmlFor = id;
      return l;
    };
    let target = targets[0];
    if (targets.length > 1) {
      const choice = document.createElement('select');
      choice.id = 'sc-action';
      for (const [i, one] of targets.entries()) {
        const option = document.createElement('option');
        option.value = String(i);
        option.textContent = one.title;
        choice.append(option);
      }
      choice.addEventListener('change', () => {
        target = targets[Number(choice.value)];
        reset();
      });
      fields.append(label(t('scAction'), choice.id), choice);
    }
    const oldField = document.createElement('input');
    oldField.id = 'sc-old';
    oldField.disabled = true;
    const newField = document.createElement('input');
    newField.id = 'sc-new';
    newField.className = 'sc-new';
    newField.readOnly = true;
    newField.placeholder = t('scTypeToSet');
    fields.append(label(t('scOld'), oldField.id), oldField, label(t('scNew'), newField.id), newField);
    dialog.body.append(head, info, fields);

    let newSequence = '';
    let cleared = false;
    let conflict: { code: string; title: string } | null = null;
    const showInfo = () => {
      info.replaceChildren();
      if (!conflict) return;
      // ("This shortcut is already assigned to: <b>%1</b>")
      const [before, after] = t('scAssignedTo', '\u0000').replace(/<\/?b>/g, '').split('\u0000');
      const b = document.createElement('b');
      b.textContent = conflict.title;
      info.append(before, b, after ?? '');
    };
    const reset = () => {
      newSequence = '';
      cleared = false;
      conflict = null;
      oldField.value = shownShortcut(target.sequence) ?? '';
      newField.value = '';
      showInfo();
    };
    reset();
    newField.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' || event.key === 'Tab') return;
      event.preventDefault();
      event.stopPropagation();
      const sequence = sequenceOf(event);
      if (!sequence || sequence === newSequence) return;
      newSequence = sequence;
      conflict = owner(sequence, target.code);
      newField.value = shownShortcut(sequence) ?? sequence;
      showInfo();
    });

    let result: ShortcutChange | null = null;
    const clear = button(t('clear'), 'btn dlg-left');
    clear.addEventListener('click', () => {
      newSequence = '';
      conflict = null;
      cleared = true;
      newField.value = '';
      // (the old shortcut hidden, as the desktop's dialog does after Clear)
      oldField.value = '';
      showInfo();
      newField.focus();
    });
    const save = button(t('save'), 'btn primary');
    save.addEventListener('click', async () => {
      // EditShortcutModel::trySave: nothing to do for the same shortcut, or one cleared that had none; Save with no key
      // pressed clears it
      const origin = target.sequence;
      if ((origin === '' && cleared) || origin === newSequence) {
        dialog.el.close();
        return;
      }
      if (conflict) {
        const text = `${t('scAssignedTo', conflict.title)}\n\n${t('scSureAssign', target.title)}`.replace(/<\/?b>/g, '');
        const answer = await ask(word('reassign'), text, [
          { label: t('cancel'), value: 'cancel' },
          { label: t('ok'), value: 'ok', primary: true },
        ]);
        if (answer !== 'ok') {
          dialog.el.close();
          return;
        }
      }
      result = { code: target.code, sequence: newSequence, from: conflict };
      dialog.el.close();
    });
    dialog.foot.append(clear, dialog.cancel, save);
    dialog.el.addEventListener('close', () => {
      dialog.el.remove();
      if (opener?.isConnected) opener.focus();
      resolve(result);
    });
    document.body.append(dialog.el);
    dialog.el.showModal();
    newField.focus();
  });
}
