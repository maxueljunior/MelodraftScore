// Item L16: what the old address hands to the new one (moveOrigins.ts), and how each side reads and writes it. Both
// sides run this same file: the old one packs (packAll), the new one checks what came (checkMoved) and adds only what
// it has not got (addMissing). The same data goes by a message between the two windows or, where that does not work
// (the app installed on an iPhone keeps its own storage), in a file downloaded at the old address and chosen at the
// new one (toFile, fromFile).
//
// What moves: the recent scores with their files, the auto saved copies, the user's plugins, and the settings kept in
// localStorage (preferences, shortcuts, palettes, workspaces and the rest). What does not: the leave to write in a
// file or folder of the computer (the browser gives it to one address only; Save asks for the place again), and the
// sounds, which download again. Nothing is deleted on either side.

import { MOVE_FILE_HEAD } from './moveOrigins';

/** The stores, under the names people's browsers already keep them by (tests/unit/leveBrand.test.ts): recent.ts,
 *  autosave.ts and userPlugins.ts open them the same way (version 1, the store made with its key when new). */
const STORES = {
  scores: { db: 'notavia-leve', store: 'recent', key: 'id' },
  copies: { db: 'notavia-leve-autosave', store: 'copies', key: 'id' },
  plugins: { db: 'notavia-leve-plugins', store: 'files', key: 'path' },
} as const;
type Kind = keyof typeof STORES;

/** The localStorage settings that move: the app's own keys. Not the plugins folder of the computer (its leave stays
 *  behind), nor the auto save's flag (set here by what was added), nor the old address's notice. */
const SETTING = /^(leve\.|notavia-)/;
const NOT_MOVED = new Set(['leve.pluginsFolder', 'leve.autosave', 'leve.moveNotice']);
/** Two settings are lists the app adds to: the ones missing are added to them (by plugin address), nothing replaced */
const LISTS: Record<string, (item: unknown) => string | null> = {
  'leve.userPlugins': (p) => (p && typeof p === 'object' && typeof (p as { uri?: unknown }).uri === 'string' ? (p as { uri: string }).uri : null),
  'leve.plugins': (uri) => (typeof uri === 'string' ? uri : null),
};

export interface MovedScore {
  id: string;
  name: string;
  modified: number;
  opened: number;
  pages?: number;
  file: Blob;
  folder?: { path: string; file: Blob }[];
  thumb?: Blob;
}
export interface MovedCopy {
  id: string;
  name: string;
  saved: number;
  bytes: ArrayBuffer;
}
export interface MovedPlugin {
  path: string;
  blob: Blob;
}
export interface Moved {
  scores: MovedScore[];
  copies: MovedCopy[];
  plugins: MovedPlugin[];
  settings: [string, string][];
}
export type Added = Record<keyof Moved, number>;

/** The messages between the two windows: { melodraftMove: one of these, … } */
export const MESSAGE = 'melodraftMove';

// --- Storage

