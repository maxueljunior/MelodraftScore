// parity overlay: the files behind File > Open recent, kept between visits.
//
// The desktop app lists in File > Open recent the files it opened and saved (recent_files.json, a list
// of paths), and opens one again from its path. A page gets no path: it gets a file, and, from the
// browser's pickers (and from a drop, in Chrome), a handle to it, which the browser lets it keep in
// IndexedDB and read again on a later visit, after asking the user. So each file opened or saved with a
// handle gets a path of its own in the app ("/mu/files/<id>/<name>"), the app lists that path in
// recent_files.json as it lists any other (kept by keptfiles.js), and the handle is kept here under it.
// The app asks the page whether it still has a file it can't find in its memory (Module.hasKeptScore,
// recentfilescontroller.cpp), and asks it to open one (Module.openKeptFile, projectactionscontroller.cpp).
//
// A file opened without a handle (the page's file input, in browsers without pickers) is listed while
// the app has it in memory, and drops out of the list after that, as a deleted file does on the desktop.
//
// Item 2i1 (the Home page): the Home page's Scores shows each recent file with its thumbnail, its size and the time it
// was changed, which the desktop reads from the file each time. The page can't read a file of an earlier visit without
// a click, so it keeps them with the handle, as they were when it last opened or saved the file (scoreInfo), and the
// app asks for them (Module.keptScoreInfo and Module.keptScoreThumbnail; recentscoresmodel.cpp, recentfilescontroller.cpp).

export const DB_NAME = "kept-scores";
const STORE_NAME = "handles";

// Where the app is told a kept file is. The folder only keeps two files of the same name apart.
export const KEPT_DIR = "/mu/files";

// Where the app writes recent_files.json in the browser: its userAppDataPath there is /files/data
// (seen in the running app). Kept by keptfiles.js.
export const RECENT_FILES_JSON = "/files/data/recent_files.json";

export function baseName(path) {
    return typeof path === "string" ? path.slice(path.lastIndexOf("/") + 1) : "";
}

export function keptScorePath(id, name) {
    return KEPT_DIR + "/" + id + "/" + name;
}

export function newKeptId() {
    const random = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
    return random.replace(/-/g, "").slice(0, 10);
}

// The paths of the app's list, from the text of recent_files.json: an array of paths, or of
// { path, displayName } for cloud scores (RecentFilesController::saveRecentFilesList). Null if unknown.
export function recentPathsFromJson(text) {
    if (typeof text !== "string" || !text) {
        return null;
    }
    try {
        const list = JSON.parse(text);
        if (!Array.isArray(list)) {
            return null;
        }
        return list.map((item) => (typeof item === "string" ? item : item?.path)).filter((p) => typeof p === "string");
    } catch (error) {
        return null;
    }
}

// Item 2i1: where a score keeps its thumbnail, in a .mscz (a zip) and in an uncompressed score folder (MscWriter)
export const THUMBNAIL_ENTRY = "Thumbnails/thumbnail.png";

async function inflateRaw(data) {
    if (typeof DecompressionStream !== "function") {
        return null;
    }
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

// The bytes of one file of a zip (a .mscz), by its name, or null when it isn't there, the zip can't be read, or the
// file is packed in a way other than stored or deflated (the two a .mscz uses).
export async function zipEntry(bytes, name) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 22) {
        return null;
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // The end of the central directory: the last record, followed by a comment of up to 64 KB
    let end = -1;
    for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); --at) {
        if (view.getUint32(at, true) === 0x06054b50) {
            end = at;
            break;
        }
    }
    if (end < 0) {
        return null;
    }
    const count = view.getUint16(end + 10, true);
    let at = view.getUint32(end + 16, true);
    const wanted = new TextEncoder().encode(name);
    for (let i = 0; i < count; ++i) {
        if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) {
            return null;
        }
        const method = view.getUint16(at + 10, true);
        const packedSize = view.getUint32(at + 20, true);
        const nameLength = view.getUint16(at + 28, true);
        const extraLength = view.getUint16(at + 30, true);
        const commentLength = view.getUint16(at + 32, true);
        const local = view.getUint32(at + 42, true);
        const entryName = bytes.subarray(at + 46, at + 46 + nameLength);
        if (entryName.length === wanted.length && entryName.every((b, k) => b === wanted[k])) {
            if (local + 30 > bytes.length || view.getUint32(local, true) !== 0x04034b50) {
                return null;
            }
            const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
            const packed = bytes.subarray(start, start + packedSize);
            if (method === 0) {
                return packed.slice();
            }
            if (method === 8) {
                try {
                    return await inflateRaw(packed);
                } catch (error) {
                    return null;
                }
            }
            return null;
        }
        at += 46 + nameLength + extraLength + commentLength;
    }
    return null;
}

