// What Google Drive and OneDrive have in common (item L84c of docs/LEVE.md): the shape of a service, the ways it can fail,
// and the requests. cloudGoogle.ts and cloudMicrosoft.ts are the services, and cloud.ts is what the person sees.
//
// The leave to use the account (the token) is only in this page's memory: never kept in the browser, nor in an address, nor
// in an error. An error here says what kind it is, and never the name of a file nor what the service answered.
import type { CloudName } from './cloudConfig';

/** Where a score lives in a service. It is kept with a recent score and with a copy of auto save: the service's own id of the
 *  file, its name there, and which version of its content the page has (`rev`). Nothing about the account. */
export interface CloudPlace {
  service: CloudName;
  id: string;
  name: string;
  /** The version of the content, as the service names it: another one there means that the file changed. */
  rev: string;
  /** When that version was saved there. */
  modified: number;
}
export interface CloudFile extends CloudPlace {
  size: number;
}

/**
 * - `blocked`: the browser did not let the service's window open; `closed`: the person closed it; `refused`: no leave given;
 * - `cancelled`: the person gave up waiting here;
 * - `expired`: the leave is over, and asking for it again solves it;
 * - `offline`: no answer; `busy`: it answered, and cannot do it now (or not as expected);
 * - `full`: no room there; `gone`: the file is not there any more; `changed`: it has another version there (`file`);
 * - `locked`: the person can only read this file; `taken`: another file there has this name.
 */
export type CloudFailure = 'blocked' | 'closed' | 'refused' | 'cancelled' | 'expired' | 'offline' | 'busy' | 'full' | 'gone' | 'changed' | 'locked' | 'taken';
export class CloudError extends Error {
  readonly kind: CloudFailure;
  /** The version that is there, for `changed` */
  readonly file?: CloudFile;
  constructor(kind: CloudFailure, file?: CloudFile) {
    super(`cloud: ${kind}`);
    this.kind = kind;
    this.file = file;
  }
}

export interface CloudService {
  /** Downloads what the service needs before its window can open (only after the person chose the service). */
  prepare(): Promise<void>;
  /** Whether the page has leave now, renewed without a window where the service allows it. */
  ready(): Promise<boolean>;
  /** Asks for leave in the service's own window: in a click, with nothing waited for in between, or the browser blocks it.
   *  `away`: the window may have been closed (only Google tells), and the person may want it again. */
  connect(signal: AbortSignal, away: () => void): Promise<void>;
  /** The leave is not good any more (it was refused in the middle of something). */
  expire(): void;
  /** Gives the leave back and forgets it. */
  disconnect(): Promise<void>;
  /** The files the app may see, the last changed first. */
  list(): Promise<CloudFile[]>;
  /** The file as it is there now. */
  look(id: string): Promise<CloudFile>;
  read(id: string): Promise<{ file: CloudFile; bytes: ArrayBuffer }>;
  /** A new file in the Melodraft folder; `taken` if there is one with this name. */
  create(name: string, bytes: Uint8Array): Promise<CloudFile>;
  /** The same file with other content, only if it still has the version of `place`; else `changed`. The file there is whole at
   *  every moment: the old content, or the new one. */
  replace(place: CloudPlace, bytes: Uint8Array): Promise<CloudFile>;
  /** The names in the Melodraft folder, for a new one to be free. */
  names(): Promise<string[]>;
  /** The service's own window to choose a file, where it has one; null when the person gives up. */
  choose?(language: string): Promise<string | null>;
}

/** The waits before asking again when the service is too busy (429 and 5xx), as both services ask for. */
export const BUSY_MS: readonly number[] = [1000, 2000, 4000];
/** How long a request may take: this, and as long as a very slow connection (20 KB/s) needs for what it carries. */
const ANSWER_MS = 30_000;
const SLOW_BYTES_PER_MS = 20;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** One request. No answer, or one cut half way, is `offline`. */
export async function ask(url: string, init: RequestInit = {}, bytes = 0): Promise<Response> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), ANSWER_MS + bytes / SLOW_BYTES_PER_MS);
  try {
    // (no cookie and no address of ours goes with it; and never from the browser's cache, which could have an old version)
    const response = await fetch(url, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', ...init, signal: abort.signal });
    // (read here, so that the time counts for the whole answer)
    const body = await response.arrayBuffer();
    return new Response(response.status === 204 || response.status === 304 ? null : body, { status: response.status, headers: response.headers });
  } catch {
    throw new CloudError('offline');
  } finally {
    clearTimeout(timer);
  }
}

/** `send`, asked again while the service is too busy. Any other answer is the caller's to read. */
export async function patiently(send: () => Promise<Response>, busy: (response: Response) => boolean | Promise<boolean> = tooBusy): Promise<Response> {
  for (let tries = 0; ; tries += 1) {
    const response = await send();
    if (!(await busy(response.clone()))) return response;
    if (tries >= BUSY_MS.length) throw new CloudError('busy');
    await wait(BUSY_MS[tries]);
  }
}
export const tooBusy = (response: Response): boolean => response.status === 429 || response.status >= 500 && response.status !== 507;

export async function jsonOf<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    throw new CloudError('busy');
  }
}

/** A name both services take, and that is still one when downloaded to a computer. */
export function safeName(title: string): string {
  const name = title.replace(/["*:<>?/\\|\u0000-\u001f]/g, '-').replace(/^[\s~]+|[\s.]+$/g, '').slice(0, 180).trim();
  return name || 'Melodraft';
}
/** "<title>.mscz", or with the first number that no file of `names` has ("<title> 2.mscz"); capitals make no difference. */
export function freeName(title: string, names: Iterable<string>): string {
  const taken = new Set([...names].map((name) => name.normalize('NFC').toLowerCase()));
  const base = safeName(title);
  for (let n = 1; ; n += 1) {
    const name = `${base}${n > 1 ? ` ${n}` : ''}.mscz`;
    if (!taken.has(name.normalize('NFC').toLowerCase())) return name;
  }
}