function open(kind: Kind): Promise<IDBDatabase> {
  const { db, store, key } = STORES[kind];
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(db, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store, { keyPath: key });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readAll(kind: Kind): Promise<unknown[]> {
  try {
    const d = await open(kind);
    try {
      return await new Promise<unknown[]>((resolve, reject) => {
        const request = d.transaction(STORES[kind].store, 'readonly').objectStore(STORES[kind].store).getAll();
        request.onsuccess = () => resolve(request.result as unknown[]);
        request.onerror = () => reject(request.error);
      });
    } finally {
      d.close();
    }
  } catch {
    // (no storage for this site: nothing kept)
    return [];
  }
}

/** Adds each entry whose key the store has not got, in one transaction; the number added */
async function addEach(kind: Kind, entries: object[]): Promise<number> {
  if (!entries.length) return 0;
  const { store, key } = STORES[kind];
  const d = await open(kind);
  try {
    return await new Promise<number>((resolve, reject) => {
      const tx = d.transaction(store, 'readwrite');
      const s = tx.objectStore(store);
      let added = 0;
      for (const entry of entries) {
        const at = s.getKey((entry as Record<string, IDBValidKey>)[key]);
        at.onsuccess = () => {
          if (at.result !== undefined) return;
          s.add(entry);
          added += 1;
        };
      }
      tx.oncomplete = () => resolve(added);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    d.close();
  }
}

/** Everything this address keeps that moves, checked as the other side will check it */
export async function packAll(): Promise<Moved> {
  const settings: [string, string][] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      const value = key === null ? null : localStorage.getItem(key);
      if (key !== null && value !== null && SETTING.test(key) && !NOT_MOVED.has(key)) settings.push([key, value]);
    }
  } catch {
    // (no storage for this site)
  }
  const [scores, copies, plugins] = await Promise.all([readAll('scores'), readAll('copies'), readAll('plugins')]);
  return checkMoved({ scores, copies, plugins, settings }) ?? { scores: [], copies: [], plugins: [], settings: [] };
}

/** Adds what came that this address has not got: a score, copy or plugin file by its key, a setting by its name (and
 *  the plugins missing from the two lists of plugins). Nothing kept here is replaced or removed. */
export async function addMissing(moved: Moved): Promise<Added> {
  const scores = await addEach('scores', moved.scores);
  const copies = await addEach('copies', moved.copies);
  if (moved.copies.length) {
    // (the flag that makes the app look for copies: autosave.ts)
    try {
      localStorage.setItem('leve.autosave', '1');
    } catch {
      // (only a shortcut)
    }
  }
  const plugins = await addEach('plugins', moved.plugins);
  let settings = 0;
  for (const [key, value] of moved.settings) {
    const kept = localStorage.getItem(key);
    if (kept === null) {
      localStorage.setItem(key, value);
      settings += 1;
      continue;
    }
    const id = LISTS[key];
    if (!id) continue;
    try {
      const here = JSON.parse(kept) as unknown;
      const there = JSON.parse(value) as unknown;
      if (!Array.isArray(here) || !Array.isArray(there)) continue;
      const known = new Set(here.map(id));
      const more = there.filter((item) => {
        const k = id(item);
        return k !== null && !known.has(k);
      });
      if (more.length) {
        localStorage.setItem(key, JSON.stringify([...here, ...more]));
        settings += 1;
      }
    } catch {
      // (a list that is not one: left as it is)
    }
  }
  return { scores, copies, plugins, settings };
}

// --- Checking what came

const isText = (v: unknown, max = 4096): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isBlob = (v: unknown): v is Blob => v instanceof Blob;
const isPath = (v: unknown): v is string => isText(v, 1024) && !v.split('/').some((p) => p === '' || p === '.' || p === '..') && !v.includes('\0');

function score(v: unknown): MovedScore | null {
  if (!v || typeof v !== 'object') return null;
  const e = v as Record<string, unknown>;
  if (!isText(e.id) || !isText(e.name, 1024) || !isTime(e.modified) || !isTime(e.opened) || !isBlob(e.file)) return null;
  const out: MovedScore = { id: e.id, name: e.name, modified: e.modified, opened: e.opened, file: e.file };
  if (e.pages !== undefined) {
    if (!Number.isInteger(e.pages) || (e.pages as number) < 0) return null;
    out.pages = e.pages as number;
  }
  if (e.folder !== undefined) {
    if (!Array.isArray(e.folder)) return null;
    const folder = e.folder.map((f: unknown) => {
      const g = f as Record<string, unknown> | null;
      return g && isPath(g.path) && isBlob(g.file) ? { path: g.path, file: g.file } : null;
    });
    if (folder.includes(null)) return null;
    out.folder = folder as { path: string; file: Blob }[];
  }
  if (e.thumb !== undefined) {
    if (!isBlob(e.thumb)) return null;
    out.thumb = e.thumb;
  }
  // (`dir` and `handle`, the leave to write on the computer, stay at the old address)
  return out;
}

function copy(v: unknown): MovedCopy | null {
  if (!v || typeof v !== 'object') return null;
  const e = v as Record<string, unknown>;
  if (!isText(e.id) || !isText(e.name, 1024) || !isTime(e.saved) || !(e.bytes instanceof ArrayBuffer)) return null;
  // (`place`, the file on the computer, stays at the old address)
  return { id: e.id, name: e.name, saved: e.saved, bytes: e.bytes };
}

function plugin(v: unknown): MovedPlugin | null {
  if (!v || typeof v !== 'object') return null;
  const e = v as Record<string, unknown>;
  return isPath(e.path) && /^(extensions|plugins)\//.test(e.path) && isBlob(e.blob) ? { path: e.path, blob: e.blob } : null;
}

/** What came, if it has exactly this shape (an entry of another shape is left out, not trusted); null if it is not
 *  this at all */
export function checkMoved(data: unknown): Moved | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.scores) || !Array.isArray(d.copies) || !Array.isArray(d.plugins) || !Array.isArray(d.settings)) return null;
  const keep = <T>(list: unknown[], check: (v: unknown) => T | null): T[] => list.map(check).filter((v): v is T => v !== null);
  return {
    scores: keep(d.scores, score),
    copies: keep(d.copies, copy),
    plugins: keep(d.plugins, plugin),
    settings: keep(d.settings, (s) =>
      Array.isArray(s) && s.length === 2 && isText(s[0], 256) && typeof s[1] === 'string' && SETTING.test(s[0]) && !NOT_MOVED.has(s[0]) ? ([s[0], s[1]] as [string, string]) : null,
    ),
  };
}

