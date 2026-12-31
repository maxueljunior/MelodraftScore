// The slip of a conversion that goes on with its window closed (convertFile.ts, item L27b of docs/LEVE.md): the person's own
// page or sound, small, the step with what is counted of it, a thin bar, how many go first in the line, and at the end
// Ready! with Open, or what went wrong with the way out. It stays until the person acts, and asks nothing over the score.
// It folds into a button of the menu band, where it covers no music; it folds by itself where the slip would lie over
// something in use (convertTray.css: the note keys of a phone, "How does your score look?").
import './convertTray.css';
import { ct } from './convertTexts';
import { button } from './dialog';

export interface TrayNow {
  state: 'going' | 'ready' | 'failed';
  /** the score's name */
  name: string;
  title: string;
  text: string;
  /** the share counted of this step; null when nothing is counted */
  share: number | null;
  /** how many conversions go first, in the line */
  ahead: number;
  /** it works, with nothing to say of where */
  working: boolean;
  /** what is read aloud, when it changes */
  said: string;
  /** what can be done now; `key` changes with it */
  acts: { key: string; label: string; primary?: boolean; run: () => void }[];
}

export interface Tray {
  /** null: there is nothing to show */
  show(now: TrayNow | null): void;
  /** the page or the sound as drawn in the window, copied small; null shows the icon */
  picture(from: HTMLCanvasElement | SVGSVGElement | null, icon: string): void;
  /** the slip open again, for a new conversion */
  unfold(): void;
}

const useIcon = (name: string) => `<svg class="i" aria-hidden="true"><use href="#${name}"/></svg>`;
const FOLD_ICON = '<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 12.5 10 7.5l5 5"/></svg>';
/** The longer side of the small picture, in pixels (shown at under half of it). */
const SIDE = 160;
const ROLL_MS = 400;

/** The small picture, with the number of the line over it and the mark of the end. */
function tile() {
  const el = document.createElement('span');
  el.className = 'cvp-tile';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<span class="cvp-tile-pic"></span><span class="cvp-tile-scan"></span><span class="cvp-tile-line"></span><span class="cvp-tile-mark"></span>';
  const [pic, , line, mark] = el.children as unknown as HTMLElement[];
  let last = 0;
  return {
    el,
    pic,
    show(now: TrayNow) {
      el.dataset.state = now.state;
      el.toggleAttribute('data-working', now.working);
      el.toggleAttribute('data-line', now.ahead > 0);
      if (now.ahead !== last) {
        // The place goes down: the number before leaves, and the new one comes after it
        const before = line.lastElementChild as HTMLElement | null;
        line.replaceChildren();
        if (now.ahead > 0) {
          const number = document.createElement('b');
          number.textContent = String(now.ahead);
          number.dataset.digits = String(number.textContent.length);
          if (before && last > now.ahead) {
            before.dataset.gone = '';
            number.dataset.came = '';
            line.append(before);
            window.setTimeout(() => before.remove(), ROLL_MS);
          }
          line.append(number);
        }
        last = now.ahead;
      }
      const icon = now.state === 'ready' ? useIcon('i-check') : now.state === 'failed' ? '<b>!</b>' : '';
      if (mark.dataset.state !== now.state) {
        mark.dataset.state = now.state;
        mark.innerHTML = icon;
      }
    },
  };
}

function bar() {
  const el = document.createElement('span');
  el.className = 'cvp-thin';
  const fill = document.createElement('span');
  el.append(fill);
  return {
    el,
    show(now: TrayNow) {
      el.toggleAttribute('data-on', now.share !== null);
      fill.style.transform = `scaleX(${now.share ?? 0})`;
    },
  };
}

