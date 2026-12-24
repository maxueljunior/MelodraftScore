// The notice at the old address (item L16 of docs/LEVE.md): the app moved, and a button takes what this browser keeps to
// the new address. The click opens the new one in another window (bring.ts), which says it is ready; this page then
// sends it the data, and the new one adds what it has not got and says it is done. Each side only listens to the other
// window at its exact address, and only sends to that address (addresses.ts's moveMessage). The app sets no COOP
// header, so the two windows keep their link; where they do not (the app installed on an iPhone, a browser that blocks
// the window), the same data is downloaded as a file, which File > Open takes at the new address. Nothing is deleted
// here, and nothing is sent anywhere else.
import './moving.css';
import { button } from './dialog';
import { BRING, NEW_ADDRESS, moveMessage, type MoveMessage } from './addresses';
import { gather, gatherSettings, keptFileName, packKept } from './keptData';
import { mt } from './movingTexts';

export interface MovingHost {
  /** Home's heading, which the notice goes under, and its line of links, where its own goes once it is closed. */
  heading: HTMLElement;
  links: HTMLElement;
  /** The name of Home's button that opens a file. */
  openLabel: string;
  /** Has the app keep what it has not kept yet (the window's layout, a copy of each score with changes), and gives the
   *  names of the scores whose changes have no copy. */
  keep(): Promise<string[]>;
  download(name: string, bytes: Uint8Array): void;
}

const NOTICE_STORE = 'leve.moveNotice';
/** How long the new address may take to start before the notice offers the file. */
const ANSWER_MS = 30_000;
/** The settings that a visit leaves by itself: with nothing more, there is nothing to take. */
const TRIVIAL = new Set(['leve.guide', 'leve.support', 'leve.noteInputTipHidden', 'leve.workspaces']);

function closedBefore(): boolean {
  try {
    return localStorage.getItem(NOTICE_STORE) === 'closed';
  } catch {
    return false;
  }
}
function keepClosed(closed: boolean): void {
  try {
    if (closed) localStorage.setItem(NOTICE_STORE, 'closed');
    else localStorage.removeItem(NOTICE_STORE);
  } catch {
    // (no storage here: closed for this visit)
  }
}

async function nothingKept(): Promise<boolean> {
  const [{ readRecents }, { readAutosaves }, { installedFiles }] = await Promise.all([import('./recent'), import('./autosave'), import('./userPlugins')]);
  try {
    if ((await readRecents()).length || (await readAutosaves()).length || (await installedFiles()).length) return false;
  } catch {
    // (not known: the notice offers to take what there is, and says so when it cannot be read)
    return false;
  }
  try {
    return Object.keys(gatherSettings(localStorage)).every((key) => TRIVIAL.has(key));
  } catch {
    return true;
  }
}

/** The app opened from an iPhone's or iPad's Home Screen: it keeps its scores apart from Safari, and a window it opens is
 *  Safari's. Only Safari there has this property. */
const installedOnIos = (): boolean => (navigator as { standalone?: boolean }).standalone === true;

