// After "Good" (items L39 and L39b of docs/LEVE.md; rate() in convertFile.ts): the slip that asked turns into the ask for
// support, in its place at the end of the line of questions (item L33). It never takes the keyboard, and waits, unseen, while there is another notice or notes are being written (convertFile.css). "Not now", the
// cross or Esc keep it away for 90 days. Pressing the other button keeps nothing, as the cookie page says: it is only not
// asked again in this visit.
import { button } from './dialog';
import { t } from './i18n';
import { notNow, putOff, whole } from './support';

let went = false;
const DOUBLE_CLICK_MS = 500;

/** Turns `panel` into the ask; false when it is not to be asked. `close` takes the panel away, and `open` opens the page. */
export function askSupport(panel: HTMLElement, close: () => void, open: () => void): boolean {
  if (went || putOff()) return false;
  const later = (): void => {
    notNow();
    close();
  };
  const head = document.createElement('div');
  head.className = 'cv-rate-head';
  const h = document.createElement('h2');
  h.id = 'cv-rate-title';
  h.textContent = t('supportThanks');
  const cross = document.createElement('button');
  Object.assign(cross, { type: 'button', className: 'b ic', title: t('close') });
  cross.setAttribute('aria-label', t('close'));
  cross.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close" /></svg>';
  head.append(h, cross);
  const p = document.createElement('p');
  p.innerHTML = whole(t('supportAsk'));
  const row = document.createElement('div');
  row.className = 'cv-rate-row';
  const [go, no] = [button(t('supportGo'), 'btn primary'), button(t('notNow'), 'btn')];
  row.append(go, no);
  const said = document.createElement('span');
  said.className = 'vh';
  said.setAttribute('role', 'status');
  panel.replaceChildren(head, p, row, said);
  panel.classList.add('cv-support');

  // (its buttons lie where "Good" and "Bad" were: the second click of a double one is not an answer)
  const since = performance.now();
  const press = (el: HTMLElement, run: () => void) => el.addEventListener('click', () => performance.now() - since > DOUBLE_CLICK_MS && run());
  press(cross, later);
  press(no, later);
  press(go, () => {
    went = true;
    close();
    open();
  });

  // Said once to a screen reader, when it is first there to be seen
  const seen = new ResizeObserver(() => {
    if (!panel.offsetHeight) return;
    seen.disconnect();
    setTimeout(() => (said.textContent = `${t('supportThanks')} ${t('supportAsk')}`), 100);
    setTimeout(() => said.replaceChildren(), 8000);
  });
  seen.observe(panel);
  return true;
}
