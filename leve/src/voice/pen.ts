// Item L26g: the pen in the score: its nib is where the next note goes, so whoever dictates sees which staff is being written. It is there
// only while the voice is. When the notes go somewhere else it glides there and says where that is, as the cursors with a name of the
// shared documents do (their look at rest: https://21st.dev/@rama/components/fancy-smooth-cursor); the drawing is the band's own pen.
import type { ScoreView } from '../scoreView';
import { PEN_PARTS } from './penShape';

/** Milliseconds the label stays. */
const SAID = 3000;
const GLIDE = 460;
const STEP = 200;
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
/** How far it leans (panel.css has it too). */
const LEAN = (54 * Math.PI) / 180;

export class ScorePen {
  private readonly view: ScoreView;
  private readonly el = document.createElement('div');
  private readonly label = document.createElement('span');
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  on = false;
  /** The place shown: its page and its corner there, whatever the zoom; and that in pixels. */
  private place = '';
  private at = { x: 0, y: 0, space: 0 };
  private under = false;
  private timer = 0;

  constructor(view: ScoreView) {
    this.view = view;
    this.el.className = 'speech-pen';
    // (the band tells where it goes to whoever does not see it)
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = `<svg viewBox="-62 -187 124 362">${PEN_PARTS.map((path) => `<path fill-rule="evenodd" d="${path}"/>`).join('')}</svg>`;
    this.label.className = 'speech-pen-label';
    this.el.append(this.label);
  }

  /** It is there while the microphone is on, or something said is still being written. */
  show(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    this.view.onInput = on ? this.follow : null;
    if (on) this.follow();
    else this.gone();
  }

  /** What is said is being understood: it moves a little over the paper. */
  setThinking(thinking: boolean): void {
    this.el.classList.toggle('is-thinking', thinking);
  }

  /** The label beside it, for a while; `under` the staff, where there are others over it. */
  say(where: string, under: boolean): void {
    this.under = under;
    this.label.textContent = where;
    clearTimeout(this.timer);
    if (!this.el.isConnected) return;
    this.el.classList.add('is-named');
    this.lay();
    this.timer = window.setTimeout(() => this.el.classList.remove('is-named'), SAID);
  }

  private gone(): void {
    this.place = '';
    clearTimeout(this.timer);
    this.el.classList.remove('is-named');
    this.el.remove();
  }

  /** The note input's cursor was put somewhere, or taken away. */
  private readonly follow = (): void => {
    const input = this.view.inputBox;
    if (!input) {
      this.gone();
      return;
    }
    const { place, layer, left, top, width, height } = input;
    const was = this.at;
    // (the cursor is a space and a half taller than its staff; the nib is on the middle line, over the head to come)
    const space = height / 5.5;
    this.at = { x: left + Math.min(width / 2, space * 0.65), y: top + height / 2, space };
    const { el, at } = this;
    if (el.parentElement !== layer) layer.append(el);
    el.style.left = `${at.x}px`;
    el.style.top = `${at.y}px`;
    el.style.setProperty('--long', `${this.long}px`);
    const from = this.place;
    this.place = place;
    this.lay();
    // (another zoom, or the pages laid out again: it goes with them)
    if (from === place || this.calm.matches) return;
    if (from) this.glide(was.x - at.x, was.y - at.y);
    else el.animate([{ opacity: 0, transform: 'translate(14px, -18px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE });
  };

  /** Seen whole in a small zoom, and never larger than a hand would hold it. */
  private get long(): number {
    return Math.min(92, Math.max(36, this.at.space * 7.4));
  }

  /** To the next note with a dip, as it writes; to another staff, line or measure over the paper, higher the farther it goes. */
  private glide(x: number, y: number): void {
    const { space } = this.at;
    const far = Math.hypot(x, y);
    const near = Math.abs(y) < space && Math.abs(x) < space * 12;
    const lift = near ? 0 : Math.min(26, 8 + far * 0.04);
    this.el.animate(
      near
        ? [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }]
        : [{ transform: `translate(${x}px, ${y}px)` }, { transform: `translate(${x * 0.35}px, ${y * 0.35 - lift}px) scale(1.12)`, offset: 0.38 }, { transform: 'none' }],
      { duration: near ? STEP : GLIDE, easing: near ? EASE : 'cubic-bezier(0.3, 0.1, 0.2, 1)' },
    );
    this.el.querySelector('svg')!.animate([{ rotate: '0deg' }, { rotate: '-9deg', offset: near ? 0.35 : 0.8 }, { rotate: '0deg' }], { duration: near ? STEP * 1.6 : GLIDE * 1.3, easing: 'ease-out' });
  }

  /** The label is over the pen's other end or under the staff, whichever has room, and moved to be seen whole. */
  private lay(): void {
    const { label, at, long } = this;
    if (!label.textContent || !this.el.isConnected) return;
    const box = this.view.scrollBox;
    const [left, right] = [box.scrollLeft + 8, box.scrollLeft + box.clientWidth - 8];
    const wide = label.offsetWidth;
    const x = Math.max(left, Math.min(right - wide, at.x + long * Math.sin(LEAN) - 12));
    const over = at.y - long * Math.cos(LEAN) - label.offsetHeight - 8;
    const under = at.y + at.space * 4.5;
    const fits = under + label.offsetHeight < box.scrollTop + box.clientHeight - 4;
    const y = over < box.scrollTop + 4 || (this.under && fits) ? under : over;
    label.style.left = `${x - at.x}px`;
    label.style.top = `${y - at.y}px`;
  }
}
