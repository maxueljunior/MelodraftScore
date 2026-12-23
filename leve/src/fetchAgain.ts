// Item L29 of docs/LEVE.md: a download that is asked for again when it does not come. While a new version is being
// published, Cloudflare Pages answers 404 to some of its files (guard.ts), and a network that drops does no better. So
// what the app downloads once it is open is asked for a few times, with a longer wait before each, and then given up, for
// the caller to say so. (What the page and the engine need to start is waited for longer: guard.ts and engineClient.ts.)
import type { Guard } from './guard';

/** The waits before each new try, in milliseconds, for what someone is waiting for with the app open: 6 s in all. */
export const TRY_AGAIN_MS: readonly number[] = [500, 1500, 4000];
/** Said when it is still not here this long after the first miss: most is there at the second try, and an iPhone's Safari
 *  refuses everything, with no word of it, once the page begins to be left (guard.ts). */
export const TELL_AFTER_MS = 1000;

/** A file that did not come: `status` is the server's answer, 0 when there was none. */
export class NotArrived extends Error {
  readonly status: number;
  constructor(url: string, status: number) {
    super(`could not download ${url.replace(/^[a-z]+:\/\/[^/]+\//i, '')} (${status || 'no answer'})`);
    this.status = status;
  }
}

/** With no network at all, waiting a few seconds changes nothing. */
export const offline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Downloads `url` once and gives what `read` takes from the answer. A page of error is never taken for the file, and an
 *  answer that stops half way (a TypeError, as no answer at all) is no file either. */
export async function fetchOnce<T>(url: string, read: (response: Response) => Promise<T>, init?: RequestInit): Promise<T> {
  let status = 0;
  try {
    const response = await fetch(url, init);
    status = response.status;
    if (response.ok) return await read(response);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
  }
  throw new NotArrived(url, status);
}

/** A page being left gives up what was on its way: nothing is missing then (guard.ts; a worker is not told, and ends with it). */
export const staying = async (): Promise<void> => {
  if (typeof window !== 'undefined') await (window as { leveGuard?: Guard }).leveGuard?.staying();
};

/** `get`, and again after each of the waits while what it downloads does not come. `waiting` is told once, if it takes long. */
export async function again<T>(get: () => Promise<T>, waiting?: () => void): Promise<T> {
  let telling: ReturnType<typeof setTimeout> | undefined;
  try {
    for (let tries = 0; ; tries += 1) {
      try {
        return await get();
      } catch (error) {
        if (!(error instanceof NotArrived)) throw error;
        await staying();
        if (tries >= TRY_AGAIN_MS.length || offline()) throw error;
      }
      if (waiting) telling ??= setTimeout(waiting, TELL_AFTER_MS);
      await new Promise((resolve) => setTimeout(resolve, TRY_AGAIN_MS[tries]));
    }
  } finally {
    clearTimeout(telling);
  }
}

export const fetchAgain = <T>(url: string, read: (response: Response) => Promise<T>, init?: RequestInit, waiting?: () => void): Promise<T> =>
  again(() => fetchOnce(url, read, init), waiting);

/** Has `urls` in the browser's cache, each asked for again when it does not come, before something that asks only once
 *  takes them from there: an import(), which a browser remembers as failed for as long as the page or the worker lives
 *  (Safari always, Chrome and Firefox until version 156 and 155). */
export const fetchFirst = (urls: string[], waiting?: () => void): Promise<unknown> =>
  Promise.all(urls.map((url) => fetchAgain(url, async (response) => void (await response.arrayBuffer()), undefined, waiting)));
