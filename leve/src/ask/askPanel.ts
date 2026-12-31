// "What do you want to do?" (item L48): the search, downloaded when it first opens. The person says in their own words what
// they want; it shows the name the menus call it by, where it is, and buttons to use it now or see it in the menu. The
// dictionary (askWords.ts) and the small model (askAi.ts) only choose what is shown: nothing runs before a button is
// pressed. A modal dialog: Tab stays in it, and Esc closes it and gives the keyboard back.
import './ask.css';
import { fold, asAsked } from './askFold';
import { AskAi } from './askAi';
import { buildCatalog, entryOfItem, inLang, type AskEntry, type AskLang, type AskOther, type Both } from './askCatalog';
import { THEMES, type Theme } from './askData';
import { mix } from './askMix';
import { paletteOf, placeOf, type AskPlace } from './askPlaces';
import { ASK_TEXTS, type AskText } from './askTexts';
import { AskWords } from './askWords';
import type { Lang } from '../languages';
import type { MenuEntry } from '../menuData';
import { inPencil, onPhone } from '../phone';

export interface AskHost {
  lang: Lang;
  /** The search in the app's language, when that is not Portuguese or English */
  other?: AskOther;
  menus: MenuEntry[];
  /** A menu's title in the app's language */
  title(entry: MenuEntry): string;
  /** Why an action cannot run now ('' when it can): its reason, in the app's words */
  why(code: string): string;
  hasScore(): boolean;
  /** (`page`: of Format > Style) */
  run(code: string, page?: string): void;
  /** The palette, by its English name, is in the Palettes panel, not only in Add palettes */
  hasPalette(name: string): boolean;
  /** (`palette`: its English name, for the Palettes) */
  open(place: Exclude<AskPlace, { command: string }>, palette: string): void;
  /** Opens the menus along the way and marks the item */
  showInMenu(codes: string[]): void;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name = '', ...inside: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (name) el.className = name;
  el.append(...inside.filter((x): x is Node | string => !!x));
  return el;
};
const SVG = 'http://www.w3.org/2000/svg';
const icon = (name: string): SVGSVGElement => {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
};
const button = (name: string, run: () => void, ...inside: (Node | string)[]): HTMLButtonElement => {
  const el = make('button', name, ...inside);
  el.type = 'button';
  el.addEventListener('click', run);
  return el;
};

/** A sentence, not a name (Japanese and Chinese have no spaces to count) */
const long = (text: string): boolean => (/[\u3041-\u9fff]/.test(text) ? text.length > 10 : text.split(/\s+/).length > 3);
const narrow = matchMedia('(max-width: 1100px)');
const phone = matchMedia('(max-width: 600px)');
const coarse = matchMedia('(pointer: coarse)');

export class AskPanel {
  private readonly host: AskHost;
  private readonly t: AskText;
  private readonly lang: AskLang;
  private readonly catalog: AskEntry[];
  private readonly words: AskWords;
  private readonly ai: AskAi;
  private readonly dialog: HTMLDialogElement;
  private readonly input: HTMLInputElement;
  private readonly clear: HTMLButtonElement;
  private readonly answer: HTMLElement;
  private readonly said: HTMLElement;
  private readonly foot: HTMLElement;
  private timer = 0;
  private turn = 0;
  /** What "Back to the options" does, while an option is shown */
  private back: (() => void) | null = null;
  private backThemes = false;
  /** The answer on the screen, so typing more of the same does not draw it again */
  private shown = '';

