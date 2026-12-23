// The new address receives what the old one kept (item L16 of docs/LEVE.md). Opened by the old one's notice (moving.ts)
// at #bring, the page does not start the app: it asks the window that opened it for the data, checks it, adds what is
// missing here and says so; the app then starts with it. A message counts only from that window and from the old
// address exactly. The file the old address downloads is taken here too, and by File > Open in the app (bringFile).
import './moving.css';
import { ask, button } from './dialog';
import { KEPT_SUFFIX, OLD_ADDRESS, moveMessage, type MoveMessage } from './addresses';
import { setAccept } from './fileAccept';
import { langTag, t } from './i18n';
import { addKept, isEmpty, pluginUnit, readKept, type Added, type KeptData } from './keptData';
import { counted, mt } from './movingTexts';

const listOf = (items: string[]): string => new Intl.ListFormat(langTag).format(items);

/** How long the old address may take to answer, and then to send. */
const ANSWER_MS = 10_000;
const SEND_MS = 120_000;

/** Reads the data, or null when it is not what the app writes. */
function read(bytes: ArrayBuffer): KeptData | null {
  try {
    return readKept(new Uint8Array(bytes));
  } catch (error) {
    console.warn('what arrived was refused:', error);
    return null;
  }
}
/** Adds it, or null when the browser refuses. */
async function add(data: KeptData): Promise<Added | null> {
  try {
    return await addKept(data);
  } catch (error) {
    console.warn('what arrived could not be kept:', error);
    return null;
  }
}

/** The page at #bring. */
export function startBring(): void {
  // (item L29: from here on the page's guard does not load it again)
  window.leveGuard?.started();
  document.documentElement.lang = langTag;
  document.getElementById('app')?.remove();
  const main = document.createElement('main');
  main.className = 'mv-page';
  const card = document.createElement('div');
  card.className = 'mv-card';
  const brand = document.createElement('p');
  brand.className = 'mv-brand';
  brand.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-logo"/></svg>';
  brand.append('Melodraft');
  const heading = document.createElement('h1');
  heading.tabIndex = -1;
  const body = document.createElement('div');
  body.className = 'mv-body';
  const foot = document.createElement('div');
  foot.className = 'mv-do';
  card.append(brand, heading, body, foot);
  main.append(card);
  document.body.prepend(main);

  const paragraph = (text: string): HTMLParagraphElement => {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  };
  const show = (title: string, content: HTMLElement[], buttons: HTMLElement[]) => {
    heading.textContent = title;
    body.replaceChildren(...content);
    foot.replaceChildren(...buttons);
    foot.hidden = !buttons.length;
  };
  /** The app, without #bring: a page loaded again does not ask for the data again. */
  const start = () => {
    history.replaceState(null, '', location.pathname);
    location.reload();
  };
  const openApp = (): HTMLButtonElement => {
    const b = button(mt('openApp'), 'btn primary');
    b.addEventListener('click', start);
    return b;
  };
  const openApart = (): HTMLButtonElement => {
    const b = openApp();
    b.className = 'btn';
    return b;
  };

  const input = document.createElement('input');
  input.type = 'file';
  input.hidden = true;
  setAccept(input, [KEPT_SUFFIX]);
  main.append(input);
  const choose = (): HTMLButtonElement => {
    const b = button(mt('choose'), 'btn primary');
    b.addEventListener('click', () => input.click());
    return b;
  };
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    settled = true;
    clearTimeout(timer);
    void file.arrayBuffer().then(receive, () => receive(new ArrayBuffer(0)));
  });

  const showFailed = () => {
    show(mt('failTitle'), [paragraph(mt('failText'))], [choose(), openApart()]);
    heading.focus();
  };
  const showBad = () => {
    show(mt('badTitle'), [paragraph(mt('badText'))], [choose(), openApart()]);
    heading.focus();
  };
  const showAdded = (added: Added) => {
    const items = counted(added);
    const list = document.createElement('ul');
    list.append(
      ...items.map((item) => {
        const li = document.createElement('li');
        li.textContent = item;
        return li;
      }),
    );
    const notes = [...(added.copies ? [mt('copiesNote')] : []), ...(added.noRoom ? [mt('noRoom')] : [])].map(paragraph);
    if (items.length) show(mt('doneTitle'), [list, ...notes, paragraph(mt('kept'))], [openApp()]);
    else show(mt('nothingTitle'), [paragraph(mt('nothingText')), ...notes], [openApp()]);
    heading.focus();
  };
  /** Takes the bytes in; whether they were. */
  async function receive(bytes: ArrayBuffer): Promise<boolean> {
    const data = read(bytes);
    if (!data) {
      showBad();
      return false;
    }
    const added = await add(data);
    if (!added) {
      show(mt('refusedTitle'), [paragraph(mt('refusedText'))], [choose(), openApart()]);
      heading.focus();
      return false;
    }
    history.replaceState(null, '', location.pathname);
    showAdded(added);
    return true;
  }

  const opener = window.opener as Window | null;
  let settled = false;
  let timer = 0;
  if (!opener) {
    showFailed();
    return;
  }
  const send = (message: MoveMessage) => opener.postMessage(message, OLD_ADDRESS);
  addEventListener('message', (event) => {
    if (settled) return;
    const message = moveMessage(event, opener, OLD_ADDRESS);
    if (message?.melodraft === 'coming') {
      clearTimeout(timer);
      timer = window.setTimeout(showFailed, SEND_MS);
    } else if (message?.melodraft === 'data') {
      settled = true;
      clearTimeout(timer);
      void receive(message.bytes).then((taken) => {
        send({ melodraft: taken ? 'done' : 'failed' });
        // (the app that starts here next has no tie to the other window)
        window.opener = null;
      });
    }
  });
  const progress = document.createElement('div');
  progress.className = 'dlg-progress';
  progress.dataset.busy = '';
  progress.setAttribute('aria-hidden', 'true');
  progress.append(document.createElement('span'));
  show(mt('waitTitle'), [paragraph(mt('waitText')), progress], []);
  timer = window.setTimeout(showFailed, ANSWER_MS);
  send({ melodraft: 'ready' });
}

