// The invitation to the Vitrine after an export (docs/VITRINE.md, drawing approved on 2026-12-31): a slip at the end of the
// line of notices (item L33). It never takes the keyboard, and waits, unseen, while there is another notice or a dialog, or
// while notes are being written (vitrineOffer.css). It shows once, and then not for 90 days.
import { draw } from '../../vitrine/src/art';
import { appEvent } from './appEvents';
import { button } from './dialog';
import { t } from './i18n';
import { address, mayInvite, wasInvited } from './vitrine';
import './vitrineOffer.css';

export function invite(): void {
  if (!mayInvite() || document.getElementById('vitrine-offer')) return;
  const panel = document.createElement('section');
  panel.id = 'vitrine-offer';
  panel.className = 'vo';
  panel.setAttribute('aria-labelledby', 'vitrine-offer-title');
  const picture = document.createElement('div');
  picture.className = 'vo-pic';
  picture.setAttribute('aria-hidden', 'true');
  picture.innerHTML = `${draw('violin-wine.svg')}<div><i></i><i></i></div>`;
  picture.querySelector('svg')!.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  const h = document.createElement('h2');
  h.id = 'vitrine-offer-title';
  h.textContent = t('vitrineOfferTitle');
  const p = document.createElement('p');
  p.textContent = t('vitrineOffer');
  const go = document.createElement('a');
  Object.assign(go, { className: 'btn go', href: `${address()}enter`, target: '_blank', rel: 'noopener', textContent: t('vitrineOfferGo') });
  const no = button(t('notNow'), 'btn');
  const row = document.createElement('div');
  row.className = 'vo-row';
  row.append(go, no);
  const words = document.createElement('div');
  words.className = 'vo-words';
  words.append(h, p, row);
  const cross = document.createElement('button');
  Object.assign(cross, { type: 'button', className: 'b ic', title: t('close') });
  cross.setAttribute('aria-label', t('close'));
  cross.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close" /></svg>';
  const said = document.createElement('span');
  said.className = 'vh';
  said.setAttribute('role', 'status');
  panel.append(picture, words, cross, said);

  const close = (): void => {
    const held = panel.contains(document.activeElement);
    panel.remove();
    document.documentElement.style.removeProperty('--offer');
    if (held) document.getElementById('score')?.focus({ preventScroll: true });
  };
  no.addEventListener('click', close);
  cross.addEventListener('click', close);
  go.addEventListener('click', () => {
    appEvent('vitrine_open', { onde: 'exportar' });
    close();
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });

  // Counted, kept and said to a screen reader when it is first there to be seen; the app's messages show clear of it.
  let seen = false;
  new ResizeObserver(() => {
    const { height, bottom } = panel.getBoundingClientRect();
    document.documentElement.style.setProperty('--offer', `${height && bottom > innerHeight / 2 ? height + 8 : 0}px`);
    if (!height || seen) return;
    seen = true;
    wasInvited();
    appEvent('vitrine_offer');
    setTimeout(() => (said.textContent = `${t('vitrineOfferTitle')} ${t('vitrineOffer')}`), 100);
    setTimeout(() => said.replaceChildren(), 8000);
  }).observe(panel);
  document.body.append(panel);
}
