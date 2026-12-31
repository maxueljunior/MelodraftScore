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

/** A window's details (IInteractive::Text::detailedText, item L4o2), as the desktop's StandardDialog and
 *  ErrorDetailsView: hidden at first, shown and hidden again by the toggle, the details' lines in a box that scrolls,
 *  and Copy, which puts them in the clipboard and says so. */
function addDetails(dialog: ReturnType<typeof makeDialog>, details: string): void {
  const region = document.createElement('div');
  region.className = 'dlg-details';
  region.id = 'ask-dlg-details';
  region.hidden = true;
  const lines = document.createElement('ul');
  lines.className = 'dlg-lines';
  for (const line of details.split('\n')) {
    const li = document.createElement('li');
    li.textContent = line;
    lines.append(li);
  }
  const row = document.createElement('div');
  row.className = 'dlg-copy';
  const copy = button(t('copyDetails'), 'btn');
  const copied = document.createElement('span');
  copied.className = 'dlg-copied';
  copied.setAttribute('role', 'status');
  copy.addEventListener('click', () => {
    copied.replaceChildren();
    navigator.clipboard?.writeText(details).then(
      () => {
        copied.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-check"/></svg>';
        copied.append(t('detailsCopied'));
      },
      () => {},
    );
  });
  row.append(copy, copied);
  region.append(lines, row);
  dialog.body.append(region);

  const toggle = button('', 'btn dlg-left dlg-toggle');
  toggle.setAttribute('aria-controls', region.id);
  const show = (open: boolean) => {
    region.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-chev"/></svg>';
    toggle.append(t(open ? 'hideDetails' : 'showDetails'));
    if (!open) copied.replaceChildren();
  };
  show(false);
  toggle.addEventListener('click', () => show(region.hidden === true));
  dialog.foot.prepend(toggle);
}

/** A question in the app's style (the desktop's IInteractive::question and warning): its title, a line of text, and
 *  its buttons, from left to right; the one marked `primary` has the focus. With `details`, the window's details,
 *  behind Show details (item L4o2); `more`, something else that can be done and does not answer it, under the text (item
 *  L43b). Gives the button chosen, or null for Esc and the close cross. Opened over any dialog already open. */
export function ask<T extends string>(
  title: string,
  text: string,
  buttons: { label: string; value: T; primary?: boolean }[],
  details?: string,
  more?: HTMLElement,
): Promise<T | null> {
  return new Promise((resolve) => {
    const dialog = makeDialog('ask-dlg', title);
    if (text) {
      const p = document.createElement('p');
      p.className = 'dlg-text';
      p.textContent = text;
      dialog.body.append(p);
    }
    if (details) addDetails(dialog, details);
    if (more) dialog.body.append(more);
    if (!text && !details && !more) dialog.body.remove();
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