export async function showMoveNotice(host: MovingHost): Promise<void> {
  const empty = await nothingKept();
  const installed = installedOnIos();

  const notice = document.createElement('section');
  notice.className = 'mv';
  notice.setAttribute('aria-labelledby', 'mv-title');
  const title = document.createElement('h2');
  title.id = 'mv-title';
  title.textContent = mt('title');
  const text = document.createElement('p');
  text.textContent = mt(empty ? 'textEmpty' : installed ? 'textInstalled' : 'text');
  const close = button('', 'b ic');
  close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close"/></svg>';
  close.setAttribute('aria-label', mt('hide'));
  close.title = mt('hide');
  const actions = document.createElement('div');
  actions.className = 'mv-do';
  const take = button(mt(empty ? 'openNew' : 'take'), 'btn primary');
  const download = button(mt('download'), installed ? 'btn primary' : 'btn');
  if (!installed || empty) actions.append(take);
  if (!empty) actions.append(download);
  const status = document.createElement('p');
  status.className = 'mv-status';
  status.setAttribute('role', 'status');
  notice.append(title, close, text, actions, status);

  // Closed, the notice does not come back by itself; a link at the foot of Home opens it again
  const again = button(mt('again'), 'mv-again');
  const show = (open: boolean) => {
    notice.hidden = !open;
    again.hidden = open;
  };
  close.addEventListener('click', () => {
    keepClosed(true);
    show(false);
    again.focus();
  });
  again.addEventListener('click', () => {
    keepClosed(false);
    show(true);
    (actions.firstElementChild as HTMLElement).focus();
    notice.scrollIntoView({ block: 'nearest' });
  });
  show(!closedBefore());
  host.heading.after(notice);
  host.links.append(again);

  const pack = async (): Promise<{ bytes: Uint8Array<ArrayBuffer>; left: string[] }> => {
    const unsaved = await host.keep();
    const { data, unread } = await gather();
    const left = [...(unread.length ? [mt('unread', { names: unread.join(', ') })] : []), ...(unsaved.length ? [mt('unsaved', { names: unsaved.join(', ') })] : [])];
    return { bytes: await packKept(data), left };
  };
  const say = (...lines: string[]) => {
    status.textContent = lines.join(' ');
  };
  const busy = (on: boolean) => {
    for (const b of [take, download]) {
      b.setAttribute('aria-disabled', String(on));
      if (on) b.setAttribute('aria-busy', 'true');
      else b.removeAttribute('aria-busy');
    }
  };

  let stop: (() => void) | null = null;
  take.addEventListener('click', () => {
    if (take.getAttribute('aria-disabled') === 'true') return;
    stop?.();
    // (at once: a browser only lets a click open a window)
    const other = window.open(`${NEW_ADDRESS}/${BRING}`, '_blank');
    if (!other) {
      say(mt('blocked'));
      return;
    }
    busy(true);
    say(mt('sending'));
    let left: string[] = [];
    // (begun while the other window starts; made again if that one is loaded again, since the bytes go with the message)
    let packed: ReturnType<typeof pack> | null = pack();
    packed.catch(() => {});
    const send = (message: MoveMessage, transfer: Transferable[] = []) => other.postMessage(message, { targetOrigin: NEW_ADDRESS, transfer });
    const onMessage = (event: MessageEvent) => {
      const message = moveMessage(event, other, NEW_ADDRESS);
      if (message?.melodraft === 'ready') {
        clearTimeout(late);
        send({ melodraft: 'coming' });
        const ready = packed ?? pack();
        packed = null;
        ready.then(
          (made) => {
            left = made.left;
            send({ melodraft: 'data', bytes: made.bytes.buffer }, [made.bytes.buffer]);
          },
          (error: unknown) => {
            console.error('the kept data could not be read:', error);
            end(mt('packFailed'));
          },
        );
      } else if (message?.melodraft === 'done') end(mt('sent'), ...left);
      else if (message?.melodraft === 'failed') end(mt('refusedThere'));
    };
    const late = window.setTimeout(() => {
      // (it is still listened to: a slow network may only be late)
      busy(false);
      say(mt('silent'));
    }, ANSWER_MS);
    const watch = window.setInterval(() => {
      if (other.closed) end(mt('closed'));
    }, 1000);
    stop = () => {
      stop = null;
      clearTimeout(late);
      clearInterval(watch);
      removeEventListener('message', onMessage);
    };
    const end = (...lines: string[]) => {
      stop?.();
      busy(false);
      say(...lines);
    };
    addEventListener('message', onMessage);
  });

  download.addEventListener('click', () => {
    if (download.getAttribute('aria-disabled') === 'true') return;
    busy(true);
    pack()
      .then(
        ({ bytes, left }) => {
          const file = keptFileName(new Date());
          host.download(file, bytes);
          say(mt('downloaded', { file, open: host.openLabel }), ...left);
        },
        (error: unknown) => {
          console.error('the kept data could not be read:', error);
          say(mt('packFailed'));
        },
      )
      .finally(() => busy(false));
  });
}