// --- The file

/** The file's first line; then the length of the description, the description (JSON, where each file is its place in
 *  what follows), and the files, one after the other */
const HEAD = MOVE_FILE_HEAD;
export const FILE_NAME = 'melodraft-data.melodraft';

export function toFile(moved: Moved): Blob {
  const parts: BlobPart[] = [];
  let at = 0;
  const place = (part: Blob | ArrayBuffer) => {
    const size = part instanceof Blob ? part.size : part.byteLength;
    const ref = part instanceof Blob ? { $blob: [at, size, part.type] } : { $bytes: [at, size] };
    parts.push(part);
    at += size;
    return ref;
  };
  const text = JSON.stringify({
    scores: moved.scores.map((s) => ({
      ...s,
      file: place(s.file),
      thumb: s.thumb && place(s.thumb),
      folder: s.folder?.map((f) => ({ path: f.path, file: place(f.file) })),
    })),
    copies: moved.copies.map((c) => ({ ...c, bytes: place(c.bytes) })),
    plugins: moved.plugins.map((p) => ({ path: p.path, blob: place(p.blob) })),
    settings: moved.settings,
  });
  const description = new TextEncoder().encode(text);
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, description.length);
  return new Blob([HEAD, length, description, ...parts], { type: 'application/octet-stream' });
}

/** A file made by toFile, read back and checked; null when it is not one */
export async function fromFile(file: Blob): Promise<Moved | null> {
  const start = HEAD.length + 4;
  if (file.size < start) return null;
  const first = new Uint8Array(await file.slice(0, start).arrayBuffer());
  if (new TextDecoder().decode(first.subarray(0, HEAD.length)) !== HEAD) return null;
  const length = new DataView(first.buffer).getUint32(HEAD.length);
  if (start + length > file.size) return null;
  const body = start + length;
  let data: unknown;
  try {
    data = JSON.parse(await file.slice(start, body).text());
  } catch {
    return null;
  }
  const pending: Promise<void>[] = [];
  const inside = (offset: unknown, size: unknown) =>
    Number.isInteger(offset) && Number.isInteger(size) && (offset as number) >= 0 && (size as number) >= 0 && body + (offset as number) + (size as number) <= file.size;
  // Each { $blob } or { $bytes } back to its file, from the part of `file` it names
  const back = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(back);
    if (!v || typeof v !== 'object') return v;
    const o = v as Record<string, unknown>;
    if (Array.isArray(o.$blob)) {
      const [offset, size, type] = o.$blob as unknown[];
      return inside(offset, size) ? file.slice(body + (offset as number), body + (offset as number) + (size as number), typeof type === 'string' ? type : '') : null;
    }
    if (Array.isArray(o.$bytes)) {
      const [offset, size] = o.$bytes as unknown[];
      if (!inside(offset, size)) return null;
      const out: { bytes: ArrayBuffer | null } = { bytes: null };
      pending.push(
        file
          .slice(body + (offset as number), body + (offset as number) + (size as number))
          .arrayBuffer()
          .then((b) => void (out.bytes = b)),
      );
      return out;
    }
    return Object.fromEntries(Object.entries(o).filter(([, value]) => value !== undefined).map(([key, value]) => [key, back(value)]));
  };
  const restored = back(data) as Record<string, unknown>;
  await Promise.all(pending);
  // (the copies' bytes, read above)
  if (restored && Array.isArray(restored.copies)) {
    restored.copies = restored.copies.map((c: unknown) => {
      const e = c as Record<string, unknown> | null;
      return e && e.bytes && typeof e.bytes === 'object' && 'bytes' in e.bytes ? { ...e, bytes: (e.bytes as { bytes: unknown }).bytes } : e;
    });
  }
  return checkMoved(restored);
}