// What the Home page shows of a file the page has just opened or saved (item 2i1): its size and time of change (from the
// browser's File: the file as it is on the computer), and the score's thumbnail, from the bytes (a .mscz) or from the
// files of an uncompressed score folder ([{ name, data }]). Null for no file.
export async function scoreInfo({ file = null, data = null, files = null } = {}) {
    if (!file && !data && !files) {
        return null;
    }
    let thumbnail = null;
    if (files) {
        thumbnail = files.find((f) => f?.name === THUMBNAIL_ENTRY)?.data ?? null;
    } else if (data) {
        thumbnail = await zipEntry(data, THUMBNAIL_ENTRY);
    }
    const size = typeof file?.size === "number" ? file.size : (data?.length ?? files?.[0]?.data?.length ?? 0);
    const modified = typeof file?.lastModified === "number" ? file.lastModified : Date.now();
    return { size, modified, thumbnail: thumbnail?.length ? new Uint8Array(thumbnail) : null };
}

function infoOf(entry) {
    if (!entry || typeof entry.size !== "number" || typeof entry.modified !== "number") {
        return null;
    }
    return { size: entry.size, modified: entry.modified, thumbnail: entry.thumbnail instanceof Uint8Array ? entry.thumbnail : null };
}

function promised(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = (event) => {
            event?.preventDefault?.();
            reject(request.error);
        };
    });
}

// The kept handles: { list(), put(path, handle, field, info), delete(path) }; info (item 2i1): { size, modified, thumbnail }. Calls reject when IndexedDB can't be
// opened (blocked by the browser); nothing is kept then, and Open recent lasts for the visit.
export function openIndexedDbStore(idb = globalThis.indexedDB) {
    let opened = null;
    const db = () => {
        if (!opened) {
            opened = new Promise((resolve, reject) => {
                if (!idb) {
                    reject(new Error("no IndexedDB"));
                    return;
                }
                const request = idb.open(DB_NAME, 1);
                request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "path" });
                promised(request).then(resolve, reject);
            });
        }
        return opened;
    };
    const store = async (mode) => (await db()).transaction(STORE_NAME, mode).objectStore(STORE_NAME);
    return {
        list: async () => promised((await store("readonly")).getAll()),
        put: async (path, handle, field = false, info = null) => promised((await store("readwrite")).put({
            path,
            handle,
            ...(field ? { field: true } : {}),
            ...(info ? { size: info.size, modified: info.modified, thumbnail: info.thumbnail ?? null } : {}),
        })),
        delete: async (path) => promised((await store("readwrite")).delete(path)),
    };
}

async function isSameFile(a, b) {
    try {
        return Boolean(a && b && (await a.isSameEntry(b)));
    } catch (error) {
        return false;
    }
}

