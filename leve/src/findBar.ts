// Item L10i2: Edit > Find / Go to (Ctrl+F), MuseScore's SearchPopup (SearchPopup.qml, SearchPopupModel), downloaded when
// it first opens. A band under the score, as the desktop's under the notation view: its title and a text box, which
// searches at each change of its text (SearchPopupModel::search: the engine's "find <text>", which selects a measure,
// a range of measures, a page or a rehearsal mark, and shows it); Enter and Esc close it (onAccepted, onEscaped), as
// does its close button, and the keyboard goes back to the score (onClosed: fakeNavCtrl.requestActive). The text stays
// for the next time, all selected (TextInputField selects all when it gets the focus).
import './findBar.css';
import { FIND_TEXTS } from './findData';
import { lang } from './i18n';

export interface FindBarHost {
  /** SearchPopupModel::search, with the text as it is now */
  search(text: string): void;
  /** The band closed: the keyboard goes back to the score */
  closed(): void;
}

export class FindBar {
  readonly el: HTMLFormElement;
  private readonly input: HTMLInputElement;
  private readonly title: HTMLLabelElement;
  private readonly close: HTMLButtonElement;
  private readonly host: FindBarHost;

  constructor(host: FindBarHost) {
    this.host = host;
    this.el = document.createElement('form');
    this.el.className = 'find score-only';
    this.el.setAttribute('role', 'search');
    this.el.hidden = true;
    this.title = document.createElement('label');
    this.title.className = 'find-title';
    this.title.htmlFor = 'find-text';
    this.input = document.createElement('input');
    this.input.id = 'find-text';
    this.input.type = 'text';
    this.input.autocomplete = 'off';
    this.input.spellcheck = false;
    this.input.enterKeyHint = 'go';
    this.input.setAttribute('autocapitalize', 'off');
    // (what it takes, by example: a measure, a range of them, a rehearsal mark and a page; the same in every language)
    this.input.placeholder = '12, 4-8, A, p2';
    this.close = document.createElement('button');
    this.close.type = 'button';
    this.close.className = 'b ic';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'i');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-close');
    svg.append(use);
    this.close.append(svg);
    const box = document.createElement('span');
    box.className = 'find-box';
    box.append(this.input);
    this.el.append(this.title, box, this.close);
    this.setTexts();

    this.input.addEventListener('input', () => this.host.search(this.input.value));
    // (Enter: onAccepted; the form is not sent)
    this.el.addEventListener('submit', (event) => {
      event.preventDefault();
      this.hide();
    });
    this.input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.hide();
      }
    });
    this.close.addEventListener('click', () => this.hide());
  }

  /** The texts in the app's language (the one the page loaded with) */
  private setTexts(): void {
    this.title.textContent = FIND_TEXTS.title[lang];
    this.close.title = FIND_TEXTS.close[lang];
    this.close.setAttribute('aria-label', FIND_TEXTS.close[lang]);
    this.el.setAttribute('aria-label', FIND_TEXTS.title[lang].replace(/\s*[:：]\s*$/, ''));
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  /** "find": shown, the keyboard in its box, the text there all selected; then the keys typed while it came (`typed`:
   *  characters, Backspace, Enter and Escape), as the box takes them */
  show(typed: string[] = []): void {
    this.el.hidden = false;
    this.input.focus();
    this.input.select();
    for (const key of typed) {
      if (this.el.hidden) return;
      if (key === 'Enter' || key === 'Escape') {
        this.hide();
      } else {
        const { selectionStart: start, selectionEnd: end } = this.input;
        const from = start ?? this.input.value.length;
        const to = end ?? from;
        if (key === 'Backspace') this.input.setRangeText('', from === to ? Math.max(0, from - 1) : from, to, 'end');
        else this.input.setRangeText(key, from, to, 'end');
        this.host.search(this.input.value);
      }
    }
  }

  hide(): void {
    if (this.el.hidden) return;
    this.el.hidden = true;
    this.host.closed();
  }
}
