// Item L16, at the old address (moveOrigins.ts): Home's notice that the app is now at app.melodraft.com, with the way
// to take the scores, plugins and settings there. "Move" opens the new address, which says when it is ready; then this
// side sends it what it keeps (move.ts), to that window only and only at the new address exactly. Where that does not
// work, "Download a file" saves the same in a file to choose there. Nothing here is deleted, and the address does not
// send anyone away: its cross hides the notice, and the app goes on working here.
import './move.css';
import { t } from './i18n';
import { FILE_NAME, MESSAGE, packAll, toFile } from './move';
import { MOVE_HASH, NEW_ORIGIN } from './moveOrigins';

const HIDDEN_STORE = 'leve.moveNotice';
const TARGET = `${NEW_ORIGIN}/${MOVE_HASH}`;
/** How long the new window has to say it is ready */
const WAIT_MS = 20_000;

const svgIcon = (id: string): SVGSVGElement => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<use href="#${id}" />`;
  return svg;
};

function button(text: string, className: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = text;
  return b;
}

/** Puts the notice under Home's heading, unless its cross hid it */
export function showMoveNotice(): void {
  try {
    if (localStorage.getItem(HIDDEN_STORE)) return;
  } catch {
    // (no storage: shown each visit)
  }
  const heading = document.querySelector('.home-in[data-home="scores"] .hd');
  if (!heading || document.querySelector('.mv-strip')) return;

  const strip = document.createElement('section');
  strip.className = 'mv-strip';
  strip.setAttribute('aria-labelledby', 'mv-strip-h');
  const title = document.createElement('h2');
  title.id = 'mv-strip-h';
  title.textContent = t('moveOutTitle');
  const say = document.createElement('p');
  say.setAttribute('role', 'status');
  say.textContent = t('moveOutText');
  const move = button(t('moveOutGo'), 'btn primary');
  const save = button(t('moveOutFile'), 'btn');
  const open = document.createElement('a');
  open.className = 'mv-link';
  open.href = TARGET;
  open.target = '_blank';
  open.rel = 'noopener';
  open.textContent = t('moveOutOpen');
  open.hidden = true;
  const hide = document.createElement('button');
  hide.type = 'button';
  hide.className = 'b ic';
  hide.setAttribute('aria-label', t('moveOutHide'));
  hide.title = t('moveOutHide');
  hide.append(svgIcon('i-close'));
  const words = document.createElement('div');
  words.className = 'mv-words';
  words.append(title, say);
  const actions = document.createElement('div');
  actions.className = 'mv-act';
  actions.append(move, save, open);
  // (the words and the buttons share a line where there is room for both, and the buttons go under them where not)
  const body = document.createElement('div');
  body.className = 'mv-body';
  body.append(words, actions);
  strip.append(body, hide);
  heading.after(strip);

  hide.addEventListener('click', () => {
    try {
      localStorage.setItem(HIDDEN_STORE, '1');
    } catch {
      // (hidden for this visit)
    }
    strip.remove();
    document.getElementById('new-score')?.focus();
  });

  // The window of the new address, while it is being sent to
  let target: Window | null = null;
  let waiting = 0;
  const failed = (text: string) => {
    clearTimeout(waiting);
    target = null;
    move.disabled = false;
    say.textContent = text;
    save.classList.add('primary');
    move.classList.remove('primary');
  };
  window.addEventListener('message', (event) => {
    if (event.origin !== NEW_ORIGIN || !target || event.source !== target) return;
    const message = event.data as Record<string, unknown> | null;
    const kind = message?.[MESSAGE];
    if (kind === 'ready') {
      clearTimeout(waiting);
      const to = target;
      void packAll().then(
        (data) => to.postMessage({ [MESSAGE]: 'data', data }, NEW_ORIGIN),
        (error: unknown) => {
          console.warn('the scores could not be read here:', error);
          failed(t('moveOutNoAnswer'));
        },
      );
    } else if (kind === 'done') {
      clearTimeout(waiting);
      target = null;
      move.disabled = false;
      say.textContent = t('moveOutDone');
      open.hidden = false;
    } else if (kind === 'failed') {
      failed(t('moveOutNoRoom'));
    }
  });

  move.addEventListener('click', () => {
    // (opened at once, in the click: a window opened later is blocked)
    target = window.open(TARGET, '_blank');
    if (!target) {
      failed(t('moveOutNoAnswer'));
      return;
    }
    move.disabled = true;
    say.textContent = t('moveOutMoving');
    clearTimeout(waiting);
    waiting = window.setTimeout(() => failed(t('moveOutNoAnswer')), WAIT_MS);
  });

  save.addEventListener('click', async () => {
    save.disabled = true;
    try {
      const url = URL.createObjectURL(toFile(await packAll()));
      const link = document.createElement('a');
      link.href = url;
      link.download = FILE_NAME;
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 120_000);
      say.textContent = t('moveOutSaved', FILE_NAME);
      open.hidden = false;
    } finally {
      save.disabled = false;
    }
  });
}
