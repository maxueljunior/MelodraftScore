// The way to the Vitrine (docs/VITRINE.md) at the end of Home's rail, before "Support us": a plain link, which opens another
// tab. Nothing is asked of that address until it is pressed, and the editor goes on without any account.
import { vitrineUrl } from '../../landing/src/vitrine';
import { appEvent } from './appEvents';
import { languageCode, t } from './i18n';

/** The app's own code of a language ("pt_BR", "en_US") as the Vitrine writes it ("pt-br", "en"). */
export const vitrineCode = (code: string): string => (code === 'en_US' ? 'en' : code.toLowerCase().replace('_', '-'));
const address = (): string => vitrineUrl(vitrineCode(languageCode()));

/** From the search "What do you want to do?" */
export function openVitrine(): void {
  appEvent('vitrine_open');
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
  link.addEventListener('click', () => appEvent('vitrine_open'));
  document.querySelector('nav.rail.home-only')!.append(link);
}
