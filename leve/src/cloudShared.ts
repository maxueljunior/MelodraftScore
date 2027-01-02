// What Google Drive and OneDrive have in common (item L84c of docs/LEVE.md): the shape of a service, the ways it can fail,
// and the requests. cloudGoogle.ts and cloudMicrosoft.ts are the services, and cloud.ts is what the person sees.
//
// The leave to use the account (the token) is in this page's memory and in this tab's sessionStorage, so that loading the page
// again does not ask for it again (item L86): never in localStorage nor in IndexedDB, where it would be left for the next
// person at a shared computer, nor in an address, nor in an error. An error here says what kind it is, and never the name of a
// file nor what the service answered.
import { cloudIds, usedClouds, type CloudName } from './cloudConfig';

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
  /** Forgets the leave, here and in this tab's storage. */
  forget(): void;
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

/** What a service gave: the leave and its end, and, only from Microsoft, what renews it without a window and the end of that */
export interface Leave {
  token: string;
  until: number;
  renewal: string;
  renewalUntil: number;
}
export const NO_LEAVE: Leave = { token: '', until: 0, renewal: '', renewalUntil: 0 };
/** No leave lasts longer than this: an hour or so, and Microsoft's renewal a day, counted from the window */
export const DAY_MS = 24 * 60 * 60 * 1000;
/** How long before its end a leave counts as over: what starts with it has to finish with it. */
export const MARGIN_MS = 60_000;

const LEAVE = 'leve.cloudLeave';
const leaveKey = (service: CloudName) => `${LEAVE}.${service}`;
export function dropLeave(service: CloudName): void {
  try {
    sessionStorage.removeItem(leaveKey(service));
  } catch {
    // (no storage here: nothing was kept)
  }
}
/** Keeps the leave for as long as this tab is open. A browser that gives no storage has it in the page's memory alone. */
export function keepLeave(service: CloudName, { token, until, renewal, renewalUntil }: Leave): void {
  try {
    sessionStorage.setItem(leaveKey(service), JSON.stringify({ client: cloudIds()[service].client, token, until, renewal, renewalUntil }));
  } catch {
    // (and not an older one in its place)
    dropLeave(service);
  }
}
/** The leave this tab kept. What is over, broken, of another registration, or of a service turned off meanwhile (in another
 *  tab) is thrown away. */
export function keptLeave(service: CloudName): Leave {
  try {
    const text = sessionStorage.getItem(leaveKey(service));
    if (text === null) return { ...NO_LEAVE };
    const kept = JSON.parse(text) as Partial<Leave & { client: string }> | null;
    const now = Date.now();
    const good = (word: unknown, end: unknown) =>
      typeof word === 'string' && /^[\x21-\x7e]+$/.test(word) && typeof end === 'number' && end > now + MARGIN_MS && end <= now + DAY_MS;
    if (kept?.client === cloudIds()[service].client && usedClouds().includes(service)) {
      const leave = { ...NO_LEAVE };
      if (good(kept.token, kept.until)) Object.assign(leave, { token: kept.token, until: kept.until });
      if (good(kept.renewal, kept.renewalUntil)) Object.assign(leave, { renewal: kept.renewal, renewalUntil: kept.renewalUntil });
      if (leave.token || leave.renewal) return leave;
    }
  } catch {
    // (not readable: thrown away below)
  }
  dropLeave(service);
  return { ...NO_LEAVE };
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