export function makeTray(): Tray {
  const slip = document.createElement('section');
  slip.className = 'cvp-slip';
  slip.hidden = true;
  const big = tile();
  const words = document.createElement('p');
  const [title, text] = [document.createElement('strong'), document.createElement('span')];
  words.append(title, text);
  const acts = document.createElement('div');
  acts.className = 'cvp-slip-acts';
  const fold = button('', 'b ic cvp-slip-fold');
  fold.innerHTML = FOLD_ICON;
  fold.title = ct('fold');
  fold.setAttribute('aria-label', ct('fold'));
  const thin = bar();
  thin.el.setAttribute('role', 'progressbar');
  thin.el.setAttribute('aria-valuemin', '0');
  thin.el.setAttribute('aria-valuemax', '100');
  slip.append(big.el, words, acts, fold, thin.el);

  // Folded: a button of the menu band
  const small = button('', 'b cvp-small');
  small.hidden = true;
  const little = tile();
  const word = document.createElement('span');
  word.className = 'cvp-small-word';
  const littleThin = bar();
  small.append(little.el, word, littleThin.el);

  const said = document.createElement('p');
  said.className = 'vh cvp-said';
  said.setAttribute('role', 'status');

  const band = document.querySelector('.head');
  band?.insertBefore(small, band.querySelector(':scope > .exp'));
  document.body.append(slip, said);
  // (the app's messages show clear of the slip: style.css's --slip)
  new ResizeObserver(() => document.documentElement.style.setProperty('--slip', `${slip.offsetHeight && slip.offsetHeight + 8}px`)).observe(slip);

  fold.addEventListener('click', () => {
    slip.dataset.folded = small.dataset.folded = '';
    delete slip.dataset.asked;
    delete small.dataset.asked;
    small.focus();
  });
  small.addEventListener('click', () => {
    delete slip.dataset.folded;
    delete small.dataset.folded;
    // (asked for: it shows also where it folds by itself)
    slip.dataset.asked = small.dataset.asked = '';
    (acts.querySelector<HTMLElement>('.btn') ?? fold).focus();
  });

  let keys = '';
  return {
    show(now) {
      slip.hidden = small.hidden = !now;
      if (!now) {
        said.textContent = '';
        return;
      }
      slip.setAttribute('aria-label', now.name);
      slip.dataset.state = small.dataset.state = now.state;
      // (written only when they change: the slip is shown again at every answer of the service)
      if (title.textContent !== now.title) title.textContent = now.title;
      if (text.textContent !== now.text) text.textContent = now.text;
      if (said.textContent !== now.said) said.textContent = now.said;
      const label = `${ct('unfold')}: ${now.title}`;
      if (small.title !== label) {
        small.title = label;
        small.setAttribute('aria-label', label);
      }
      word.textContent = now.state === 'ready' ? now.title : '';
      for (const part of [big, little, thin, littleThin]) part.show(now);
      thin.el.setAttribute('aria-label', now.title);
      thin.el.setAttribute('aria-hidden', String(now.share === null));
      if (now.share === null) thin.el.removeAttribute('aria-valuenow');
      else thin.el.setAttribute('aria-valuenow', String(Math.round(now.share * 100)));
      const wanted = now.acts.map((act) => act.key).join();
      if (wanted === keys) return;
      keys = wanted;
      const held = acts.contains(document.activeElement);
      acts.replaceChildren(
        ...now.acts.map((act) => {
          const b = act.key === 'dismiss' ? button('', 'b ic') : act.key === 'tell' ? button(act.label, 'cv-tell-go') : button(act.label, act.primary ? 'btn primary' : 'btn');
          if (act.key === 'dismiss') {
            b.innerHTML = useIcon('i-close');
            b.title = act.label;
            b.setAttribute('aria-label', act.label);
          }
          b.dataset.act = act.key;
          b.addEventListener('click', act.run);
          return b;
        }),
      );
      if (held) (acts.querySelector<HTMLElement>('.btn') ?? fold).focus();
    },
    picture(from, icon) {
      for (const { pic } of [big, little]) {
        if (from instanceof HTMLCanvasElement) {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, SIDE / Math.max(from.width, from.height));
          [canvas.width, canvas.height] = [Math.max(1, Math.round(from.width * scale)), Math.max(1, Math.round(from.height * scale))];
          const pen = canvas.getContext('2d')!;
          pen.imageSmoothingQuality = 'high';
          pen.drawImage(from, 0, 0, canvas.width, canvas.height);
          pic.replaceChildren(canvas);
        } else if (from) pic.replaceChildren(from.cloneNode(true));
        else pic.innerHTML = icon;
        pic.dataset.kind = from instanceof HTMLCanvasElement ? 'page' : from ? 'sound' : 'none';
      }
    },
    unfold() {
      for (const el of [slip, small]) {
        delete el.dataset.folded;
        delete el.dataset.asked;
      }
    },
  };
}
