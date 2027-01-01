// The copy that auto save keeps was not written (item L79 of docs/LEVE.md): a band under the score, in the row of "Number
// every measure" (numberBar.ts), which waits under it. It stays until a copy is written, or the score is saved, closed or as
// it was saved; with Save, and a cross for who knows it already. It says it once, and comes back only after a copy that did
// work. On a phone with a converted score it takes its turn with the other bands, before them (bandTurns.ts). Ready before
// it is needed: with no room on the device there may be no network either.
import './copyNotice.css';
import { button } from './dialog';
import { t } from './i18n';

export interface CopyNoticeHost {
  save(): void;
  /** Closed by the person: not shown again for this failure. */
  close(): void;
  /** The keyboard goes back to the score. */
  leave(): void;
}
/** What is said to a screen reader goes, so it is not found again in the band */
const SAID_MS = 8000;

export class CopyNotice {
  readonly el = document.createElement('section');
  private readonly title = document.createElement('p');
  private readonly said = document.createElement('p');
  private readonly host: CopyNoticeHost;
  private timer = 0;

  constructor(host: CopyNoticeHost) {
    this.host = host;
    this.el.className = 'copy-failed score-only';
    this.el.id = 'copy-failed';
    this.el.hidden = true;
    this.title.className = 'copy-failed-title';
    this.said.className = 'vh';
    this.said.setAttribute('role', 'status');
    const hint = Object.assign(document.createElement('p'), { className: 'copy-failed-hint', textContent: t('copyFailedHint') });
    const text = document.createElement('div');
    text.className = 'copy-failed-text';
    text.append(this.title, hint);
    const save = button(t('save'), 'btn');
    save.addEventListener('click', () => host.save());
    const close = button('', 'b ic');
    close.title = t('close');
    close.setAttribute('aria-label', t('close'));
    close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close" /></svg>';
    close.addEventListener('click', () => host.close());
    this.el.append(text, save, close, this.said);
  }

  /** For the score shown (''), for another one that is open (its name), or for none. True when it was not there. */
  show(name: string | null): boolean {
    if (name === null) {
      if (this.el.hidden) return false;
      const held = this.el.contains(document.activeElement);
      this.el.hidden = true;
      clearTimeout(this.timer);
      this.said.textContent = '';
      if (held) this.host.leave();
      return false;
    }
    const title = name ? t('copyFailedOf', name) : t('copyFailed');
    if (title !== this.title.textContent) {
      this.title.textContent = this.title.title = title;
      this.el.setAttribute('aria-label', title);
    }
    if (!this.el.hidden) return false;
    this.el.hidden = false;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.said.textContent = `${title} ${t('copyFailedHint')}`;
      this.timer = window.setTimeout(() => (this.said.textContent = ''), SAID_MS);
    }, 100);
    return true;
  }
}