// recentPaths: the app's list as it was kept from the last visit, or null when there is none. A kept
// handle whose path is no longer in it (the user cleared the list, or it dropped out) is let go.
//
// Item 2e2c: a handle can also be kept for a field of the app, the score of Preferences > General > "Start with
// score", which the app opens at a later start by its path, as a recent file. That one stays whether or not the
// list has it, until another file is chosen for the field.
export function createKeptScores({ store, recentPaths = null, newId = newKeptId, log = console } = {}) {
    const handles = new Map();
    const fields = new Set();
    const infos = new Map(); // item 2i1: path -> { size, modified, thumbnail }
    const quietly = (promise) => promise?.catch?.((error) => log.warn?.("[js] kept scores:", error));

    const ready = (async () => {
        let entries = [];
        try {
            entries = await store.list();
        } catch (error) {
            log.warn?.("[js] no kept scores:", error);
            return [];
        }
        for (const entry of entries) {
            if (!entry || typeof entry.path !== "string" || !entry.handle) {
                continue;
            }
            if (entry.field) {
                fields.add(entry.path);
            } else if (recentPaths && !recentPaths.includes(entry.path)) {
                quietly(store.delete(entry.path));
                continue;
            }
            handles.set(entry.path, entry.handle);
            const info = infoOf(entry);
            if (info) {
                infos.set(entry.path, info);
            }
        }
        return [...handles.keys()];
    })();

    return {
        ready,

        has: (path) => handles.has(path),

        isField: (path) => fields.has(path),

        get: (path) => handles.get(path) ?? null,

        // Item 2i1: what the Home page shows of the file, as it was when the page last opened or saved it ({ size,
        // modified }, modified in ms since 1970), and its thumbnail (the PNG's bytes); null when not kept.
        info: (path) => {
            const info = infos.get(path);
            return info ? { size: info.size, modified: info.modified } : null;
        },
        thumbnail: (path) => infos.get(path)?.thumbnail ?? null,

        // The app's path for a file opened with this handle: the one the same file had before, so that
        // it stays one entry in Open recent, as one file has one path on the desktop. Item 2g: an uncompressed score
        // folder is kept by a handle to the folder, and its name is "<folder>/<main>.mscx".
        async pathFor(handle, name) {
            for (const [path, kept] of handles) {
                if (path.endsWith(`/${name}`) && (await isSameFile(kept, handle))) {
                    return path;
                }
            }
            return keptScorePath(newId(), name);
        },

        // Keeps the handle under the path. Returns the other paths kept for the same file (a Save as
        // over a file already in the list), which the page takes out of the app's list. field: kept for
        // the field (item 2e2c), which takes the place of the one kept for it before; a path kept for the
        // field stays kept for it when the same file is opened or saved again.
        // Item 2i1: info, what scoreInfo() gave for the file just opened or saved, kept with it (without one, the last kept).
        async remember(path, handle, { field = false, info = null } = {}) {
            const others = [];
            for (const [other, kept] of handles) {
                if (other !== path && (await isSameFile(kept, handle))) {
                    others.push(other);
                }
            }
            for (const other of others) {
                if (fields.has(other)) {
                    continue;
                }
                handles.delete(other);
                infos.delete(other);
                quietly(store.delete(other));
            }
            if (field) {
                for (const other of [...fields]) {
                    if (other === path) {
                        continue;
                    }
                    fields.delete(other);
                    // Kept as a recent file from now on, or let go at the next start if the list doesn't have it
                    quietly(store.put(other, handles.get(other), false, infos.get(other) ?? null));
                }
                fields.add(path);
            }
            handles.set(path, handle);
            const given = infoOf(info);
            if (given) {
                infos.set(path, given);
            }
            try {
                await store.put(path, handle, fields.has(path), infos.get(path) ?? null);
            } catch (error) {
                log.warn?.("[js] could not keep the file for Open recent:", error);
            }
            return others;
        },

        // Taken out of Open recent: a file kept for the field stays kept for it
        forget(path) {
            if (fields.has(path)) {
                return;
            }
            handles.delete(path);
            infos.delete(path);
            quietly(store.delete(path));
        },
    };
}

// Reads a kept file. The browser lets a page read a handle kept from an earlier visit only after the
// user allows it, and asks only during a click or a key press (ask: true); without one, the result
// says so, and the page shows a button. Returns { file } or { error: "needs-click" | "denied" | "missing" }.
export async function readKeptFile(handle, { ask }) {
    let permission = "granted";
    try {
        if (handle.queryPermission) {
            permission = await handle.queryPermission({ mode: "read" });
        }
        if (permission !== "granted" && ask && handle.requestPermission) {
            permission = await handle.requestPermission({ mode: "read" });
        }
    } catch (error) {
        return { error: error?.name === "SecurityError" ? "needs-click" : "denied" };
    }
    if (permission !== "granted") {
        return { error: permission === "prompt" ? "needs-click" : "denied" };
    }
    // Item 2g: an uncompressed score folder, kept by a handle to the folder; it is read by the page (scorefolders.js)
    if (handle.kind === "directory") {
        try {
            for await (const entry of handle.keys()) {
                void entry;
                break;
            }
            return { folder: handle };
        } catch (error) {
            return { error: error?.name === "NotAllowedError" ? "denied" : "missing" };
        }
    }
    try {
        return { file: await handle.getFile() };
    } catch (error) {
        return { error: error?.name === "NotAllowedError" ? "denied" : "missing" };
    }
}
