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

function promised(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = (event) => {
            event?.preventDefault?.();
            reject(request.error);
        };
    });
}

// The kept handles: { list(), put(path, handle, field), delete(path) }. Calls reject when IndexedDB can't be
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
        put: async (path, handle, field = false) => promised((await store("readwrite")).put(field ? { path, handle, field: true } : { path, handle })),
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
        }
        return [...handles.keys()];
    })();

    return {
        ready,

        has: (path) => handles.has(path),

        isField: (path) => fields.has(path),

        get: (path) => handles.get(path) ?? null,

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
        async remember(path, handle, { field = false } = {}) {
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
                quietly(store.delete(other));
            }
            if (field) {
                for (const other of [...fields]) {
                    if (other === path) {
                        continue;
                    }
                    fields.delete(other);
                    // Kept as a recent file from now on, or let go at the next start if the list doesn't have it
                    quietly(store.put(other, handles.get(other)));
                }
                fields.add(path);
            }
            handles.set(path, handle);
            try {
                await store.put(path, handle, fields.has(path));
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
