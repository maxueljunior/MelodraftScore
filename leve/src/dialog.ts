// The app's modal dialogs (the save and export dialogs in saving.ts, the mixer's question in mixer.ts), in style.css's
// .dlg style.
import { t } from './i18n';

export function button(text: string, className: string, type: 'button' | 'submit' = 'button'): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = type;
  b.className = className;
  b.textContent = text;
  return b;
}

/** A modal dialog in the app's style: its title, a close cross, a body and a row of buttons. Esc and the cross close
 *  it; the browser keeps the keyboard inside while it is open. */
export function makeDialog(id: string, title: string) {
  const el = document.createElement('dialog');
  el.className = 'dlg';
  el.id = id;
  el.setAttribute('aria-labelledby', `${id}-title`);
  const head = document.createElement('header');
  head.className = 'dlg-head';
  const h = document.createElement('h2');
  h.id = `${id}-title`;
  h.textContent = title;
  const close = button('', 'b ic');
  close.setAttribute('aria-label', t('close'));
  close.title = t('close');
  close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close"/></svg>';
  close.addEventListener('click', () => el.close());
  head.append(h, close);
  const body = document.createElement('div');
  body.className = 'dlg-body';
  const foot = document.createElement('footer');
  foot.className = 'dlg-foot';
  const cancel = button(t('cancel'), 'btn');
  cancel.addEventListener('click', () => el.close());
  el.append(head, body, foot);
  return { el, body, foot, cancel };
}

/** A question in the app's style (the desktop's IInteractive::question and warning): its title, a line of text, and
 *  its buttons, from left to right; the one marked `primary` has the focus. Gives the button chosen, or null for Esc
 *  and the close cross. Opened over any dialog already open. */
export function ask<T extends string>(title: string, text: string, buttons: { label: string; value: T; primary?: boolean }[]): Promise<T | null> {
  return new Promise((resolve) => {
    const dialog = makeDialog('ask-dlg', title);
    if (text) {
      const p = document.createElement('p');
      p.className = 'dlg-text';
      p.textContent = text;
      dialog.body.append(p);
    } else {
      dialog.body.remove();
    }
    let chosen: T | null = null;
    let focus: HTMLButtonElement | null = null;
    for (const { label, value, primary } of buttons) {
      const b = button(label, primary ? 'btn primary' : 'btn');
      b.addEventListener('click', () => {
        chosen = value;
        dialog.el.close();
      });
      if (primary) focus = b;
      dialog.foot.append(b);
    }
    dialog.el.addEventListener('close', () => {
      dialog.el.remove();
      resolve(chosen);
    });
    document.body.append(dialog.el);
    dialog.el.showModal();
    (focus ?? dialog.foot.querySelector('button'))?.focus();
  });
}
