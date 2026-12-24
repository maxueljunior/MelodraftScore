// Item L29 of docs/LEVE.md: the slip that stays while it is true, over Home and the score and not as a dialog, since what is
// open goes on: the engine has not arrived yet, did not come or did not start, or this page is of a version the site no
// longer has (a page left open while a new one was published asks for pieces that are gone, and only loading it again
// brings them). It does not load the page by itself, as something may be open: only once, while the engine has not come and
// nobody has done anything in the page. The app's other messages show clear of it (style.css's --notice).
import type { EngineClient } from './engineClient';
import { staying } from './fetchAgain';
import { t } from './i18n';
import { appChanged, type PieceNews } from './pieces';

export interface NoticeHost {
  engine: EngineClient;
  /** The app's passing message, or the one shown now taken away. */
  tell(text: string): void;
  untell(texts: string[]): void;
  /** The engine is asked for again, or did not come: for the status line. */
  engineAsked(coming: boolean): void;
  /** Keeps the changes of the score shown, before the page loads again. */
  keep(): Promise<void>;
  /** Takes the focus the slip had. */
  focus(): void;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const slip = $('notice');
const go = $<HTMLButtonElement>('notice-go');
const later = $<HTMLButtonElement>('notice-close');
let host: NoticeHost;
/** What the slip shown is about: the engine's goes when it arrives, and the version's when a piece comes after all. */
let about: 'engine' | 'version' | null = null;

function show(what: 'engine' | 'version', head: string, hint: string, act?: [name: string, run: () => void]): void {
  const focused = slip.contains(document.activeElement);
  about = what;
  $('notice-text').textContent = head;
  $('notice-hint').textContent = hint;
  // (nothing to press: the band says that it is trying)
  slip.toggleAttribute('data-busy', !act);
  if (act) {
    go.textContent = act[0];
    go.onclick = act[1];
  }
  later.hidden = what !== 'version';
  slip.hidden = false;
  if (focused && !act) host.focus();
}
function hide(what: 'engine' | 'version'): void {
  if (about !== what) return;
  const focused = slip.contains(document.activeElement);
  about = null;
  slip.hidden = true;
  if (focused) host.focus();
}

/** The page loaded again: the copy of the changes first (Preferences > Save & publish), and the browser itself asks when a
 *  score is not saved. */
const reload = () => void host.keep().finally(() => location.reload());
const version = () => show('version', t('updated'), t('updatedHint'), [t('reloadPage'), reload]);

/** The version this browser tab was loaded again for. */
const LOADED_FOR = 'leve.newer';
/** A file was dropped on the page: the one thing to be done in it with no click or key. */
let dropped = false;
const touched = (): boolean => dropped || navigator.userActivation?.hasBeenActive !== false;
/** The engine has not come. It may be this page that is of another day, with the engine of its version gone: as nothing opens
 *  without the engine, a page nobody touched loads the new version by itself, once. */
async function engineGone(): Promise<void> {
  const newer = await appChanged();
  // (a page being left is not brought back)
  await staying();
  if (!newer || about !== 'engine') return;
  try {
    if (!touched() && sessionStorage.getItem(LOADED_FOR) !== newer) {
      sessionStorage.setItem(LOADED_FOR, newer);
      location.reload();
      return;
    }
  } catch {
    // (a browser that keeps nothing here could load it over and over: the slip says it)
  }
  version();
}

/** Whether the slip already says that the engine is not here. */
export const engineAwaited = (): boolean => about === 'engine';

/** The engine that came and did not start (a browser without what it needs, or without memory for it). */
export const engineBroken = (): void => show('engine', t('engineBroken'), t('engineFailedHint'), [t('reloadPage'), reload]);

/** News of a piece of the app someone asked for (pieces.ts), or of a file the engine needed later. */
export async function pieceNews(news: PieceNews): Promise<void> {
  const said = [t('partWaiting'), t('partMissing')];
  if (news === 'here') {
    host.untell(said);
    hide('version');
    return;
  }
  // (the slip says it already)
  if (about === 'version') return;
  host.tell(said[news === 'waiting' ? 0 : 1]);
  if (!(await appChanged())) return;
  host.untell(said);
  version();
}

/** How long the engine may be late before the slip says so: most of what is missing is there at the second try. */
const LATE_MS = 2000;
export function startNotices(from: NoticeHost): void {
  host = from;
  later.addEventListener('click', () => hide('version'));
  addEventListener('drop', () => (dropped = true), true);
  new ResizeObserver(() => document.documentElement.style.setProperty('--notice', `${slip.offsetHeight && slip.offsetHeight + 8}px`)).observe(slip);
  let timer = 0;
  const late = () => {
    show('engine', t('engineLate'), t('engineLateHint'));
    void engineGone();
  };
  host.engine.onStart = (news) => {
    if (news === 'waiting') {
      if (about === 'engine') void engineGone();
      timer ||= window.setTimeout(async () => {
        await staying();
        // (it may have come, or been given up, meanwhile)
        if (timer && !about) late();
      }, LATE_MS);
      return;
    }
    clearTimeout(timer);
    timer = 0;
    if (news === 'here') {
      hide('engine');
      hide('version');
      return;
    }
    host.engineAsked(false);
    if (about === 'version') return;
    show('engine', t('engineMissing'), t('engineMissingHint'), [
      t('tryAgain'),
      () => {
        host.engineAsked(true);
        late();
        host.engine.begin();
      },
    ]);
  };
  host.engine.onMissing = () => void pieceNews('missing');
}
