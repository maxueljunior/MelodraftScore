// Item L16, at the new address (moveOrigins.ts): the page that takes in the scores, plugins and settings of the old
// one. boot.ts runs it before the app when the address ends in #move, so the app then reads them as its own. The old
// address opens this page and sends them by a message (moveOut.ts); this side answers only the window that opened it,
// and only when that window is at the old address exactly. Or the person chooses here the file the old address
// downloaded. Either way only what is missing is added (move.ts).
import './move.css';
import { langTag, t } from './i18n';
import { MESSAGE, FILE_NAME, addMissing, checkMoved, fromFile, type Added, type Moved } from './move';
import { MOVE_HASH, OLD_ORIGIN } from './moveOrigins';

/** How long the old window has to answer before the page says so (it keeps listening) */
const WAIT_MS = 15_000;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

/** Shows the page and resolves when the person goes on to the app: true when something was added. With `file` (the
 *  file chosen in the app's own Open, as the app installed on an iPhone, which has no address to type, can do), it
 *  reads that one at once and waits for no window. */
export function takeIn(file?: File): Promise<boolean> {
  document.documentElement.lang = langTag;
  const app = document.getElementById('app');
  app?.setAttribute('inert', '');

  const logo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  logo.setAttribute('class', 'i');
  logo.setAttribute('aria-hidden', 'true');
  logo.innerHTML = '<use href="#i-logo" />';
  const heading = element('h1', { className: 'disp', id: 'mv-h', textContent: t('moveInTitle') });
  const say = element('p', { className: 'mv-say' });
  say.setAttribute('role', 'status');
  const added = element('dl', { className: 'mv-added', hidden: true });
  // (no filter of types: iOS greys out a suffix it does not know, and the file is checked by what it holds, not its name)
  const input = element('input', { type: 'file', hidden: true });
  const choose = element('button', { type: 'button', className: 'btn', textContent: t('moveInChoose') });
  const go = element('button', { type: 'button', className: 'btn', textContent: t('moveInOpen') });
  const page = element(
    'section',
    { className: 'mv' },
    element('div', { className: 'mv-in' }, element('span', { className: 'mv-logo ink-island' }, logo), heading, say, added, element('div', { className: 'mv-act' }, choose, go), input),
  );
  page.setAttribute('aria-labelledby', 'mv-h');
  document.body.append(page);

  const opener = file ? null : (window.opener as Window | null);
  let busy = false;
  let done = false;
  const show = (text: string) => {
    say.textContent = text;
  };
  show(opener || file ? t('moveInWaiting') : t('moveInFile', FILE_NAME));
  // (the file is the way when no window sends them: its button is then the page's action)
  if (!opener && !file) choose.classList.add('primary');
  const waiting = opener
    ? setTimeout(() => {
        if (busy || done) return;
        show(t('moveInNoAnswer', FILE_NAME));
        choose.classList.add('primary');
      }, WAIT_MS)
    : 0;

  const finished = (counts: Added) => {
    done = true;
    clearTimeout(waiting);
    show(t('moveInDone'));
    const rows: [keyof Added, Parameters<typeof t>[0]][] = [
      ['scores', 'moveInScores'],
      ['copies', 'moveInCopies'],
      ['plugins', 'moveInPlugins'],
      ['settings', 'moveInSettings'],
    ];
    added.replaceChildren(...rows.map(([key, label]) => element('div', {}, element('dt', { textContent: t(label) }), element('dd', { textContent: String(counts[key]) }))));
    added.hidden = false;
    choose.classList.remove('primary');
    go.classList.add('primary');
    go.focus();
  };

  /** Adds what came; the counts, or null when it could not be kept */
  const keep = async (moved: Moved): Promise<Added | null> => {
    busy = true;
    choose.disabled = go.disabled = true;
    show(t('moveInKeeping'));
    let counts: Added | null = null;
    try {
      counts = await addMissing(moved);
    } catch (error) {
      console.warn('the scores could not be kept here:', error);
    }
    busy = false;
    choose.disabled = go.disabled = false;
    if (counts) finished(counts);
    else show(t('moveInFailed'));
    return counts;
  };

  // The old window: it answers "ready" with what it keeps
  const listen = async (event: MessageEvent) => {
    if (event.origin !== OLD_ORIGIN || event.source !== opener || busy || done) return;
    const message = event.data as Record<string, unknown> | null;
    if (!message || message[MESSAGE] !== 'data') return;
    const moved = checkMoved(message.data);
    if (!moved) return;
    const counts = await keep(moved);
    opener?.postMessage(counts ? { [MESSAGE]: 'done', added: counts } : { [MESSAGE]: 'failed' }, OLD_ORIGIN);
  };
  const onMessage = (event: MessageEvent) => void listen(event);
  window.addEventListener('message', onMessage);
  try {
    opener?.postMessage({ [MESSAGE]: 'ready' }, OLD_ORIGIN);
  } catch {
    // (an opener the browser will not let this page talk to: the file is the way)
  }

  // The file, chosen or dropped on the page
  const fromChosen = async (chosen: File | undefined) => {
    if (!chosen || busy) return;
    const moved = await fromFile(chosen);
    if (!moved) {
      show(t('moveInBadFile', FILE_NAME));
      return;
    }
    await keep(moved);
  };
  choose.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    void fromChosen(input.files?.[0]);
    input.value = '';
  });
  // (the app under the page, when it runs, does not take the keys nor the file dropped here)
  page.addEventListener('keydown', (event) => event.stopPropagation());
  page.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
  });
  page.addEventListener('drop', (event) => {
    event.preventDefault();
    event.stopPropagation();
    void fromChosen(event.dataTransfer?.files[0]);
  });

  if (file) void fromChosen(file);

  return new Promise((resolve) => {
    go.addEventListener('click', () => {
      clearTimeout(waiting);
      window.removeEventListener('message', onMessage);
      page.remove();
      app?.removeAttribute('inert');
      if (location.hash === MOVE_HASH) history.replaceState(history.state, '', location.pathname + location.search);
      resolve(done);
    });
  });
}
