// On a phone, one notice at a time under a converted score (item L76 of docs/LEVE.md): how it went, a mark on almost all
// the notes, the tempo to choose, the measures and the notes to check, and the numbers of the measures. Together they
// covered most of the score. The others wait (data-waits), and the next one comes when the one shown is answered or
// closed. Each band still says by itself, with `hidden`, whether it has anything to ask. Downloaded with a converted score.
import './bandTurns.css';
import { onPhone } from './phone';

/** The line: the copy of the changes that was not kept (copyNotice.ts, item L79), as work may be lost; the shortest, which also leaves the most of the score in view to answer it; then what one touch puts
 *  right; then what takes a while, which the bar at the bottom opens too; then the option. */
const LINE = ['copy-failed', 'cv-rate', 'same-mark', 'tempo-ask', 'odd-measures', 'doubts', 'number-all'] as const;
type Band = (typeof LINE)[number];
const CHECKS: readonly Band[] = ['odd-measures', 'doubts'];
/** A score just opened: its bands come one by one, and the first of the line is not always the first there */
const SETTLE_MS = 400;
/** A band that comes in another's place has its buttons under the finger that closed the other: the second touch of a quick
 *  pair is not an answer to it. A key always is. */
const UNSEEN_MS = 400;
/** What is said to a screen reader goes, so it is not found again at the end of the page */
const SAID_MS = 8000;

export interface TurnsHost {
  app: HTMLElement;
  /** Whether what there is to check was asked for (the bar's Review), and so goes before the rest. */
  checksFirst(): boolean;
  /** Another band is shown, or none. */
  turned(): void;
}

export class BandTurns {
  private readonly host: TurnsHost;
  private readonly said = document.createElement('p');
  private readonly watch = new MutationObserver(() => this.update());
  private turn: Band | null = null;
  private timer = 0;
  private saying = 0;
  /** The band that just came in another's place, and until when a touch in it is not for it */
  private unseen: { el: HTMLElement; until: number } | null = null;

  constructor(host: TurnsHost) {
    this.host = host;
    this.said.className = 'vh';
    this.said.setAttribute('role', 'status');
    host.app.append(this.said);
    // (what the bands change by themselves, and the slip that comes and goes, before the screen is painted)
    this.watch.observe(host.app, { childList: true });
    for (const type of ['mousedown', 'click'] as const) {
      host.app.addEventListener(type, (event) => {
        if (!event.detail || !this.unseen || performance.now() > this.unseen.until || !this.unseen.el.contains(event.target as Node)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      }, true);
    }
    host.app.addEventListener('focusout', () => setTimeout(() => this.update()));
    // (turned on its side, or a window made narrow, what was there is there: nothing to wait for, nor to say)
    onPhone.addEventListener('change', () => (this.on ? this.give(this.there()[0], false) : this.update()));
    this.update();
  }

  /** Whether the bands take turns: elsewhere there is room for them. */
  get on(): boolean {
    return onPhone.matches;
  }
  /** Whether what there is to check is what is shown. */
  get checking(): boolean {
    return !!this.turn && CHECKS.includes(this.turn);
  }

  update(): void {
    const there = this.there();
    if (!this.on) {
      clearTimeout(this.timer);
      this.timer = 0;
      for (const { el } of there) el.removeAttribute('data-waits');
      if (this.turn) {
        this.turn = null;
        this.host.turned();
      }
      return;
    }
    const now = there.find(({ id }) => id === this.turn);
    const asked = this.host.checksFirst();
    // (what has the keyboard stays, unless what there is to check was asked for)
    const next = now && now !== there[0] && !(asked && CHECKS.includes(there[0].id)) && now.el.contains(document.activeElement) ? now : there[0];
    if (!this.turn && next) {
      for (const { el } of there) el.setAttribute('data-waits', '');
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.give(this.there()[0]), SETTLE_MS);
      return;
    }
    if (next?.id !== this.turn) this.give(next);
    else for (const { id, el } of there) el.toggleAttribute('data-waits', id !== this.turn);
  }

  /** The bands with something to ask, in their order. */
  private there(): { id: Band; el: HTMLElement }[] {
    const all = LINE.flatMap((id) => {
      const el = document.getElementById(id);
      if (el) this.watch.observe(el, { attributes: true, attributeFilter: ['hidden', 'class'] });
      return el && !el.hidden ? [{ id, el }] : [];
    });
    // (after "Good" the slip asks for support, once what puts the score right was answered, as on a computer: supportAsk.ts)
    const place = ({ id, el }: (typeof all)[number]) => (this.host.checksFirst() && CHECKS.includes(id) ? -1 : el.classList.contains('cv-support') ? LINE.indexOf('doubts') - 0.5 : LINE.indexOf(id));
    return all.sort((a, b) => place(a) - place(b));
  }

  private give(to: { id: Band; el: HTMLElement } | undefined, aloud = true): void {
    clearTimeout(this.timer);
    this.timer = 0;
    this.unseen = to && aloud && this.turn && to.id !== this.turn ? { el: to.el, until: performance.now() + UNSEEN_MS } : null;
    this.turn = to?.id ?? null;
    for (const { id, el } of this.there()) el.toggleAttribute('data-waits', id !== this.turn);
    if (to && aloud) this.say(to.el);
    this.host.turned();
  }

  /** Said once when its turn comes, by one voice: the band's own status is quiet meanwhile. */
  private say(el: HTMLElement): void {
    clearTimeout(this.saying);
    this.said.textContent = '';
    // (it says it by itself, whole)
    if (el.classList.contains('cv-support')) return;
    const own = el.querySelector<HTMLElement>('[role="status"]');
    own?.setAttribute('aria-live', 'off');
    this.saying = window.setTimeout(() => {
      if (el.isConnected && !el.hidden) this.said.textContent = (own ?? el.querySelector('h2'))?.textContent || el.getAttribute('aria-label');
      this.saying = window.setTimeout(() => (this.said.textContent = ''), SAID_MS);
    }, 100);
    setTimeout(() => own?.removeAttribute('aria-live'), 1000);
  }
}