/** What the app does around a file's data. */
export interface BringHost {
  /** Keeps what the window has not kept yet. */
  before(): void;
  /** Shows what was added: the recent scores, and the workspaces. */
  after(): Promise<void>;
}

/** The file the old address downloads, opened in the app: says what is in it, and adds it when the user says so. The
 *  settings of the window in use are read when a page starts, so it offers to load the page again. */
export async function bringFile(file: Blob, host: BringHost): Promise<void> {
  const ok = [{ label: 'OK', value: 'ok', primary: true }];
  const data = read(await file.arrayBuffer().catch(() => new ArrayBuffer(0)));
  if (!data) return void (await ask(mt('badTitle'), mt('badText'), ok));
  if (isEmpty(data)) return void (await ask(mt('nothingTitle'), mt('nothingText'), ok));
  const list = counted({ scores: data.recents.length, copies: data.copies.length, plugins: new Set(data.plugins.map((f) => pluginUnit(f.path))).size, settings: Object.keys(data.settings).length });
  const answer = await ask(mt('askTitle'), mt('askText', { list: listOf(list) }), [
    { label: t('cancel'), value: 'no' },
    { label: mt('bring'), value: 'yes', primary: true },
  ]);
  if (answer !== 'yes') return;
  host.before();
  const added = await add(data);
  await host.after();
  if (!added) return void (await ask(mt('refusedTitle'), mt('refusedText'), ok));
  const items = counted(added);
  if (!items.length) return void (await ask(mt('nothingTitle'), [mt('nothingText'), ...(added.noRoom ? [mt('noRoom')] : [])].join(' '), ok));
  const text = [`${listOf(items)}.`, mt('kept'), ...(added.noRoom ? [mt('noRoom')] : []), mt('reloadText')].join(' ');
  const next = await ask(mt('doneTitle'), text, [
    { label: mt('later'), value: 'later' },
    { label: mt('reload'), value: 'reload', primary: true },
  ]);
  if (next === 'reload') location.reload();
}