  constructor(host: AskHost) {
    this.host = host;
    const { other } = host;
    this.lang = other ? 'own' : host.lang === 'pt' ? 'pt' : 'en';
    this.t = other?.texts ?? ASK_TEXTS[host.lang === 'pt' ? 'pt' : 'en'];
    this.catalog = buildCatalog(host.menus, undefined, other, other && ((entry) => host.title(entry)));
    this.words = new AskWords(this.catalog, other?.words);
    const t = this.t;
    this.input = make('input');
    Object.assign(this.input, { id: 'ask-text', type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'search', maxLength: 90, placeholder: t.title });
    this.input.setAttribute('autocapitalize', 'none');
    this.input.setAttribute('autocorrect', 'off');
    this.input.setAttribute('aria-label', t.title);
    this.clear = button('ask-link', () => this.ask(''), t.clear);
    const close = button('b ic', () => this.dialog.close(), icon('close'));
    close.title = t.close;
    close.setAttribute('aria-label', t.close);
    const form = make('form', 'ask-line', icon('search'), this.input, this.clear, close);
    form.setAttribute('role', 'search');
    this.answer = make('div', 'ask-answer');
    this.said = make('p', 'vh');
    this.said.setAttribute('aria-live', 'polite');
    this.foot = make('p', 'ask-foot');
    this.dialog = make('dialog', 'ask', form, this.answer, this.foot, this.said);
    this.dialog.id = 'want-dlg';
    this.dialog.setAttribute('aria-label', t.title);
    this.ai = new AskAi(host.lang, () => this.aiChanged());

    this.input.addEventListener('input', () => {
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => void this.respond(), 140);
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      clearTimeout(this.timer);
      void this.respond().then((mine) => {
        if (!mine) return;
        if (phone.matches) this.input.blur();
        this.answer.querySelector<HTMLElement>('.primary, .ask-op')?.focus({ preventScroll: true });
      });
    });
    // (a press on what is around the panel closes it)
    this.dialog.addEventListener('pointerdown', (event) => {
      if (event.target === this.dialog) this.dialog.close();
    });
    this.dialog.addEventListener('keydown', (event) => this.key(event));
    this.dialog.addEventListener('close', () => this.ai.close());
    document.body.append(this.dialog);
  }

  open(): void {
    if (this.dialog.open) return;
    this.ai.open();
    this.shown = '';
    this.dialog.showModal();
    this.input.focus();
    this.input.select();
    this.drawAi();
    void this.respond();
  }

  private ask(text: string): void {
    this.input.value = text;
    void this.respond();
    this.input.focus();
  }

  /** Up and Down go through the answer's buttons, from the text and back to it */
  private key(event: KeyboardEvent): void {
    if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || event.altKey || event.ctrlKey || event.metaKey) return;
    const row = [this.input, ...this.answer.querySelectorAll<HTMLElement>('button:not([disabled])')];
    const at = row.indexOf(document.activeElement as HTMLElement);
    const to = at + (event.key === 'ArrowDown' ? 1 : -1);
    if (at < 0 || !row[to]) return;
    event.preventDefault();
    row[to].focus();
  }

  // --- Who answers, at the foot: the AI, or the dictionary while the AI is not here

  private aiChanged(): void {
    this.drawAi();
    if (this.dialog.open && this.ai.state.is === 'ready' && !this.back && !this.answer.contains(document.activeElement)) void this.respond();
  }

  private drawAi(): void {
    const { state } = this.ai;
    const t = this.t;
    const [who, more] =
      state.is === 'ready' ? [t.modelReady, t.modelReadyMore] : state.is === 'failed' ? [t.modelFailed, t.modelFailedMore] : [t.modelComing(state.is === 'coming' ? state.part : 0), t.modelComingMore];
    this.foot.replaceChildren(make('strong', '', who), ' ', more);
  }

  // --- The answers

  /** Answers the text as it is now; false when a newer one took its place meanwhile */
  private async respond(): Promise<boolean> {
    const turn = (this.turn += 1);
    const text = this.input.value.trim();
    this.clear.hidden = !text;
    const asked = asAsked(text);
    const byWords = this.words.search(asked);
    const guess = byWords.kind === 'empty' ? null : await this.ai.guess(asked);
    if (turn !== this.turn) return false;
    this.back = null;
    this.backThemes = false;
    const { kind, found, others = [], deleting, weak, model } = mix(asked, this.words, byWords, guess);
    const t = this.t;
    const again = () => {
      void this.respond();
      this.input.focus();
    };
    if (kind === 'sure') {
      const item = this.words.itemSaid(found[0], text);
      const entry = item ? entryOfItem(found[0], item) : found[0];
      this.back = null;
      this.show(entry, { asked: text, others, parent: item ? found[0] : undefined });
      this.say(t.saidSure(inLang(entry.name, this.lang)));
      return true;
    }
    this.shown = '';
    if (kind === 'empty') {
      this.draw(...this.heading(t.begin, t.beginHint), make('div', 'ask-examples', ...t.examples.map((x) => button('ask-example', () => this.ask(x), icon('search'), make('span', '', x)))), this.themesLink());
      this.say('');
    } else if (kind === 'unsure') {
      const one = found.length === 1;
      const hint = deleting ? t.deleting : weak ? t.nearHint : model ? t.maybeModel : one ? t.maybeOneHint(text) : t.maybeHint(text);
      this.options(weak ? t.near : one ? t.maybeOne : t.maybe, hint, found, again);
      this.say(t.saidMaybe(found.length));
    } else if (kind === 'cannot') {
      const help = this.words.byId(found[0].help!)!;
      this.back = again;
      this.draw(...this.heading(t.cannot, inLang(found[0].what, this.lang)), make('h3', '', t.canInstead), make('div', 'ask-ops', this.row(help)), this.themesLink());
      this.say(t.cannot);
    } else {
      this.themes(text);
      this.say(t.unknown);
    }
    return true;
  }

  private say(text: string): void {
    this.said.textContent = text;
  }

  private draw(...inside: (Node | null | false)[]): void {
    this.answer.replaceChildren(...inside.filter((x): x is Node => !!x));
    this.answer.scrollTop = 0;
  }

  private heading(title: string, hint?: string): HTMLElement[] {
    const h2 = make('h2', '', title);
    h2.tabIndex = -1;
    return hint ? [h2, make('p', 'ask-hint', hint)] : [h2];
  }

  private themesLink(text = this.t.themesTitle): HTMLButtonElement {
    return button('ask-link ask-last', () => this.themes(), text);
  }

  /** The place by touch, when it is another ('☰': only in the menu button) */
  private place(entry: AskEntry): Both<string[]> {
    return entry.touch && (entry.touch.pt[0] === '☰' ? onPhone.matches : coarse.matches || phone.matches) ? entry.touch : entry.path;
  }
  private way(entry: AskEntry): string[] {
    const place = this.place(entry);
    const steps = inLang(place, this.lang);
    const first = place.pt;
    if (first[0] === '☰') return steps.slice(1);
    // (a palette the person has already added is in the panel)
    if (first[1] === 'Adicionar paletas' && first.length > 2 && this.host.hasPalette(paletteOf(entry.path.en))) return steps.filter((_, i) => i !== 1);
    // (a phone: the note bar comes with the pencil, and Draw is in the pencil itself, item L73)
    // (with the three ways, that pencil may be at the end of the note bar, which has another at its start: item L71c)
    if (inPencil() && (entry.id === 'b-desenhar' || entry.id === 'b-tocar-escrever')) return [...steps.slice(0, -1), this.t.pencilEnd, ...steps.slice(-1)];
    if (first[0] === 'Barra de notas' && onPhone.matches) return [this.t.pencil, ...(entry.id === 'b-desenhar' ? steps.slice(-1) : steps)];
    if (first[0] === 'Layout' && phone.matches) return [this.t.more, ...steps];
    return steps;
  }
  private byMenuButton(entry: AskEntry): boolean {
    const [first] = this.place(entry).pt;
    return first === '☰' || (narrow.matches && this.host.menus.some((menu) => menu.pt.replace('&', '') === first));
  }

  private path(entry: AskEntry): HTMLElement {
    const steps = this.way(entry);
    const list = make('ol', 'ask-path');
    if (this.byMenuButton(entry)) {
      const first = make('li', 'ask-menu', icon('menu'), make('span', '', this.t.menuButton));
      list.append(first);
    }
    steps.forEach((step, i) => list.append(make('li', i === steps.length - 1 ? 'ask-end' : '', step)));
    return list;
  }

  private row(entry: AskEntry): HTMLButtonElement {
    return button(
      'ask-op',
      () => this.show(entry, {}),
      make('b', '', inLang(entry.name, this.lang)),
      make('span', 'ask-what', inLang(entry.what, this.lang)),
      make('span', 'ask-trail', this.way(entry).slice(0, -1).join(' › ')),
      icon('chevr'),
    );
  }

  private options(title: string, hint: string, list: AskEntry[], back: () => void, ofTheme = false): void {
    this.back = back;
    this.backThemes = ofTheme;
    this.shown = '';
    const toThemes = ofTheme ? button('ask-link ask-back', () => this.themes(), icon('chevl'), this.t.backThemes) : null;
    this.draw(toThemes, ...this.heading(title, hint), make('div', 'ask-ops', ...list.map((entry) => this.row(entry))), !ofTheme && this.themesLink(this.t.none));
  }

  private themes(asked?: string): void {
    const t = this.t;
    this.back = null;
    this.shown = '';
    const open = (theme: Theme) => {
      const go = () => {
        this.options(t.themes[theme], '', THEMES[theme].map((id) => this.words.byId(id)).filter((e) => !!e), go, true);
        this.answer.querySelector('h2')!.focus();
      };
      go();
    };
    this.draw(
      ...this.heading(asked ? t.unknown : t.themesTitle, asked ? t.unknownHint(asked) : t.themesHint),
      make('div', 'ask-themes', ...(Object.keys(THEMES) as Theme[]).map((theme) => button('ask-op ask-theme', () => open(theme), make('b', '', t.themes[theme]), icon('chevr')))),
    );
    if (!asked) this.answer.querySelector('h2')!.focus();
  }

  /** One function: its name, its place and what can be done with it from here */
  private show(entry: AskEntry, from: { asked?: string; others?: AskEntry[]; parent?: AskEntry }): void {
    const { asked, others = [], parent } = from;
    const t = this.t;
    const name = inLang(entry.name, this.lang);
    const inMenu = entry.menu && entry.whole;
    const lead = !inMenu ? '' : !asked || long(asked) ? t.menuName : fold(asked) === fold(name) ? t.menuSame : t.menuCalls(asked);
    const foot = asked === undefined ? null : this.others(others);
    const key = asked === undefined ? '' : [entry.id, narrow.matches, coarse.matches, onPhone.matches, inPencil(), this.host.hasScore()].join();
    // The same answer while the person still types: only the sentence and the others change
    if (key && key === this.shown) {
      const line = this.answer.querySelector('.ask-lead');
      if (line) line.textContent = lead;
      this.answer.querySelector('.ask-others')!.replaceWith(foot!);
      return;
    }
    this.shown = key;
    const back = this.back;
    const ofTheme = this.backThemes;
    const items = entry.items?.map((item) =>
      button('ask-item', () => {
        // (back from an item: its function again, as it was)
        this.back = () => {
          this.back = back;
          this.backThemes = ofTheme;
          this.shown = '';
          this.show(entry, from);
          this.answer.querySelector<HTMLElement>('.ask-item')?.focus({ preventScroll: true });
        };
        this.backThemes = false;
        this.show(entryOfItem(entry, item), {});
      }, inLang(item.name, this.lang)),
    );
    const backButton = asked === undefined && back ? button('ask-link ask-back', back, icon('chevl'), ofTheme ? t.backThemes : t.back) : null;
    const { buttons, note } = this.doing(entry);
    if (parent) {
      buttons.push(
        button('btn', () => {
          this.back = () => {
            void this.respond();
            this.input.focus();
          };
          this.shown = '';
          this.show(parent, {});
        }, t.seeAll(inLang(parent.name, this.lang))),
      );
    }
    this.draw(
      backButton,
      make('h2', 'ask-name', name),
      !!lead && make('p', 'ask-lead', lead),
      make('p', 'ask-does', inLang(entry.what, this.lang)),
      make('h3', '', this.byMenuButton(entry) ? t.whereMenu : t.where),
      this.path(entry),
      buttons.length > 0 && make('div', 'ask-do', ...buttons),
      note ? make('p', 'ask-note', note) : null,
      !!items && make('h3', '', t.which),
      !!items && make('div', 'ask-items', ...items),
      foot,
    );
    backButton?.focus({ preventScroll: true });
  }

  private others(list: AskEntry[]): HTMLElement {
    const t = this.t;
    return make(
      'div',
      'ask-others',
      make('span', '', t.not),
      ...list.map((entry) =>
        button('ask-link', () => {
          this.back = () => {
            void this.respond();
            this.input.focus();
          };
          this.show(entry, {});
        }, inLang(entry.name, this.lang)),
      ),
      this.themesLink(),
    );
  }

  /** The buttons of a function: use it (or open where it is), and see it in the menu; and what is missing to use it */
  private doing(entry: AskEntry): { buttons: HTMLButtonElement[]; note: string } {
    const t = this.t;
    const place = placeOf(entry.id, entry.path.pt);
    const code = entry.menu && entry.whole ? entry.menu.at(-1)! : place && 'command' in place ? place.command : '';
    const buttons: HTMLButtonElement[] = [];
    let note = '';
    const leave = (then: () => void) => () => {
      this.dialog.close();
      then();
    };
    if (code) {
      const why = this.host.why(code);
      if (why) note = this.host.hasScore() ? t.notNow(why) : t.needScore;
      else buttons.push(button('btn primary', leave(() => this.host.run(code, place && 'page' in place ? place.page : undefined)), t.useNow));
    } else if (place && !('command' in place)) {
      const panel = 'panel' in place ? place.panel : '';
      if (panel && !this.host.hasScore()) note = t.needScore;
      else buttons.push(button('btn primary', leave(() => this.host.open(place, paletteOf(entry.path.en))), panel === 'palettes' ? t.openPalette : panel ? t.openPanel : t.open));
    }
    // (not when the way by touch is another: the button would lead somewhere else than the steps above it)
    if (entry.menu?.length && (this.place(entry) === entry.path || this.byMenuButton(entry))) buttons.push(button(buttons.length ? 'btn' : 'btn primary', leave(() => this.host.showInMenu(entry.menu!)), t.showInMenu));
    return { buttons, note };
  }
}
