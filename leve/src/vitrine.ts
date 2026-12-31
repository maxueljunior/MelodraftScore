// The way to the Vitrine (docs/VITRINE.md): at the end of Home's rail, before "Support us", a plain link, which opens another
// tab; and after an export, an invitation (vitrineOffer.ts, which comes only then). Nothing is asked of that address until
// one of them is pressed, and the editor goes on without any account.
import { vitrineUrl } from '../../landing/src/vitrine';
import { appEvent } from './appEvents';
import { languageCode, t } from './i18n';

/** The app's own code of a language ("pt_BR", "en_US") as the Vitrine writes it ("pt-br", "en"). */
export const vitrineCode = (code: string): string => (code === 'en_US' ? 'en' : code.toLowerCase().replace('_', '-'));
/** From where it was opened, for the event vitrine_open. */
export type VitrineFrom = 'inicio' | 'busca' | 'exportar';
export const address = (): string => vitrineUrl(vitrineCode(languageCode()));

/** From the search "What do you want to do?" */
export function openVitrine(): void {
  appEvent('vitrine_open', { onde: 'busca' });
  window.open(address(), '_blank', 'noopener');
}

export function startVitrine(): void {
  const link = document.createElement('a');
  link.className = 'b rb';
  link.id = 'vitrine-link';
  link.href = address();
  link.target = '_blank';
  link.rel = 'noopener';
  link.title = t('vitrineHint');
  link.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-disc" /></svg><span>Vitrine</span>';
  link.addEventListener('click', () => appEvent('vitrine_open', { onde: 'inicio' }));
  document.querySelector('nav.rail.home-only')!.append(link);
}

const STORE = 'leve.vitrine';
const QUIET_DAYS = 90;
const dayOf = (date: Date): string => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
let invited = false;

/** Whether the invitation may show: once in a visit, and then not for 90 days, whatever the answer was. The day it showed is
 *  all the browser keeps of it, as the cookie page says. */
export function mayInvite(now = new Date()): boolean {
  if (invited) return false;
  try {
    const last = Date.parse(localStorage.getItem(STORE) ?? '');
    return !(Math.abs(Date.parse(dayOf(now)) - last) / 86_400_000 <= QUIET_DAYS);
  } catch {
    return true;
  }
}
export function wasInvited(now = new Date()): void {
  invited = true;
  try {
    localStorage.setItem(STORE, dayOf(now));
  } catch {
    // (nothing is kept here: for this visit)
  }
}

/** After an export that went well: the best moment to be seen is when there is something to show. */
export function offerVitrine(): void {
  if (mayInvite()) void import('./vitrineOffer').then(({ invite }) => invite()).catch(() => {});
}
