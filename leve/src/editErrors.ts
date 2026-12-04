// The edits' errors (item L3f4): what NotationInteraction::checkAndShowError shows when an edit could not be done
// (MScoreErrorsController::checkAndShowMScoreError). The engine gives the error's name (MScore::errorToString) after
// the edits that look for one (the Braille panel's keys and the actions); the page shows it in the desktop's
// info dialog: the error's title and message (errorData.ts, downloaded with the first error), "Don't show this message
// again" and OK. The errors checked there are kept in this browser (NotationConfiguration::needToShowMScoreError).
import { button, makeDialog } from './dialog';
import { lang } from './i18n';

/** ui/dialogs/needToShowMScoreError/<name>: the errors not to show again, which "Reset preferences" forgets. */
export const ERRORS_STORE = 'leve.prefs.mscoreErrors';

function hiddenErrors(): string[] {
  try {
    const kept = JSON.parse(localStorage.getItem(ERRORS_STORE) ?? '[]') as unknown;
    return Array.isArray(kept) ? kept.filter((name): name is string => typeof name === 'string' && /^\w+$/.test(name)) : [];
  } catch {
    return [];
  }
}

function hideError(name: string): void {
  try {
    const hidden = new Set(hiddenErrors());
    hidden.add(name);
    localStorage.setItem(ERRORS_STORE, JSON.stringify([...hidden]));
  } catch {
    // no storage here: shown again next time
  }
}

/** The error of the dialog open (m_currentDialogError), '' when none. */
let dialogOpen = '';

/** What the engine needs before the edits (leve_braille_keys): the dialog open ("-" for none) and the errors not to
 *  show again, by their names. */
export function errorsState(): string {
  return [dialogOpen || '-', ...hiddenErrors()].join(' ');
}

/** Item L9f: an error an action shows in a dialog of its own (the desktop's interactive()->error: its title, its message
 *  and OK, without "Don't show this message again"), by the English title the engine gives ("Cannot create tuplet"). */
export function showActionError(title: string): void {
  if (!title) return;
  void import('./errorData').then(({ ACTION_ERRORS, DIALOG_TEXTS }) => {
    const texts = ACTION_ERRORS[title];
    if (!texts) return;
    const dialog = makeDialog('error-dlg', texts.title[lang]);
    dialog.el.setAttribute('role', 'alertdialog');
    const p = document.createElement('p');
    p.className = 'dlg-text';
    p.id = 'error-dlg-action';
    p.textContent = texts.message[lang];
    dialog.body.append(p);
    dialog.el.setAttribute('aria-describedby', p.id);
    const ok = button(DIALOG_TEXTS.ok[lang], 'btn primary');
    ok.addEventListener('click', () => dialog.el.close());
    dialog.foot.append(ok);
    dialog.el.addEventListener('close', () => dialog.el.remove());
    document.body.append(dialog.el);
    dialog.el.showModal();
    ok.focus();
  });
}

/** Shows the errors the engine gave (in order, each over the one before, as the desktop opens each dialog without
 *  waiting for the one before); the dialog open is the last, and none once one is closed, as there. */
export function showErrors(names: string[]): void {
  if (!names.length) return;
  dialogOpen = names[names.length - 1];
  void import('./errorData').then(({ ERROR_TEXTS, DIALOG_TEXTS }) => {
    for (const name of names) {
      const texts = ERROR_TEXTS[name];
      if (!texts) continue;
      const dialog = makeDialog('error-dlg', texts.title[lang]);
      dialog.el.setAttribute('role', 'alertdialog');
      if (texts.message) {
        const p = document.createElement('p');
        p.className = 'dlg-text';
        p.id = `error-dlg-${name}`;
        p.textContent = texts.message[lang];
        dialog.body.append(p);
        dialog.el.setAttribute('aria-describedby', p.id);
      }
      const check = document.createElement('label');
      check.className = 'dlg-check';
      const box = document.createElement('input');
      box.type = 'checkbox';
      const caption = document.createElement('span');
      caption.textContent = DIALOG_TEXTS.dontShowAgain[lang];
      check.append(box, caption);
      dialog.body.append(check);
      const ok = button(DIALOG_TEXTS.ok[lang], 'btn primary');
      ok.addEventListener('click', () => dialog.el.close());
      dialog.foot.append(ok);
      // OK, Esc and the close cross all close it; the box is read as it is then (the desktop's onResolve)
      dialog.el.addEventListener('close', () => {
        if (box.checked) hideError(name);
        dialogOpen = '';
        dialog.el.remove();
      });
      document.body.append(dialog.el);
      dialog.el.showModal();
      ok.focus();
    }
  });
}
